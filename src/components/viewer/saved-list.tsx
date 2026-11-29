"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ViewerPost } from "@/lib/viewer/data";
import { PostCard } from "./post-card";

export function SavedList({ initialItems, initialOffset }: { initialItems: ViewerPost[]; initialOffset: number | null }) {
  const [items, setItems] = useState(initialItems);
  const [offset, setOffset] = useState(initialOffset);
  const [loading, setLoading] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(async () => {
    if (offset === null || loading) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/feed?kind=saved&offset=${offset}`, { cache: "no-store" });
      if (!res.ok) return;
      const page = (await res.json()) as { items: ViewerPost[]; nextOffset: number | null };
      setItems((prev) => [...prev, ...page.items]);
      setOffset(page.nextOffset);
    } finally {
      setLoading(false);
    }
  }, [offset, loading]);

  useEffect(() => {
    const node = sentinel.current;
    if (!node) return;
    const observer = new IntersectionObserver(([e]) => e.isIntersecting && void loadMore(), { rootMargin: "150% 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [loadMore]);

  if (!items.length) {
    return (
      <p className="px-8 py-16 text-center text-ink-3">
        Tap the save button on any post and it will be kept here, newest first.
      </p>
    );
  }
  return (
    <div>
      {items.map((post, i) => (
        <PostCard key={post.id} post={post} priority={i === 0} />
      ))}
      <div ref={sentinel} className="h-10" />
    </div>
  );
}
