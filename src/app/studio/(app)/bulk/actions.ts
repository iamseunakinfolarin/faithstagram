"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { BULK_MAX_FILES } from "@/lib/studio/bulk";
import { createClient } from "@/lib/supabase/server";

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

/** Creates one draft Reel per accepted video, through the normal row rules. */
export async function createReelDrafts(channelId: string, count: number): Promise<Result<{ postIds: string[] }>> {
  await requireStaff();
  const parsed = z
    .object({ channelId: z.uuid(), count: z.number().int().min(1).max(BULK_MAX_FILES) })
    .safeParse({ channelId, count });
  if (!parsed.success) return { ok: false, error: `Choose a channel and between 1 and ${BULK_MAX_FILES} videos.` };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("posts")
    .insert(Array.from({ length: parsed.data.count }, () => ({
      channel_id: parsed.data.channelId,
      format: "video" as const,
      status: "draft" as const,
    })))
    .select("id, created_at");
  if (error || !data) return { ok: false, error: error?.message ?? "Could not create the drafts." };
  revalidatePath("/studio/queue");
  return { ok: true, postIds: data.map((p) => p.id) };
}

export type ReelStatus = {
  postId: string;
  status: "draft" | "scheduled" | "published" | "archived";
  caption: string | null;
  media: {
    status: "pending" | "processing" | "ready" | "failed";
    playbackId: string | null;
    duration: number | null;
    hasCaptions: boolean;
    captionsNotNeeded: boolean;
  } | null;
};

/** Current state of the batch, for the review table. */
export async function reelStatuses(postIds: string[]): Promise<Result<{ reels: ReelStatus[] }>> {
  await requireStaff();
  const ids = z.array(z.uuid()).max(BULK_MAX_FILES).safeParse(postIds);
  if (!ids.success) return { ok: false, error: "Unknown posts." };
  if (!ids.data.length) return { ok: true, reels: [] };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("posts")
    .select(
      "id, status, caption, post_media ( status, provider_playback_id, duration_seconds, caption_track_id, captions_not_needed )",
    )
    .in("id", ids.data);
  if (error) return { ok: false, error: error.message };
  return {
    ok: true,
    reels: (data ?? []).map((p) => {
      const m = p.post_media[0];
      return {
        postId: p.id,
        status: p.status,
        caption: p.caption,
        media: m
          ? {
              status: m.status,
              playbackId: m.provider_playback_id,
              duration: m.duration_seconds,
              hasCaptions: Boolean(m.caption_track_id),
              captionsNotNeeded: m.captions_not_needed,
            }
          : null,
      };
    }),
  };
}

/** Saves just the post caption (the text under the Reel), leaving its other details alone. */
export async function saveReelCaption(postId: string, caption: string): Promise<Result<object>> {
  await requireStaff();
  const parsed = z
    .object({ postId: z.uuid(), caption: z.string().max(2200, "Captions can be up to 2,200 characters.") })
    .safeParse({ postId, caption });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the caption." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("posts")
    .update({ caption: parsed.data.caption.trim() || null })
    .eq("id", parsed.data.postId)
    .select("id");
  if (error) return { ok: false, error: error.message };
  if (!data?.length) return { ok: false, error: "That post does not exist or you cannot edit it." };
  revalidatePath(`/studio/posts/${parsed.data.postId}`);
  return { ok: true };
}
