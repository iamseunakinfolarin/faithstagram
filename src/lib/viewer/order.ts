/**
 * Feed ordering, kept free of database access so it can be unit tested.
 *
 * Home:  followed channels' posts from the last 7 days that this device has
 *        not shown yet (newest first), then a "caught up" marker if any were
 *        shown, then every other post this device has not shown, in a
 *        freshness-weighted shuffle (different on each visit, newer posts more
 *        likely near the top), then the posts it has shown, seen longest ago
 *        first ("start again from the beginning"). No more than 2 in a row from
 *        one channel. After that the whole catalogue repeats in a plain
 *        shuffle, forever.
 * Reels: the same as Home's second part, also endless.
 */
export type Candidate = { id: string; channelId: string; publishAt: string };
export type Entry = { type: "post"; id: string } | { type: "caught_up" };

export const MAX_RUN = 2;

/** The short form of a post ID that devices remember as "seen" (12 hex characters). */
export function shortId(id: string): string {
  return id.replace(/-/g, "").slice(0, 12).toLowerCase();
}

/**
 * Turns a device's seen list (oldest first) into short ID -> rank, where a
 * higher rank means seen more recently.
 */
export function seenRanks(seen: readonly string[] | undefined): Map<string, number> {
  const ranks = new Map<string, number>();
  (seen ?? []).forEach((id, i) => ranks.set(id, i));
  return ranks;
}
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Keeps the given order but never lets one channel appear more than MAX_RUN times in a row. */
export function limitRuns<T extends { channelId: string }>(items: T[], maxRun = MAX_RUN, previous: string[] = []): T[] {
  const queue = [...items];
  const out: T[] = [];
  const recent = [...previous];
  while (queue.length) {
    const tail = recent.slice(-maxRun);
    const blocked = tail.length === maxRun && tail.every((c) => c === tail[0]) ? tail[0] : null;

    // Look ahead: if one channel has so many posts left that it could only fit
    // by breaking the rule later, place it now (when it is allowed to go next).
    const counts = new Map<string, number>();
    for (const item of queue) counts.set(item.channelId, (counts.get(item.channelId) ?? 0) + 1);
    let dominant: string | null = null;
    for (const [channel, count] of counts) {
      if (channel !== blocked && count > maxRun * (queue.length - count)) dominant = channel;
    }

    let index = dominant
      ? queue.findIndex((item) => item.channelId === dominant)
      : blocked
        ? queue.findIndex((item) => item.channelId !== blocked)
        : 0;
    if (index < 0) index = 0; // only one channel left: nothing else to show
    const [next] = queue.splice(index, 1);
    out.push(next);
    recent.push(next.channelId);
  }
  return out;
}

/** Small deterministic PRNG so a shuffle can be repeated from its seed. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  const random = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A post's weight halves for every this much age. */
export const FRESHNESS_HALF_LIFE_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * A shuffle where newer items tend to come first: each item draws a random
 * "arrival time" scaled by its weight (1 for brand new, halving every half-life),
 * and items are ordered by arrival. Repeatable from its seed.
 */
export function freshnessShuffle<T extends { id: string; publishAt: string }>(
  items: T[],
  seed: number,
  now: Date,
  halfLifeMs = FRESHNESS_HALF_LIFE_MS,
): T[] {
  const random = mulberry32(seed);
  const keyed = [...items]
    .sort((a, b) => a.id.localeCompare(b.id)) // a stable start, whatever order the database returned
    .map((item) => {
      const age = Math.max(0, now.getTime() - Date.parse(item.publishAt));
      const weight = Math.max(Math.pow(0.5, age / halfLifeMs), 1e-6);
      const u = Math.max(random(), 1e-12);
      return { item, key: -Math.log(u) / weight };
    });
  keyed.sort((a, b) => a.key - b.key);
  return keyed.map((k) => k.item);
}

const newestFirst = (a: Candidate, b: Candidate) =>
  b.publishAt.localeCompare(a.publishAt) || a.id.localeCompare(b.id);

/**
 * Returns `limit` entries starting at `offset` of the endless sequence.
 * The same inputs and seed always give the same sequence, so pages never
 * repeat or skip.
 */
export function pageOfSequence(options: {
  candidates: Candidate[];
  followedChannelIds?: Set<string>;
  now: Date;
  seed: number;
  offset: number;
  limit: number;
  withFollowedFirst: boolean;
  /** What this device has already shown: short ID -> rank (higher = more recent). */
  seen?: Map<string, number>;
}): Entry[] {
  const { candidates, now, seed, offset, limit, withFollowedFirst } = options;
  if (!candidates.length || limit <= 0) return [];
  const followed = options.followedChannelIds ?? new Set<string>();
  const seen = options.seen ?? new Map<string, number>();
  const isSeen = (c: Candidate) => seen.has(shortId(c.id));

  const sorted = [...candidates].sort(newestFirst);
  const head: Entry[] = [];
  let rest = sorted;
  if (withFollowedFirst && followed.size) {
    const cutoff = now.getTime() - WEEK_MS;
    const fresh = sorted.filter(
      (c) => followed.has(c.channelId) && Date.parse(c.publishAt) >= cutoff && !isSeen(c),
    );
    if (fresh.length) {
      const freshIds = new Set(fresh.map((c) => c.id));
      head.push(...fresh.map((c) => ({ type: "post" as const, id: c.id })), { type: "caught_up" });
      rest = sorted.filter((c) => !freshIds.has(c.id));
    }
  }

  const out: Entry[] = [];
  let position = 0;
  const take = (entries: Entry[]) => {
    for (const entry of entries) {
      if (position >= offset && out.length < limit) out.push(entry);
      position++;
      if (out.length >= limit) return true;
    }
    return false;
  };

  if (take(head)) return out;
  let previous: string[] = [];
  // Unseen first; then, once everything is seen, start again from the
  // beginning: the posts this device saw longest ago come back first.
  const unseen = rest.filter((c) => !isSeen(c));
  const seenAgain = rest
    .filter(isSeen)
    .sort((a, b) => seen.get(shortId(a.id))! - seen.get(shortId(b.id))! || a.id.localeCompare(b.id));
  const firstPass = limitRuns([...freshnessShuffle(unseen, seed, now), ...seenAgain], MAX_RUN);
  if (take(firstPass.map((c) => ({ type: "post", id: c.id })))) return out;
  previous = firstPass.slice(-MAX_RUN).map((c) => c.channelId);

  // Endless: shuffled passes over everything. Skip whole passes before the offset.
  const passLength = sorted.length;
  let cycle = 1;
  if (position + passLength <= offset) {
    const skip = Math.floor((offset - position) / passLength);
    cycle += skip;
    position += skip * passLength;
    previous = [];
  }
  for (let guard = 0; guard < 1000 && out.length < limit; guard++, cycle++) {
    const pass = limitRuns(shuffle(sorted, seed + cycle * 7919), MAX_RUN, previous);
    previous = pass.slice(-MAX_RUN).map((c) => c.channelId);
    if (take(pass.map((c) => ({ type: "post", id: c.id })))) break;
  }
  return out;
}

/** The guest's Story day: their local date at (now - 4 hours), as YYYY-MM-DD. */
export function storyDay(now: Date, timeZone?: string): string {
  const shifted = new Date(now.getTime() - 4 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(shifted);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Counts are public only from 10. */
export function publicCount(value: number): number | null {
  return value >= 10 ? value : null;
}

export function timeAgo(iso: string, now = new Date()): string {
  const seconds = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d`;
  const weeks = Math.round(days / 7);
  if (weeks < 5) return `${weeks}w`;
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(iso));
}
