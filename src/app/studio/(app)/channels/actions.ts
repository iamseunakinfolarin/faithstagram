"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { TablesInsert } from "@/lib/database.types";

export type ChannelFormState = {
  error: string | null;
  fieldErrors: Record<string, string>;
  saved?: boolean;
};

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const AVATAR_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .transform((value) => (value === "" ? null : value));

const ChannelSchema = z
  .object({
    workspace_id: z.uuid("Choose a workspace."),
    kind: z.enum(["original", "curated"]),
    handle: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_]{2,30}$/, "Use 2 to 30 lowercase letters, numbers or underscores."),
    name: z.string().trim().min(1, "Enter a name.").max(60, "Keep the name under 60 characters."),
    bio: optionalText(300),
    status: z.enum(["active", "hidden"]),
    stories_per_day: z.coerce.number().int().min(0).max(20, "Choose 0 to 20."),
    youtube_channel_id: optionalText(100),
    tiktok_handle: optionalText(100).transform((v) => v?.replace(/^@/, "") ?? null),
    instagram_handle: optionalText(100).transform((v) => v?.replace(/^@/, "") ?? null),
    contact_email: optionalText(254).pipe(z.email("Enter a valid email address.").nullable()),
  })
  // Curated channels never run Stories.
  .transform((channel) => ({
    ...channel,
    stories_per_day: channel.kind === "curated" ? 0 : channel.stories_per_day,
  }));

function readForm(formData: FormData) {
  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  return {
    workspace_id: field("workspace_id"),
    kind: field("kind"),
    handle: field("handle"),
    name: field("name"),
    bio: field("bio"),
    status: field("status"),
    stories_per_day: field("stories_per_day") || "0",
    youtube_channel_id: field("youtube_channel_id"),
    tiktok_handle: field("tiktok_handle"),
    instagram_handle: field("instagram_handle"),
    contact_email: field("contact_email"),
  };
}

function validationErrors(error: z.ZodError): ChannelFormState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    fieldErrors[key] ??= issue.message;
  }
  return { error: "Please fix the highlighted fields.", fieldErrors };
}

function databaseError(message: string, code?: string): ChannelFormState {
  if (code === "23505") {
    return { error: "That handle is already taken.", fieldErrors: { handle: "That handle is already taken." } };
  }
  if (code === "42501") {
    return { error: "You do not have permission to change channels in this workspace.", fieldErrors: {} };
  }
  return { error: `Could not save the channel: ${message}`, fieldErrors: {} };
}

/** Returns the avatar file from the form, null when none was chosen, or an error. */
function readAvatar(formData: FormData): File | null | string {
  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) return null;
  if (!AVATAR_TYPES[file.type]) return "Upload a JPEG, PNG or WebP image.";
  if (file.size > MAX_AVATAR_BYTES) return "Images must be 5 MB or smaller.";
  return file;
}

async function uploadAvatar(
  supabase: Awaited<ReturnType<typeof createClient>>,
  channelId: string,
  file: File,
): Promise<{ path: string } | { error: string }> {
  // A new file name each time so browsers and CDNs never show a stale photo.
  const path = `${channelId}/avatar-${Date.now()}.${AVATAR_TYPES[file.type]}`;
  const { error } = await supabase.storage.from("avatars").upload(path, file, {
    contentType: file.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) return { error: `Photo upload failed: ${error.message}` };
  return { path };
}

export async function createChannel(
  _prev: ChannelFormState,
  formData: FormData,
): Promise<ChannelFormState> {
  const staff = await requireStaff();
  const parsed = ChannelSchema.safeParse(readForm(formData));
  if (!parsed.success) return validationErrors(parsed.error);
  if (!staff.memberships.some((m) => m.workspaceId === parsed.data.workspace_id)) {
    return { error: "You are not a member of that workspace.", fieldErrors: {} };
  }

  const avatar = readAvatar(formData);
  if (typeof avatar === "string") return { error: avatar, fieldErrors: { avatar } };

  const supabase = await createClient();
  const insert: TablesInsert<"channels"> = parsed.data;
  const { data: channel, error } = await supabase.from("channels").insert(insert).select("id").single();
  if (error || !channel) return databaseError(error?.message ?? "unknown error", error?.code);

  if (avatar) {
    const uploaded = await uploadAvatar(supabase, channel.id, avatar);
    if ("error" in uploaded) {
      revalidatePath("/studio/channels");
      return {
        error: `The channel was created, but ${uploaded.error.toLowerCase()} Open it to try the photo again.`,
        fieldErrors: {},
      };
    }
    const { error: updateError } = await supabase
      .from("channels")
      .update({ avatar_path: uploaded.path })
      .eq("id", channel.id);
    if (updateError) return databaseError(updateError.message, updateError.code);
  }

  revalidatePath("/studio/channels");
  redirect(`/studio/channels/${channel.id}?created=1`);
}

export async function updateChannel(
  channelId: string,
  _prev: ChannelFormState,
  formData: FormData,
): Promise<ChannelFormState> {
  const staff = await requireStaff();
  if (!z.uuid().safeParse(channelId).success) return { error: "Unknown channel.", fieldErrors: {} };

  const parsed = ChannelSchema.safeParse(readForm(formData));
  if (!parsed.success) return validationErrors(parsed.error);
  if (!staff.memberships.some((m) => m.workspaceId === parsed.data.workspace_id)) {
    return { error: "You are not a member of that workspace.", fieldErrors: {} };
  }

  const avatar = readAvatar(formData);
  if (typeof avatar === "string") return { error: avatar, fieldErrors: { avatar } };
  const removeAvatar = formData.get("remove_avatar") === "on";

  const supabase = await createClient();
  const { data: existing, error: readError } = await supabase
    .from("channels")
    .select("id, avatar_path")
    .eq("id", channelId)
    .maybeSingle();
  if (readError) return databaseError(readError.message, readError.code);
  if (!existing) return { error: "That channel does not exist or you cannot edit it.", fieldErrors: {} };

  let avatarPath = existing.avatar_path;
  if (avatar) {
    const uploaded = await uploadAvatar(supabase, channelId, avatar);
    if ("error" in uploaded) return { error: uploaded.error, fieldErrors: { avatar: uploaded.error } };
    avatarPath = uploaded.path;
  } else if (removeAvatar) {
    avatarPath = null;
  }

  const { data: updated, error } = await supabase
    .from("channels")
    .update({ ...parsed.data, avatar_path: avatarPath })
    .eq("id", channelId)
    .select("id");
  if (error) return databaseError(error.message, error.code);
  if (!updated || updated.length === 0) {
    return { error: "You do not have permission to edit this channel.", fieldErrors: {} };
  }

  // Tidy up the old photo once the new one is saved.
  if (existing.avatar_path && existing.avatar_path !== avatarPath) {
    await supabase.storage.from("avatars").remove([existing.avatar_path]);
  }

  revalidatePath("/studio/channels");
  revalidatePath(`/studio/channels/${channelId}`);
  return { error: null, fieldErrors: {}, saved: true };
}
