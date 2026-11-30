/** Pure helpers for bulk Reel upload, kept separate so they can be unit tested. */

export const BULK_MAX_FILES = 100;
export const BULK_CONCURRENCY = 3;
/** 3 minutes. The database allows 1 extra second for rounding. */
export const REEL_MAX_SECONDS = 180;

export type VideoMeta = { width: number; height: number; duration: number };

/** Why a video cannot be a Reel, or null when it can. */
export function reelProblem(meta: VideoMeta): string | null {
  if (!(meta.height > meta.width)) return "Not vertical. Reels must be taller than wide.";
  if (!Number.isFinite(meta.duration) || meta.duration <= 0) return "Could not read the length of this video.";
  if (meta.duration > REEL_MAX_SECONDS + 0.5) {
    return `${formatDuration(meta.duration)} long. The limit is ${formatDuration(REEL_MAX_SECONDS)}.`;
  }
  return null;
}

export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function isVideoFile(file: { name: string; type: string }): boolean {
  if (file.type.startsWith("video/")) return true;
  return /\.(mp4|mov|m4v|webm|mkv|avi|3gp)$/i.test(file.name);
}

/** Files in a stable, natural order (2 before 10), like the folder shows them. */
export function sortByName<T extends { name: string }>(files: T[]): T[] {
  return [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
}

/** Keeps the first `max` files and says how many were left out. */
export function takeFiles<T>(files: T[], max = BULK_MAX_FILES): { kept: T[]; skipped: number } {
  return { kept: files.slice(0, max), skipped: Math.max(0, files.length - max) };
}

/** Runs tasks with at most `limit` running at once. Each task's error is its own. */
export async function runLimited<T>(items: T[], limit: number, task: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      await task(item).catch(() => undefined);
    }
  });
  await Promise.all(workers);
}
