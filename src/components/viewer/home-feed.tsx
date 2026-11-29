"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FeedItem, FeedKind, ViewerPost } from "@/lib/viewer/data";
import { PostCard } from "./post-card";

function isPost(item: FeedItem): item is ViewerPost {
  return !("type" in item);
}

/** Loads more pages from /api/feed as the guest nears the end. */
export function useInfiniteFeed(kind: FeedKind | "saved", initialItems: FeedItem[], initialCursor: string | null) {
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState(initialCursor);
  const [loading, setLoading] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(async () => {
    if (!cursor || loading) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/feed?kind=${kind}&cursor=${encodeURIComponent(cursor)}`, { cache: "no-store" });
      if (!res.ok) return;
      const page = (await res.json()) as { items: FeedItem[]; nextCursor: string | null };
      setItems((prev) => [...prev, ...page.items]);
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

  return { items, sentinel, loading, done: !cursor };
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

export function HomeFeed({ initialItems, initialCursor }: { initialItems: FeedItem[]; initialCursor: string | null }) {
  const { items, sentinel, loading } = useInfiniteFeed("home", initialItems, initialCursor);

  if (!items.length) {
    return <p className="px-6 py-16 text-center text-ink-3">Posts will appear here soon.</p>;
  }

  return (
    <div>
      {items.map((item, i) =>
        isPost(item) ? (
          <PostCard key={`${item.id}-${i}`} post={item} priority={i === 0} feed />
        ) : (
          <div key={`caught-up-${i}`} className="flex flex-col items-center gap-1 px-6 py-8 text-center">
            <span className="text-2xl text-accent" aria-hidden="true">✓</span>
            <p className="font-display text-lg text-ink">You&apos;re all caught up</p>
            <p className="text-sm text-ink-3">You&apos;ve seen this week&apos;s posts from channels you follow.</p>
          </div>
        ),
      )}
      <div ref={sentinel} className="h-10" />
      {loading ? <p className="pb-6 text-center text-xs text-ink-3">Loading…</p> : null}
    </div>
  );
}
