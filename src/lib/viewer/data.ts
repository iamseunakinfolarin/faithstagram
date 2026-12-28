import "server-only";
import { avatarUrl } from "@/lib/env";
import { mediaUrl, muxThumbnailUrl } from "@/lib/media";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";
import { pageOfSequence, seenRanks, type Candidate, type Entry } from "./order";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Format = Database["public"]["Enums"]["post_format"];
type Platform = Database["public"]["Enums"]["clip_platform"];

export type ViewerChannel = {
  id: string;
  handle: string;
  name: string;
  kind: "original" | "curated";
  avatarUrl: string | null;
  /** Gold badge: reviewed by Faithstagram (docs/product-plan.md). */
  verified: boolean;
  /** Set up by Faithstagram from public content; the ministry has not claimed it yet. */
  unclaimed: boolean;
};

export type ViewerMedia = {
  id: string;
  kind: "image" | "video";
  position: number;
  url: string | null;
  thumbUrl: string | null;
  width: number | null;
  height: number | null;
  alt: string;
  playbackId: string | null;
  duration: number | null;
};

export type ViewerPost = {
  id: string;
  format: Format;
  caption: string | null;
  publishAt: string;
  likeCount: number;
  shareCount: number;
  showInFeed: boolean;
  channel: ViewerChannel;
  media: ViewerMedia[];
  clip: { platform: Platform; externalId: string; url: string } | null;
  liked: boolean;
  saved: boolean;
  following: boolean;
};

export type FeedItem = ViewerPost | { type: "caught_up" };
export type FeedKind = "home" | "reels";
export type FeedPage = { items: FeedItem[]; nextCursor: string | null };

export const PAGE_SIZE: Record<FeedKind | "saved", number> = { home: 6, reels: 4, saved: 12 };

const POST_SELECT =
  "id, format, caption, publish_at, like_count, share_count, show_in_feed, clip_platform, clip_external_id, clip_url, " +
  "channels ( id, handle, name, kind, avatar_path, verified, ministry_status ), " +
  "post_media ( id, kind, position, storage_path, thumb_path, width, height, alt_text, provider_playback_id, duration_seconds, status )";

type PostRow = {
  id: string;
  format: Format;
  caption: string | null;
  publish_at: string | null;
  like_count: number;
  share_count: number;
  show_in_feed: boolean;
  clip_platform: Platform | null;
  clip_external_id: string | null;
  clip_url: string | null;
  channels: { id: string; handle: string; name: string; kind: "original" | "curated"; avatar_path: string | null; verified: boolean; ministry_status: "unclaimed" | "claimed" } | null;
  post_media: {
    id: string;
    kind: "image" | "video";
    position: number;
    storage_path: string | null;
    thumb_path: string | null;
    width: number | null;
    height: number | null;
    alt_text: string | null;
    provider_playback_id: string | null;
    duration_seconds: number | null;
    status: string;
  }[];
};

/** The signed-in user (staff or anonymous guest), if any. Reading needs no session. */
export async function getViewer(): Promise<{ supabase: Supabase; userId: string | null }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, userId: data?.claims?.sub ?? null };
}

function toChannel(row: NonNullable<PostRow["channels"]>): ViewerChannel {
  return {
    id: row.id,
    handle: row.handle,
    name: row.name,
    kind: row.kind,
    avatarUrl: avatarUrl(row.avatar_path),
    verified: row.verified,
    unclaimed: row.ministry_status === "unclaimed",
  };
}

function toPost(row: PostRow, state: { liked: Set<string>; saved: Set<string>; following: Set<string> }): ViewerPost | null {
  if (!row.channels || !row.publish_at) return null;
  const media = [...(row.post_media ?? [])]
    .filter((m) => m.status === "ready")
    .sort((a, b) => a.position - b.position)
    .map<ViewerMedia>((m) => ({
      id: m.id,
      kind: m.kind,
      position: m.position,
      url: m.kind === "image" ? mediaUrl(m.storage_path) : null,
      thumbUrl:
        m.kind === "image"
          ? mediaUrl(m.thumb_path ?? m.storage_path)
          : m.provider_playback_id
            ? muxThumbnailUrl(m.provider_playback_id, 640)
            : null,
      width: m.width,
      height: m.height,
      alt: m.alt_text ?? "",
      playbackId: m.provider_playback_id,
      duration: m.duration_seconds,
    }));
  return {
    id: row.id,
    format: row.format,
    caption: row.caption,
    publishAt: row.publish_at,
    likeCount: row.like_count,
    shareCount: row.share_count,
    showInFeed: row.show_in_feed,
    channel: toChannel(row.channels),
    media,
    clip:
      row.format === "clip" && row.clip_platform && row.clip_external_id && row.clip_url
        ? { platform: row.clip_platform, externalId: row.clip_external_id, url: row.clip_url }
        : null,
    liked: state.liked.has(row.id),
    saved: state.saved.has(row.id),
    following: state.following.has(row.channels.id),
  };
}

/** The guest's own likes, saves and follows (row rules return only their own). */
async function viewerState(supabase: Supabase, userId: string | null, postIds: string[], channelIds: string[]) {
  const empty = { liked: new Set<string>(), saved: new Set<string>(), following: new Set<string>() };
  if (!userId || (!postIds.length && !channelIds.length)) return empty;
  const [likes, saves, follows] = await Promise.all([
    postIds.length ? supabase.from("likes").select("post_id").in("post_id", postIds) : { data: [] },
    postIds.length ? supabase.from("saves").select("post_id").in("post_id", postIds) : { data: [] },
    channelIds.length ? supabase.from("follows").select("channel_id").in("channel_id", channelIds) : { data: [] },
  ]);
  return {
    liked: new Set((likes.data ?? []).map((r) => r.post_id)),
    saved: new Set((saves.data ?? []).map((r) => r.post_id)),
    following: new Set((follows.data ?? []).map((r) => r.channel_id)),
  };
}

/** Loads full posts by ID, in the given order. Missing or unreadable posts are skipped. */
export async function loadPosts(supabase: Supabase, userId: string | null, ids: string[]): Promise<ViewerPost[]> {
  if (!ids.length) return [];
  const { data } = await supabase.from("posts").select(POST_SELECT).in("id", ids);
  const rows = (data ?? []) as unknown as PostRow[];
  const channelIds = [...new Set(rows.map((r) => r.channels?.id).filter((c): c is string => Boolean(c)))];
  const state = await viewerState(supabase, userId, ids, channelIds);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids
    .map((id) => byId.get(id))
    .filter((r): r is PostRow => Boolean(r))
    .map((r) => toPost(r, state))
    .filter((p): p is ViewerPost => Boolean(p));
}

// ---------------------------------------------------------------------------
// Feeds
// ---------------------------------------------------------------------------
type Cursor = { s: number; o: number };

export function encodeCursor(cursor: Cursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

export function decodeCursor(value: string | null | undefined): Cursor | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Cursor;
    if (Number.isInteger(parsed.s) && Number.isInteger(parsed.o) && parsed.o >= 0) return parsed;
  } catch {
    // fall through
  }
  return null;
}

async function feedCandidates(supabase: Supabase, kind: FeedKind): Promise<Candidate[]> {
  let query = supabase
    .from("posts")
    .select("id, channel_id, publish_at")
    .eq("status", "published")
    .eq("show_in_feed", true)
    .lte("publish_at", new Date().toISOString())
    .order("publish_at", { ascending: false })
    .limit(5000);
  if (kind === "reels") query = query.in("format", ["video", "clip"]);
  const { data } = await query;
  return (data ?? [])
    .filter((r) => r.publish_at)
    .map((r) => ({ id: r.id, channelId: r.channel_id, publishAt: r.publish_at! }));
}

/**
 * One page of the Home or Reels feed. `seen` is the device's list of posts it
 * has already shown (short IDs, oldest first); those come after unseen posts.
 */
export async function getFeedPage(
  kind: FeedKind,
  cursorValue?: string | null,
  seen?: readonly string[],
): Promise<FeedPage> {
  const { supabase, userId } = await getViewer();
  const cursor = decodeCursor(cursorValue) ?? { s: Math.floor(Math.random() * 2 ** 31), o: 0 };
  const candidates = await feedCandidates(supabase, kind);
  if (!candidates.length) return { items: [], nextCursor: null };

  let followed = new Set<string>();
  if (kind === "home" && userId) {
    const { data } = await supabase.from("follows").select("channel_id");
    followed = new Set((data ?? []).map((r) => r.channel_id));
  }

  const limit = PAGE_SIZE[kind];
  const entries: Entry[] = pageOfSequence({
    candidates,
    followedChannelIds: followed,
    now: new Date(),
    seed: cursor.s,
    offset: cursor.o,
    limit,
    withFollowedFirst: kind === "home",
    seen: seenRanks(seen),
  });
  const posts = await loadPosts(
    supabase,
    userId,
    entries.flatMap((e) => (e.type === "post" ? [e.id] : [])),
  );
  const byId = new Map(posts.map((p) => [p.id, p]));
  const items: FeedItem[] = [];
  for (const entry of entries) {
    if (entry.type === "caught_up") items.push({ type: "caught_up" });
    else if (byId.has(entry.id)) items.push(byId.get(entry.id)!);
  }
  return { items, nextCursor: encodeCursor({ s: cursor.s, o: cursor.o + entries.length }) };
}

export async function getSavedPage(offset = 0): Promise<{ items: ViewerPost[]; nextOffset: number | null }> {
  const { supabase, userId } = await getViewer();
  if (!userId) return { items: [], nextOffset: null };
  const limit = PAGE_SIZE.saved;
  const { data } = await supabase
    .from("saves")
    .select("post_id")
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  const ids = (data ?? []).map((r) => r.post_id);
  const items = await loadPosts(supabase, userId, ids);
  return { items, nextOffset: ids.length === limit ? offset + limit : null };
}

export async function getPost(id: string): Promise<ViewerPost | null> {
  const { supabase, userId } = await getViewer();
  const [post] = await loadPosts(supabase, userId, [id]);
  return post ?? null;
}

// ---------------------------------------------------------------------------
// Channel profiles
// ---------------------------------------------------------------------------
export type ChannelProfile = ViewerChannel & {
  bio: string | null;
  followerCount: number;
  contactEmail: string | null;
  following: boolean;
  posts: { id: string; format: Format; thumbUrl: string | null; alt: string }[];
};

export async function getChannelProfile(handle: string): Promise<ChannelProfile | null> {
  const { supabase, userId } = await getViewer();
  const { data: channel } = await supabase
    .from("channels")
    .select("id, handle, name, kind, avatar_path, bio, follower_count, contact_email, status, verified, ministry_status")
    .eq("handle", handle.toLowerCase())
    .eq("status", "active")
    .maybeSingle();
  if (!channel) return null;

  const [{ data: rows }, follow] = await Promise.all([
    supabase
      .from("posts")
      .select("id, format, show_in_feed, post_media ( kind, position, storage_path, thumb_path, provider_playback_id, alt_text, status )")
      .eq("channel_id", channel.id)
      .eq("status", "published")
      .eq("show_in_feed", true)
      .lte("publish_at", new Date().toISOString())
      .order("publish_at", { ascending: false })
      .limit(90),
    userId
      ? supabase.from("follows").select("channel_id").eq("channel_id", channel.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return {
    id: channel.id,
    handle: channel.handle,
    name: channel.name,
    kind: channel.kind,
    avatarUrl: avatarUrl(channel.avatar_path),
    verified: channel.verified,
    unclaimed: channel.ministry_status === "unclaimed",
    bio: channel.bio,
    followerCount: channel.follower_count,
    contactEmail: channel.kind === "curated" ? channel.contact_email : null,
    following: Boolean(follow.data),
    posts: (rows ?? []).map((p) => {
      const first = [...(p.post_media ?? [])]
        .filter((m) => m.status === "ready")
        .sort((a, b) => a.position - b.position)[0];
      const thumbUrl = !first
        ? null
        : first.kind === "video"
          ? first.provider_playback_id
            ? muxThumbnailUrl(first.provider_playback_id, 360)
            : null
          : mediaUrl(first.thumb_path ?? first.storage_path);
      return { id: p.id, format: p.format, thumbUrl, alt: first?.alt_text ?? "" };
    }),
  };
}
