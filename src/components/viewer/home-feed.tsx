"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FeedItem, FeedKind, ViewerPost } from "@/lib/viewer/data";
import { readSeen } from "./seen";
import { VideoPool } from "./video-pool";
import { PostCard } from "./post-card";

function isPost(item: FeedItem): item is ViewerPost {
  return !("type" in item);
}

/**
 * Loads feed pages from /api/feed as the guest nears the end. With no starting
 * cursor (`undefined`), the first page is fetched on the device, so it can
 * take into account which posts this device has already seen. The seen list
 * is read once per visit, so later pages continue the same order.
 */
export function useInfiniteFeed(kind: FeedKind, initialItems: FeedItem[], initialCursor?: string | null) {
  const [items, setItems] = useState(initialItems);
  // undefined: not started; null: no more pages.
  const [cursor, setCursor] = useState<string | null | undefined>(initialCursor);
  const [loading, setLoading] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const seen = useRef<string[] | null>(null);

  const loadMore = useCallback(async () => {
    if (cursor === null || loading) return;
    setLoading(true);
    try {
      seen.current ??= readSeen();
      const res = await fetch("/api/feed", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, cursor: cursor ?? null, seen: seen.current }),
        cache: "no-store",
      });
      if (!res.ok) {
        if (cursor === undefined) setCursor(null);
        return;
      }
      const page = (await res.json()) as { items: FeedItem[]; nextCursor: string | null };
      setItems((prev) => {
        // A Reel opened from Home is already first; do not show it twice in a row.
        const shown = new Set(prev.slice(-1).flatMap((p) => ("id" in p ? [p.id] : [])));
        return [...prev, ...page.items.filter((p) => !("id" in p) || !shown.has(p.id))];
      });
      setCursor(page.items.length ? page.nextCursor : null);
    } finally {
      setLoading(false);
    }
  }, [cursor, loading, kind]);

  useEffect(() => {
    const node = sentinel.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && void loadMore(), {
      rootMargin: "150% 0px",
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [loadMore]);

  return { items, sentinel, loading, started: cursor !== undefined, done: cursor === null };
}

/**
 * Gentle snapping for the Home feed: a fast flick scrolls freely, and when
 * the guest slows down near a post it settles with the post's top just under
 * the header ("proximity" snapping, built into the browser). Applied to the
 * page while Home is open and removed when the guest leaves. Touch screens only.
 */
export function HomeSnap() {
  useEffect(() => {
    // Touch screens only. With a mouse wheel, browsers snap after every
    // wheel step and pull the page back, so desktop keeps free scrolling.
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const root = document.documentElement;
    const header = document.querySelector<HTMLElement>("[data-home-header]");
    const update = () => {
      const height = header?.offsetHeight ?? 0;
      root.style.scrollPaddingTop = `calc(env(safe-area-inset-top) + ${height}px)`;
    };
    update();
    root.style.scrollSnapType = "y proximity";
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("resize", update);
      root.style.scrollSnapType = "";
      root.style.scrollPaddingTop = "";
    };
  }, []);
  return null;
}

/** Same shape as a post (header, full-width 4:5 media, actions) so nothing jumps when posts arrive. */
function FeedPlaceholder() {
  return (
    <div aria-busy="true" aria-label="Loading posts">
      {[0, 1].map((i) => (
        <div key={i} className="border-b border-line/60 pb-4">
          <div className="flex items-center gap-3 px-3 py-2.5">
            <span className="h-9 w-9 rounded-full bg-night-3" />
            <span className="space-y-1.5">
              <span className="block h-3 w-32 rounded bg-night-3" />
              <span className="block h-2.5 w-12 rounded bg-night-3" />
            </span>
          </div>
          <div className="aspect-[4/5] w-full animate-pulse bg-night-2" />
          <div className="h-[72px]" />
        </div>
      ))}
    </div>
  );
}

export function HomeFeed() {
  const { items, sentinel, loading, done } = useInfiniteFeed("home", []);

  if (!items.length) {
    return (
      <>
        {done ? <p className="px-6 py-16 text-center text-ink-3">Posts will appear here soon.</p> : <FeedPlaceholder />}
        <div ref={sentinel} className="h-px" />
      </>
    );
  }

  return (
    <VideoPool>
      {items.map((item, i) =>
        isPost(item) ? (
          <PostCard key={`${item.id}-${i}`} post={item} priority={i === 0} feed />
        ) : (
          <div key={`caught-up-${i}`} className="flex flex-col items-center gap-1 px-6 py-8 text-center">
            <span className="text-2xl text-accent-ink" aria-hidden="true">✓</span>
            <p className="font-display text-lg text-ink">You&apos;re all caught up</p>
            <p className="text-sm text-ink-3">You&apos;ve seen this week&apos;s posts from channels you follow.</p>
          </div>
        ),
      )}
      <div ref={sentinel} className="h-10" />
      {loading ? <p className="pb-6 text-center text-xs text-ink-3">Loading…</p> : null}
    </VideoPool>
  );
}
