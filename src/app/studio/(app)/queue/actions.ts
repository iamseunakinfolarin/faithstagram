"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { isEmptyDraft, isReadyReel } from "@/lib/studio/drafts";
import { setStatus } from "../posts/actions";
import { createClient } from "@/lib/supabase/server";

export type CleanupResult = { ok: true; deleted: number } | { ok: false; error: string };

/** Deletes this person's empty drafts (see isEmptyDraft), through the normal row rules. */
export async function deleteEmptyDrafts(channelId?: string | null): Promise<CleanupResult> {
  const staff = await requireStaff();
  const supabase = await createClient();
  const { data: channels } = await supabase
    .from("channels")
    .select("id")
    .in("workspace_id", staff.memberships.map((m) => m.workspaceId));
  const channelIds = (channels ?? []).map((c) => c.id).filter((id) => !channelId || id === channelId);
  if (!channelIds.length) return { ok: true, deleted: 0 };

  const { data: drafts, error } = await supabase
    .from("posts")
    .select("id, status, caption, card, clip_url, updated_at, post_media ( id, storage_path, provider_asset_id, status, created_at )")
    .eq("status", "draft")
    .in("channel_id", channelIds)
    .limit(500);
  if (error) return { ok: false, error: error.message };

  const empty = (drafts ?? []).filter((d) => isEmptyDraft(d));
  if (!empty.length) return { ok: true, deleted: 0 };

  const { error: delError } = await supabase.from("posts").delete().in("id", empty.map((d) => d.id));
  if (delError) return { ok: false, error: delError.message };
  revalidatePath("/studio/queue");
  return { ok: true, deleted: empty.length };
}


export type PublishAllResult =
  | { ok: true; published: number; failed: { caption: string; error: string }[] }
  | { ok: false; error: string };

/**
 * Publishes every Reel draft (in this person's channels) whose video is ready.
 * Each post goes through setStatus, so the database checks still apply one by one.
 */
export async function publishReadyReels(channelId?: string | null): Promise<PublishAllResult> {
  const staff = await requireStaff();
  const supabase = await createClient();
  const { data: channels } = await supabase
    .from("channels")
    .select("id")
    .in("workspace_id", staff.memberships.map((m) => m.workspaceId));
  const channelIds = (channels ?? []).map((c) => c.id).filter((id) => !channelId || id === channelId);
  if (!channelIds.length) return { ok: true, published: 0, failed: [] };

  const { data: drafts, error } = await supabase
    .from("posts")
    .select("id, status, format, caption, post_media ( kind, status, provider_playback_id )")
    .eq("status", "draft")
    .eq("format", "video")
    .in("channel_id", channelIds)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) return { ok: false, error: error.message };

  let published = 0;
  const failed: { caption: string; error: string }[] = [];
  for (const draft of (drafts ?? []).filter((d) => isReadyReel(d))) {
    const result = await setStatus(draft.id, "publish");
    if (result.ok) published += 1;
    else failed.push({ caption: draft.caption?.split("\n")[0] || "Reel without a caption", error: result.error });
  }
  revalidatePath("/studio/queue");
  return { ok: true, published, failed };
}
