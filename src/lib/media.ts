import { publicEnv } from "@/lib/env";

/** Public URL of a file in the media bucket. */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return `${publicEnv.supabaseUrl}/storage/v1/object/public/media/${path}`;
}

export function muxThumbnailUrl(playbackId: string, width = 360): string {
  return `https://image.mux.com/${playbackId}/thumbnail.webp?width=${width}&time=1`;
}

type MediaLike = {
  kind: "image" | "video";
  thumb_path: string | null;
  storage_path: string | null;
  provider_playback_id: string | null;
};

/** Best small preview for grids, queues and Story slots. */
export function mediaThumb(media: MediaLike | null | undefined): string | null {
  if (!media) return null;
  if (media.kind === "video") {
    return media.provider_playback_id ? muxThumbnailUrl(media.provider_playback_id) : null;
  }
  return mediaUrl(media.thumb_path ?? media.storage_path);
}

/** Storage paths for a post's images. */
export function imagePaths(channelId: string, postId: string, position: number) {
  return {
    full: `${channelId}/${postId}/${position}.webp`,
    thumb: `${channelId}/${postId}/thumb-${position}.webp`,
  };
}

/** Public URL of a personal post's photo (community bucket). */
export function communityPhotoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return `${publicEnv.supabaseUrl}/storage/v1/object/public/community/${path}`;
}
