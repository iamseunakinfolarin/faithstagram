"use client";

/* eslint-disable @next/next/no-img-element -- Mux thumbnails as placeholders */
import Link from "next/link";
import { useRef } from "react";
import { APP_NAME } from "@/lib/brand";
import type { FeedItem, ViewerPost } from "@/lib/viewer/data";
import { publicCount } from "@/lib/viewer/order";
import { useInfiniteFeed } from "./home-feed";
import { OfficialBadge } from "./icons";
import { ClipEmbed, DoubleTap, PausedMark, ReelVideo, SoundButton, isLandscape, useTapToPause } from "./media";
import { ActionBar, ChannelAvatar, FollowButton, usePostActions } from "./post-card";
import { useOnScreen } from "./playback";
import { useMarkSeen } from "./seen";
import { useVideoSlot, VideoPool } from "./video-pool";

/** Screen height minus the bottom bar and the phone's top and bottom safe areas. */
const ITEM_HEIGHT = "calc(100dvh - 56px - env(safe-area-inset-top) - env(safe-area-inset-bottom))";

function ChannelLine({ post }: { post: ViewerPost }) {
  return (
    <div className="flex items-center gap-2">
      <Link href={`/c/${post.channel.handle}`} className="flex min-w-0 items-center gap-2">
        <ChannelAvatar channel={post.channel} size={32} />
        <span className="truncate text-sm font-semibold text-ink">{post.channel.name}</span>
        {post.channel.kind === "original" ? <OfficialBadge className="shrink-0" /> : null}
        {post.channel.kind === "curated" ? (
          <span className="rounded border border-line px-1.5 text-[10px] uppercase tracking-wide text-ink-3">Curated</span>
        ) : null}
      </Link>
      {!post.following ? <FollowButton channelId={post.channel.id} initial={false} compact /> : null}
    </div>
  );
}

function ReelItem({ post, index }: { post: ViewerPost; index: number }) {
  const { ref, near, playing } = useOnScreen<HTMLElement>(`reel-${post.id}-${index}`);
  useMarkSeen(post.id, ref);
  const actions = usePostActions(post);
  const pause = useTapToPause(playing);
  const media = post.media[0];
  const videoArea = useRef<HTMLDivElement>(null);
  const landscape = isLandscape(media);
  const slot = useVideoSlot(
    `reel-${post.id}-${index}`,
    near && post.format !== "clip",
    media?.playbackId
      ? { playbackId: media.playbackId, playing: pause.playing, title: post.caption ?? post.channel.name, fit: landscape ? "contain" : "cover" }
      : null,
    videoArea,
  );

  if (post.format === "clip" && post.clip) {
    const likes = publicCount(actions.likes);
    return (
      <section
        ref={ref}
        className="flex snap-start snap-always flex-col justify-center gap-3 px-3"
        style={{ height: ITEM_HEIGHT }}
        aria-label={`Clip from ${post.channel.name}`}
      >
        <ChannelLine post={post} />
        {/* The platform's own player, with nothing drawn on top of it. */}
        <div className="mx-auto w-full overflow-hidden rounded-xl" style={{ maxWidth: "min(100%, calc((100dvh - 230px) * 9 / 16))" }}>
          <ClipEmbed clip={post.clip} playing={playing} near={near} />
        </div>
        <div className="space-y-1">
          <ActionBar actions={actions} />
          <p className="text-xs text-ink-3">
            {likes !== null ? `${likes.toLocaleString()} likes on ${APP_NAME}` : `Shared on ${APP_NAME}`}
          </p>
        </div>
      </section>
    );
  }

  if (!media?.playbackId) return null;

  return (
    <section
      ref={ref}
      className={`relative snap-start snap-always overflow-hidden ${slot.pooled ? "" : "bg-black"}`}
      style={{ height: ITEM_HEIGHT }}
      aria-label={`Reel from ${post.channel.name}`}
    >
      <DoubleTap onDoubleTap={() => actions.toggleLike(true)} onSingleTap={pause.toggle} className="absolute inset-0">
        {/* With a shared player, the video plays in the layer behind this area. */}
        <div ref={videoArea} className="h-full w-full">
          {slot.hasPlayer ? null : !slot.pooled && near ? (
            <ReelVideo
              playbackId={media.playbackId}
              playing={pause.playing}
              title={post.caption ?? post.channel.name}
              fit={landscape ? "contain" : "cover"}
            />
          ) : media.thumbUrl ? (
            <img src={media.thumbUrl} alt="" className={`h-full w-full bg-black ${landscape ? "object-contain" : "object-cover"}`} />
          ) : null}
        </div>
        <PausedMark show={pause.userPaused} />
      </DoubleTap>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-4 pt-16">
        <div className="pointer-events-auto mr-14 space-y-2">
          <ChannelLine post={post} />
          {post.caption ? <p className="line-clamp-2 text-sm text-ink">{post.caption}</p> : null}
        </div>
      </div>
      <div className="absolute bottom-6 right-2">
        <ActionBar actions={actions} layout="column" />
      </div>
      <SoundButton className="absolute right-3 top-3" />
      {actions.message ? (
        <p role="status" className="absolute left-1/2 top-12 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-xs text-white">
          {actions.message}
        </p>
      ) : null}
    </section>
  );
}

/** Reels: the first page loads on the device (see useInfiniteFeed); `initialItems` holds a Reel opened from Home. */
export function ReelsFeed({ initialItems }: { initialItems: FeedItem[] }) {
  const { items, sentinel, done } = useInfiniteFeed("reels", initialItems);
  const posts = items.filter((i): i is ViewerPost => !("type" in i));

  if (!posts.length) {
    return (
      <div className="theme-dark flex items-center justify-center bg-night px-6 text-center text-ink-3" style={{ height: ITEM_HEIGHT }}>
        {done ? "Reels will appear here soon." : <span className="h-10 w-10 animate-pulse rounded-full bg-night-3" aria-label="Loading Reels" />}
        <div ref={sentinel} className="h-px" />
      </div>
    );
  }

  return (
    <div className="theme-dark no-scrollbar snap-y snap-mandatory overflow-y-auto bg-black" style={{ height: ITEM_HEIGHT }}>
      <VideoPool>
        {posts.map((post, i) => (
          <div key={`${post.id}-${i}`}>
            {/* Load the next page two Reels before the end, inside this scroller. */}
            {i === Math.max(0, posts.length - 2) ? <div ref={sentinel} className="h-px" /> : null}
            <ReelItem post={post} index={i} />
          </div>
        ))}
      </VideoPool>
    </div>
  );
}
