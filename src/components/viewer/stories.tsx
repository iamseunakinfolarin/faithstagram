"use client";

/* eslint-disable @next/next/no-img-element -- Story media from our bucket and Mux */
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { avatarUrl } from "@/lib/env";
import { mediaUrl, muxThumbnailUrl } from "@/lib/media";
import { createClient } from "@/lib/supabase/client";
import type { ViewerPost } from "@/lib/viewer/data";
import { publicCount, storyDay } from "@/lib/viewer/order";
import { useGuest } from "./guest";
import { CloseIcon, HeartIcon, ShareIcon, OfficialBadge } from "./icons";
import { ReelVideo, SoundButton, isLandscape } from "./media";
import { useGuestActions } from "./actions";
import { ChannelAvatar, usePostActions } from "./post-card";
import { usePlayback } from "./playback";

const PHOTO_MS = 7000;

export type Story = {
  id: string;
  position: number;
  viewCount: number;
  media: {
    kind: "image" | "video";
    url: string | null;
    thumbUrl: string | null;
    playbackId: string | null;
    alt: string;
    width: number | null;
    height: number | null;
  };
  post: ViewerPost;
};

export type StoryChannel = {
  id: string;
  handle: string;
  name: string;
  avatarUrl: string | null;
  verified: boolean;
  following: boolean;
  stories: Story[];
};

type StoriesState = {
  day: string | null;
  channels: StoryChannel[];
  seen: Set<string>;
  loaded: boolean;
  open: (channelId: string) => void;
  ringFor: (channelId: string) => "unseen" | "seen" | null;
};

const Context = createContext<StoriesState | null>(null);

type StoryRow = {
  id: string;
  channel_id: string;
  position: number;
  view_count: number;
  channels: { id: string; handle: string; name: string; kind: "original" | "curated"; avatar_path: string | null; verified: boolean; ministry_status: "unclaimed" | "claimed" } | null;
  posts: {
    id: string;
    format: ViewerPost["format"];
    caption: string | null;
    like_count: number;
    share_count: number;
    publish_at: string | null;
    show_in_feed: boolean;
  } | null;
  post_media: {
    kind: "image" | "video";
    storage_path: string | null;
    thumb_path: string | null;
    provider_playback_id: string | null;
    alt_text: string | null;
    width: number | null;
    height: number | null;
  } | null;
};

async function loadStories(day: string) {
  const supabase = createClient();
  const { data: session } = await supabase.auth.getSession();
  const signedIn = Boolean(session.session);

  const { data } = await supabase
    .from("stories")
    .select(
      "id, channel_id, position, view_count, " +
        "channels!stories_channel_id_fkey ( id, handle, name, kind, avatar_path, verified, ministry_status ), " +
        "posts!stories_post_fkey ( id, format, caption, like_count, share_count, publish_at, show_in_feed ), " +
        "post_media!stories_media_fkey ( kind, storage_path, thumb_path, provider_playback_id, alt_text, width, height )",
    )
    .eq("story_date", day)
    .is("removed_at", null)
    .order("position");
  const rows = ((data ?? []) as unknown as StoryRow[]).filter(
    (r) => r.channels?.kind === "original" && r.posts && r.post_media,
  );

  const storyIds = rows.map((r) => r.id);
  const postIds = [...new Set(rows.map((r) => r.posts!.id))];
  const [views, follows, likes, saves] = signedIn
    ? await Promise.all([
        storyIds.length ? supabase.from("story_views").select("story_id").in("story_id", storyIds) : { data: [] },
        supabase.from("follows").select("channel_id"),
        postIds.length ? supabase.from("likes").select("post_id").in("post_id", postIds) : { data: [] },
        postIds.length ? supabase.from("saves").select("post_id").in("post_id", postIds) : { data: [] },
      ])
    : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];
  const seen = new Set((views.data ?? []).map((r: { story_id: string }) => r.story_id));
  const followed = new Set((follows.data ?? []).map((r: { channel_id: string }) => r.channel_id));
  const liked = new Set((likes.data ?? []).map((r: { post_id: string }) => r.post_id));
  const saved = new Set((saves.data ?? []).map((r: { post_id: string }) => r.post_id));

  const byChannel = new Map<string, StoryChannel>();
  for (const r of rows) {
    const ch = r.channels!;
    const p = r.posts!;
    const m = r.post_media!;
    const channel: StoryChannel = byChannel.get(ch.id) ?? {
      id: ch.id,
      handle: ch.handle,
      name: ch.name,
      avatarUrl: avatarUrl(ch.avatar_path),
      verified: ch.verified,
      following: followed.has(ch.id),
      stories: [],
    };
    channel.stories.push({
      id: r.id,
      position: r.position,
      viewCount: r.view_count,
      media: {
        kind: m.kind,
        url: m.kind === "image" ? mediaUrl(m.storage_path) : null,
        thumbUrl:
          m.kind === "image"
            ? mediaUrl(m.thumb_path ?? m.storage_path)
            : m.provider_playback_id
              ? muxThumbnailUrl(m.provider_playback_id, 360)
              : null,
        playbackId: m.provider_playback_id,
        width: m.width,
        height: m.height,
        alt: m.alt_text ?? "",
      },
      post: {
        id: p.id,
        format: p.format,
        caption: p.caption,
        publishAt: p.publish_at ?? new Date().toISOString(),
        likeCount: p.like_count,
        shareCount: p.share_count,
        showInFeed: p.show_in_feed,
        channel: {
          id: ch.id,
          handle: ch.handle,
          name: ch.name,
          kind: ch.kind,
          avatarUrl: avatarUrl(ch.avatar_path),
          verified: ch.verified,
          unclaimed: ch.ministry_status === "unclaimed",
        },
        media: [],
        clip: null,
        liked: liked.has(p.id),
        saved: saved.has(p.id),
        following: followed.has(ch.id),
      },
    });
    byChannel.set(ch.id, channel);
  }
  return { channels: [...byChannel.values()], seen };
}

function orderChannels(channels: StoryChannel[], seen: Set<string>) {
  const unseen = (c: StoryChannel) => c.stories.some((s) => !seen.has(s.id));
  return [...channels].sort(
    (a, b) =>
      Number(b.following) - Number(a.following) ||
      Number(unseen(b)) - Number(unseen(a)) ||
      a.name.localeCompare(b.name),
  );
}

export function StoriesProvider({ children }: { children: ReactNode }) {
  const [day, setDay] = useState<string | null>(null);
  const [channels, setChannels] = useState<StoryChannel[]>([]);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [openAt, setOpenAt] = useState<{ order: string[]; index: number } | null>(null);
  const { ensureGuestSession } = useGuest();

  // The Story day is the guest's local date, changing at 4 a.m.
  useEffect(() => {
    const update = () => setDay(storyDay(new Date()));
    update();
    const timer = setInterval(update, 60_000);
    return () => clearInterval(timer);
  }, []);

  const refresh = useCallback(async () => {
    if (!day) return;
    const result = await loadStories(day);
    setChannels(result.channels);
    // Keep Stories marked as seen on this device while their views are saving.
    setSeen((prev) => new Set([...prev, ...result.seen]));
    setLoaded(true);
  }, [day]);

  // Load the day's Stories (and again when the day changes at 4 a.m.).
  useEffect(() => {
    if (!day) return;
    let cancelled = false;
    void loadStories(day).then((result) => {
      if (cancelled) return;
      setChannels(result.channels);
      setSeen((prev) => new Set([...prev, ...result.seen]));
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [day]);

  const ordered = useMemo(() => orderChannels(channels, seen), [channels, seen]);

  const open = useCallback(
    (channelId: string) => {
      const order = ordered.map((c) => c.id);
      const index = order.indexOf(channelId);
      if (index < 0) return;
      setOpenAt({ order, index });
      // Opening Stories starts a guest session, so views can be recorded.
      void ensureGuestSession()
        .then(() => refresh())
        .catch(() => undefined);
    },
    [ordered, ensureGuestSession, refresh],
  );

  const ringFor = useCallback(
    (channelId: string) => {
      const channel = channels.find((c) => c.id === channelId);
      if (!channel) return null;
      return channel.stories.some((s) => !seen.has(s.id)) ? "unseen" : "seen";
    },
    [channels, seen],
  );

  const markSeen = useCallback((storyId: string) => {
    setSeen((prev) => (prev.has(storyId) ? prev : new Set(prev).add(storyId)));
  }, []);

  const value = useMemo(
    () => ({ day, channels: ordered, seen, loaded, open, ringFor }),
    [day, ordered, seen, loaded, open, ringFor],
  );

  return (
    <Context value={value}>
      {children}
      {openAt ? (
        <StoryViewer
          channels={openAt.order.map((id) => channels.find((c) => c.id === id)).filter((c): c is StoryChannel => !!c)}
          startIndex={openAt.index}
          seen={seen}
          onSeen={markSeen}
          onClose={() => setOpenAt(null)}
        />
      ) : null}
    </Context>
  );
}

export function useStories(): StoriesState {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("useStories must be used inside StoriesProvider");
  return ctx;
}

// ---------------------------------------------------------------------------
// The row of circles on Home
// ---------------------------------------------------------------------------
export function StoriesRow() {
  const { channels, loaded, open, ringFor } = useStories();
  if (!loaded) {
    return (
      <div className="flex gap-3 overflow-hidden px-3 py-3" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="flex w-[88px] shrink-0 flex-col items-center gap-1.5">
            <span className="h-[84px] w-[84px] rounded-full bg-night-2" />
            <span className="h-2.5 w-14 rounded bg-night-2" />
          </span>
        ))}
      </div>
    );
  }
  if (!channels.length) return null;
  return (
    <nav aria-label="Stories" className="no-scrollbar flex gap-3 overflow-x-auto px-3 py-3">
      {channels.map((channel) => (
        <button
          key={channel.id}
          type="button"
          onClick={() => open(channel.id)}
          className="flex w-[88px] shrink-0 flex-col items-center gap-1.5"
          aria-label={`${channel.name} Stories${ringFor(channel.id) === "unseen" ? ", new" : ""}`}
        >
          <ChannelAvatar channel={channel} size={84} ring={ringFor(channel.id)} />
          <span className="w-full truncate text-center text-xs text-ink-2">{channel.name}</span>
        </button>
      ))}
    </nav>
  );
}

// ---------------------------------------------------------------------------
// The full-screen viewer
// ---------------------------------------------------------------------------
function StoryViewer({
  channels,
  startIndex,
  seen,
  onSeen,
  onClose,
}: {
  channels: StoryChannel[];
  startIndex: number;
  seen: Set<string>;
  onSeen: (storyId: string) => void;
  onClose: () => void;
}) {
  const [channelIndex, setChannelIndex] = useState(startIndex);
  const channel = channels[channelIndex];
  const firstUnseen = useCallback(
    (c: StoryChannel) => Math.max(0, c.stories.findIndex((s) => !seen.has(s.id))),
    [seen],
  );
  const [storyIndex, setStoryIndex] = useState(() => (channel ? firstUnseen(channel) : 0));
  const [held, setHeld] = useState(false);
  const [progress, setProgress] = useState(0);
  const story = channel?.stories[storyIndex];
  const { recordStoryView } = useGuestActions();
  const { setPaused } = usePlayback();

  // Pause feed videos while the viewer is open; restore scroll on close.
  useEffect(() => {
    setPaused(true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      setPaused(false);
      document.body.style.overflow = overflow;
    };
  }, [setPaused]);

  const goToChannel = useCallback(
    (index: number) => {
      const next = channels[index];
      if (!next) return onClose();
      setChannelIndex(index);
      setStoryIndex(firstUnseen(next));
      setProgress(0);
    },
    [channels, firstUnseen, onClose],
  );

  const nextChannel = useCallback(() => {
    // After a channel's last Story, go to the next unseen channel.
    for (let i = channelIndex + 1; i < channels.length; i++) {
      if (channels[i].stories.some((s) => !seen.has(s.id))) return goToChannel(i);
    }
    onClose();
  }, [channelIndex, channels, seen, goToChannel, onClose]);

  const next = useCallback(() => {
    if (!channel) return onClose();
    if (storyIndex < channel.stories.length - 1) {
      setStoryIndex(storyIndex + 1);
      setProgress(0);
    } else nextChannel();
  }, [channel, storyIndex, nextChannel, onClose]);

  const back = useCallback(() => {
    if (storyIndex > 0) {
      setStoryIndex(storyIndex - 1);
      setProgress(0);
    } else if (channelIndex > 0) {
      const prev = channels[channelIndex - 1];
      setChannelIndex(channelIndex - 1);
      setStoryIndex(prev.stories.length - 1);
      setProgress(0);
    } else setProgress(0);
  }, [storyIndex, channelIndex, channels]);

  // Each Story starts playing, whatever happened on the last one.
  const [shownStoryId, setShownStoryId] = useState(story?.id);
  if (story?.id !== shownStoryId) {
    setShownStoryId(story?.id);
    if (held) setHeld(false);
  }

  // Record the view when each Story shows.
  useEffect(() => {
    if (!story) return;
    onSeen(story.id);
    void recordStoryView(story.id).catch(() => undefined);
  }, [story, onSeen, recordStoryView]);

  // Photos and cards stay up 7 seconds; holding pauses the clock.
  useEffect(() => {
    if (!story || story.media.kind !== "image" || held) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      setProgress((p) => {
        const value = p + (now - last) / PHOTO_MS;
        if (value >= 1) {
          queueMicrotask(next);
          return 1;
        }
        return value;
      });
      last = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [story, held, next]);

  // Preload the next Story.
  useEffect(() => {
    const upcoming = channel?.stories[storyIndex + 1] ?? channels[channelIndex + 1]?.stories[0];
    const src = upcoming?.media.url ?? upcoming?.media.thumbUrl;
    if (src) new Image().src = src;
  }, [channel, storyIndex, channels, channelIndex]);

  // Keyboard: arrows move, Escape closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, back, onClose]);

  // Gestures: tap right/left, hold to pause, swipe sideways between channels, swipe down to close.
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearHoldTimer = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };
  const onPointerDown = (e: React.PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY, t: Date.now() };
    clearHoldTimer();
    holdTimer.current = setTimeout(() => setHeld(true), 220);
  };
  // A finger that moves is a swipe, not a hold: never pause for it.
  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (s && holdTimer.current && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) clearHoldTimer();
  };
  // The phone took the touch over (e.g. a system gesture): release everything.
  const onPointerCancel = () => {
    clearHoldTimer();
    start.current = null;
    setHeld(false);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    clearHoldTimer();
    const s = start.current;
    start.current = null;
    const wasHeld = held;
    setHeld(false);
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (dy > 90 && Math.abs(dy) > Math.abs(dx)) return onClose();
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) return channelIndex < channels.length - 1 ? goToChannel(channelIndex + 1) : onClose();
      return channelIndex > 0 ? goToChannel(channelIndex - 1) : undefined;
    }
    if (wasHeld) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (e.clientX - rect.left < rect.width * 0.3) back();
    else next();
  };

  useEffect(() => () => clearHoldTimer(), []);

  if (!channel || !story) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${channel.name} Stories`}
      className="theme-dark fixed inset-0 z-50 flex justify-center bg-black"
    >
      <div className="relative h-full w-full max-w-[480px] overflow-hidden">
        {/* Media */}
        <div
          className="absolute inset-0 touch-none"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerMove={onPointerMove}
          onPointerCancel={onPointerCancel}
          onContextMenu={(e) => e.preventDefault()}
        >
          {story.media.kind === "video" && story.media.playbackId ? (
            // One player for every Story video (no key), so a player the
            // guest's tap unlocked keeps its sound from Story to Story.
            <ReelVideo
              playbackId={story.media.playbackId}
              playing={!held}
              loop={false}
              fit={isLandscape(story.media) ? "contain" : "cover"}
              title={story.post.caption ?? channel.name}
              onEnded={next}
              onProgress={setProgress}
            />
          ) : story.media.url ? (
            <>
              <img
                src={story.media.thumbUrl ?? story.media.url}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl"
              />
              <img
                key={story.id}
                src={story.media.url}
                alt={story.media.alt}
                className="absolute inset-0 m-auto max-h-full w-full object-contain"
                draggable={false}
              />
            </>
          ) : null}
        </div>

        {/* Progress bars and header */}
        <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/60 to-transparent px-3 pb-6 pt-[max(env(safe-area-inset-top),12px)]">
          <div className="flex gap-1">
            {channel.stories.map((s, i) => (
              <span key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
                <span
                  className="block h-full origin-left bg-white"
                  style={{ transform: `scaleX(${i < storyIndex ? 1 : i === storyIndex ? progress : 0})` }}
                />
              </span>
            ))}
          </div>
          <div className="pointer-events-auto mt-3 flex items-center gap-3">
            <Link href={`/c/${channel.handle}`} onClick={onClose} className="flex items-center gap-2">
              <ChannelAvatar channel={channel} size={32} />
              <span className="text-sm font-semibold text-white">{channel.name}</span>
              {channel.verified ? <OfficialBadge className="shrink-0" /> : null}
            </Link>
            {publicCount(story.viewCount) !== null ? (
              <span className="text-xs text-white/70">{publicCount(story.viewCount)} views</span>
            ) : null}
            {story.media.kind === "video" ? <SoundButton className="ml-auto" /> : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Stories"
              className={`p-1 text-white ${story.media.kind === "video" ? "" : "ml-auto"}`}
            >
              <CloseIcon />
            </button>
          </div>
        </div>

        <StoryFooter key={story.post.id} story={story} onLeave={onClose} />
      </div>
    </div>
  );
}

function StoryFooter({ story, onLeave }: { story: Story; onLeave: () => void }) {
  const actions = usePostActions(story.post);
  return (
    <div className="absolute inset-x-0 bottom-0 flex items-center gap-4 bg-gradient-to-t from-black/70 to-transparent px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-10">
      <Link
        href={`/p/${story.post.id}`}
        onClick={onLeave}
        className="rounded-full border border-white/40 px-4 py-1.5 text-sm font-semibold text-white"
      >
        See post
      </Link>
      <button
        type="button"
        onClick={() => actions.toggleLike()}
        aria-pressed={actions.liked}
        aria-label={actions.liked ? "Unlike" : "Like"}
        className={`ml-auto ${actions.liked ? "text-accent" : "text-white"}`}
      >
        <HeartIcon filled={actions.liked} width={28} height={28} />
      </button>
      <button type="button" onClick={actions.share} aria-label="Share" className="text-white">
        <ShareIcon width={28} height={28} />
      </button>
      {actions.message ? <span className="sr-only" role="status">{actions.message}</span> : null}
    </div>
  );
}
