"use client";

/* eslint-disable @next/next/no-img-element -- channel photos from our avatars bucket */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import { publicEnv } from "@/lib/env";
import type { ViewerChannel, ViewerPost } from "@/lib/viewer/data";
import { publicCount, timeAgo } from "@/lib/viewer/order";
import { shareLink, useGuestActions, useOptimisticToggle } from "./actions";
import { HeartIcon, OfficialBadge, SaveIcon, ShareIcon } from "./icons";
import { ClipEmbed, DoubleTap, ImageCarousel, PausedMark, PostImage, ReelVideo, SoundButton, isLandscape, useTapToPause } from "./media";
import { useOnScreen } from "./playback";
import { useMarkSeen } from "./seen";
import { useVideoSlot } from "./video-pool";

export function postUrl(id: string): string {
  return `${publicEnv.siteUrl.replace(/\/$/, "")}/p/${id}`;
}

export function ChannelAvatar({
  channel,
  size = 36,
  ring,
}: {
  channel: Pick<ViewerChannel, "name" | "avatarUrl">;
  size?: number;
  ring?: "unseen" | "seen" | null;
}) {
  // Big circles (Stories row, profiles) get a thicker ring.
  const pad = size >= 70 ? "p-[3px]" : "p-[2px]";
  const ringClass = ring === "unseen" ? pad : ring === "seen" ? `${pad} bg-ink-3/60` : "";
  return (
    <span
      className={`inline-flex shrink-0 rounded-full ${ringClass}`}
      style={{
        width: size,
        height: size,
        // New Stories: a warm gold gradient, so "new" reads at a glance.
        ...(ring === "unseen" ? { backgroundImage: "linear-gradient(45deg, #C9781E, #E8B04B 45%, #F7D774)" } : null),
      }}
    >
      <span className="inline-flex h-full w-full overflow-hidden rounded-full border-2 border-night bg-night-3">
        {channel.avatarUrl ? (
          <img src={channel.avatarUrl} alt="" width={size} height={size} className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center font-display text-sm text-accent-ink">
            {channel.name.slice(0, 1)}
          </span>
        )}
      </span>
    </span>
  );
}

export function FollowButton({
  channelId,
  initial,
  compact,
  onChange,
}: {
  channelId: string;
  initial: boolean;
  compact?: boolean;
  onChange?: (following: boolean) => void;
}) {
  const { setFollowing } = useGuestActions();
  const write = useCallback(
    async (next: boolean) => {
      await setFollowing(channelId, next);
      onChange?.(next);
    },
    [channelId, setFollowing, onChange],
  );
  const { on, toggle, error } = useOptimisticToggle(initial, write);
  return (
    <button
      type="button"
      onClick={() => toggle()}
      aria-pressed={on}
      title={error ?? undefined}
      className={
        compact
          ? `rounded-lg px-3 py-1 text-sm font-semibold ${on ? "bg-night-3 text-ink-2" : "bg-accent text-on-accent"}`
          : `rounded-lg px-5 py-1.5 text-sm font-semibold ${
              on ? "border border-line bg-night-2 text-ink" : "bg-accent text-on-accent"
            }`
      }
    >
      {on ? "Following" : "Follow"}
    </button>
  );
}

/** Like, save and share state for one post, with instant updates and rollback. */
export function usePostActions(post: ViewerPost) {
  const { setLiked, setSaved, recordShare } = useGuestActions();
  const [likeDelta, setLikeDelta] = useState(0);
  const [shareDelta, setShareDelta] = useState(0);
  const [message, setMessage] = useState<string | null>(null);

  const like = useOptimisticToggle(
    post.liked,
    useCallback(
      async (next: boolean) => {
        setLikeDelta((d) => d + (next ? 1 : -1));
        try {
          await setLiked(post.id, next);
        } catch (e) {
          setLikeDelta((d) => d - (next ? 1 : -1));
          throw e;
        }
      },
      [post.id, setLiked],
    ),
  );
  const save = useOptimisticToggle(
    post.saved,
    useCallback((next: boolean) => setSaved(post.id, next), [post.id, setSaved]),
  );

  const share = useCallback(async () => {
    try {
      const target = await shareLink(postUrl(post.id), `${post.channel.name} on ${APP_NAME}`);
      if (!target) return;
      if (target === "copy_link") setMessage("Link copied");
      setShareDelta((d) => d + 1);
      await recordShare(post.id, target).catch(() => setShareDelta((d) => d - 1));
    } catch {
      setMessage("Could not share this post.");
    }
    setTimeout(() => setMessage(null), 2000);
  }, [post.id, post.channel.name, recordShare]);

  return {
    liked: like.on,
    toggleLike: like.toggle,
    saved: save.on,
    toggleSave: save.toggle,
    share,
    likes: post.likeCount + likeDelta,
    shares: post.shareCount + shareDelta,
    message: message ?? like.error ?? save.error,
  };
}

export function ActionBar({
  actions,
  layout = "row",
}: {
  actions: ReturnType<typeof usePostActions>;
  layout?: "row" | "column";
}) {
  const likes = publicCount(actions.likes);
  const shares = publicCount(actions.shares);
  const column = layout === "column";
  const button = `flex items-center gap-1.5 ${column ? "flex-col text-xs" : ""}`;

  return (
    <div className={column ? "flex flex-col items-center gap-5" : "flex items-center gap-4"}>
      <button
        type="button"
        onClick={() => actions.toggleLike()}
        aria-pressed={actions.liked}
        aria-label={actions.liked ? "Unlike" : "Like"}
        className={`${button} ${actions.liked ? "text-accent-ink" : "text-ink"}`}
      >
        <HeartIcon filled={actions.liked} width={26} height={26} />
        {column && likes !== null ? <span>{likes}</span> : null}
      </button>
      <button type="button" onClick={actions.share} aria-label="Share" className={`${button} text-ink`}>
        <ShareIcon width={26} height={26} />
        {shares !== null ? <span className="text-xs">{shares}</span> : null}
      </button>
      <button
        type="button"
        onClick={() => actions.toggleSave()}
        aria-pressed={actions.saved}
        aria-label={actions.saved ? "Remove from Saved" : "Save"}
        className={`${button} ${actions.saved ? "text-accent-ink" : "text-ink"} ${column ? "" : "ml-auto"}`}
      >
        <SaveIcon filled={actions.saved} width={26} height={26} />
      </button>
    </div>
  );
}

function Caption({ text }: { text: string | null }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  const long = text.length > 140 || text.includes("\n");
  return (
    <p className="whitespace-pre-line text-sm leading-relaxed text-ink">
      {open || !long ? text : `${text.split("\n")[0].slice(0, 140)}… `}
      {long && !open ? (
        <button type="button" onClick={() => setOpen(true)} className="text-ink-3">
          more
        </button>
      ) : null}
    </p>
  );
}

export function PostHeader({ post, showFollow = true }: { post: ViewerPost; showFollow?: boolean }) {
  return (
    <header className="flex items-center gap-3 px-3 py-2.5">
      <Link href={`/c/${post.channel.handle}`} className="flex min-w-0 flex-1 items-center gap-3">
        <ChannelAvatar channel={post.channel} />
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold text-ink">{post.channel.name}</span>
            {post.channel.kind === "original" ? <OfficialBadge className="shrink-0" /> : null}
            {post.channel.kind === "curated" ? (
              <span className="rounded border border-line px-1.5 text-[10px] uppercase tracking-wide text-ink-3">
                Curated
              </span>
            ) : null}
          </span>
          <span className="block text-xs text-ink-3">{timeAgo(post.publishAt)}</span>
        </span>
      </Link>
      {showFollow && !post.following ? <FollowButton channelId={post.channel.id} initial={false} compact /> : null}
    </header>
  );
}

function PostMedia({
  post,
  onDoubleTap,
  priority,
  feed,
}: {
  post: ViewerPost;
  onDoubleTap: () => void;
  priority?: boolean;
  feed?: boolean;
}) {
  const router = useRouter();
  const { ref, near, playing } = useOnScreen<HTMLDivElement>(`feed-${post.id}`);
  const pause = useTapToPause(playing);
  const first = post.media[0];
  const videoArea = useRef<HTMLDivElement>(null);
  const isVideo = post.format === "video" && Boolean(first?.playbackId);
  const slot = useVideoSlot(
    `feed-${post.id}`,
    near && isVideo,
    isVideo && first?.playbackId
      ? {
          playbackId: first.playbackId,
          playing: pause.playing,
          title: post.caption ?? post.channel.name,
          fit: isLandscape(first) ? "contain" : "cover",
        }
      : null,
    videoArea,
  );

  let body: React.ReactNode = null;
  if (post.format === "clip" && post.clip) {
    body = <ClipEmbed clip={post.clip} playing={playing} near={near} />;
  } else if (post.format === "video" && first?.playbackId) {
    body = (
      <div className="relative">
        {/* In the Home feed a Reel is cropped to 4:5 so the whole post fits on
            screen, and a tap opens it full screen in Reels. Elsewhere it shows
            at 9:16 and a tap pauses it. */}
        <DoubleTap
          onDoubleTap={onDoubleTap}
          onSingleTap={feed ? () => router.push(`/reels?start=${post.id}`) : pause.toggle}
          className={`${
            isLandscape(first)
              ? "aspect-video w-full"
              : feed
                ? "aspect-[4/5] w-full"
                : "aspect-[9/16] max-h-[80vh] w-full"
          } ${slot.pooled ? "" : "bg-black"}`}
        >
          {/* In the Home feed the video plays in a shared player behind this area. */}
          <div ref={videoArea} className="h-full w-full">
            {slot.hasPlayer ? null : !slot.pooled && near ? (
              <ReelVideo
                playbackId={first.playbackId}
                playing={pause.playing}
                title={post.caption ?? post.channel.name}
                fit={isLandscape(first) ? "contain" : "cover"}
              />
            ) : first.thumbUrl ? (
              <img
                src={first.thumbUrl}
                alt=""
                className={`h-full w-full bg-black ${isLandscape(first) ? "object-contain" : "object-cover"}`}
              />
            ) : null}
          </div>
          <PausedMark show={pause.userPaused} />
        </DoubleTap>
        <SoundButton className="absolute bottom-3 right-3" />
      </div>
    );
  } else if (post.format === "carousel") {
    body = (
      <DoubleTap onDoubleTap={onDoubleTap}>
        <ImageCarousel media={post.media} priority={priority} />
      </DoubleTap>
    );
  } else if (first) {
    body = (
      <DoubleTap onDoubleTap={onDoubleTap} className="w-full">
        <div style={{ aspectRatio: first.width && first.height ? `${first.width / first.height}` : "4 / 5" }}>
          <PostImage media={first} priority={priority} />
        </div>
      </DoubleTap>
    );
  }
  return <div ref={ref}>{body}</div>;
}

/** `feed`: shown in the Home feed (4:5 Reels that open full screen, and a snap point). */
export function PostCard({ post, priority, feed }: { post: ViewerPost; priority?: boolean; feed?: boolean }) {
  const actions = usePostActions(post);
  const likes = publicCount(actions.likes);
  const article = useRef<HTMLElement>(null);
  useMarkSeen(post.id, article);

  return (
    <article ref={article} className={`border-b border-line/60 pb-4 ${feed ? "snap-start" : ""}`}>
      <PostHeader post={post} />
      <PostMedia post={post} priority={priority} feed={feed} onDoubleTap={() => actions.toggleLike(true)} />
      <div className="space-y-2 px-3 pt-3">
        <ActionBar actions={actions} />
        {likes !== null ? (
          <p className="text-sm font-semibold text-ink">
            {likes.toLocaleString()} likes{post.format === "clip" ? ` on ${APP_NAME}` : ""}
          </p>
        ) : null}
        <Caption text={post.caption} />
        {actions.message ? (
          <p role="status" className="text-xs text-ink-3">
            {actions.message}
          </p>
        ) : null}
      </div>
    </article>
  );
}
