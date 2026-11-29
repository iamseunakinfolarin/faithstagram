"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { isEmptyDraft } from "@/lib/studio/drafts";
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

