/** A draft nobody has put anything into: safe to clear in bulk. */

export type DraftLike = {
  status: string;
  caption: string | null;
  card: unknown;
  clip_url: string | null;
  updated_at: string;
  post_media:
    | { storage_path: string | null; provider_asset_id: string | null; status?: string; created_at?: string }[]
    | null;
};

/** Drafts edited within this window are left alone: someone may be working on them. */
export const EMPTY_DRAFT_GRACE_MS = 10 * 60 * 1000;
/** A video upload that started within this window may still be sending (slow connections, long videos). */
export const UPLOAD_GRACE_MS = 2 * 60 * 60 * 1000;

export function isEmptyDraft(post: DraftLike, now = Date.now()): boolean {
  if (post.status !== "draft") return false;
  if (post.caption?.trim()) return false;
  if (post.card) return false;
  if (post.clip_url) return false;
  const media = post.post_media ?? [];
  if (media.some((m) => m.storage_path || m.provider_asset_id)) return false;
  if (media.some((m) => m.status === "pending" && m.created_at && now - new Date(m.created_at).getTime() < UPLOAD_GRACE_MS)) {
    return false;
  }
  return now - new Date(post.updated_at).getTime() > EMPTY_DRAFT_GRACE_MS;
}

/** A video upload was prepared but the file never reached Mux within an hour. */
export function uploadStalled(
  media: { status: string; provider_asset_id: string | null; created_at: string },
  now = Date.now(),
): boolean {
  return media.status === "pending" && !media.provider_asset_id && now - new Date(media.created_at).getTime() > 60 * 60 * 1000;
}

/** A Reel draft whose video has finished processing, so it can go live as is. */
export function isReadyReel(post: {
  status: string;
  format: string;
  post_media: { kind: string; status?: string; provider_playback_id?: string | null }[] | null;
}): boolean {
  if (post.status !== "draft" || post.format !== "video") return false;
  const media = post.post_media ?? [];
  return media.length > 0 && media.every((m) => m.kind === "video" && m.status === "ready" && !!m.provider_playback_id);
}
