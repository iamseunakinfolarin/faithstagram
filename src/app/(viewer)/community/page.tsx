import type { Metadata } from "next";
import Link from "next/link";
import { listCommunityPosts } from "@/lib/community/data";
import { CategoryChips, PostList } from "@/components/viewer/community-list";
import { CommunityCard } from "@/components/viewer/community-card";

export const metadata: Metadata = { title: "Community" };
export const dynamic = "force-dynamic";

export default async function CommunityPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const { before } = await searchParams;
  const [{ posts, nextBefore }, featured] = await Promise.all([
    listCommunityPosts({ before: before ?? null }),
    before ? Promise.resolve({ posts: [] }) : listCommunityPosts({ featured: true, limit: 3 }),
  ]);

  return (
    <>
      <header className="sticky top-[env(safe-area-inset-top)] z-30 flex items-center gap-3 border-b border-line/60 bg-night/95 px-4 py-3 backdrop-blur">
        <h1 className="min-w-0 flex-1 font-display text-2xl tracking-tight text-ink">Community</h1>
        <Link href="/share" className="shrink-0 rounded-full bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent">
          Share
        </Link>
      </header>
      <CategoryChips active={null} />
      {featured.posts.length > 0 ? (
        <section aria-label="Featured" className="border-b border-line/70">
          <h2 className="px-4 pt-2 text-xs font-semibold uppercase tracking-wide text-ink-3">Featured</h2>
          {featured.posts.map((p) => (
            <CommunityCard key={p.id} post={p} />
          ))}
        </section>
      ) : null}
      <PostList
        posts={posts}
        nextHref={nextBefore ? `/community?before=${encodeURIComponent(nextBefore)}` : null}
        empty={
          <>
            No posts yet. Be the first to{" "}
            <Link href="/share" className="font-semibold text-accent-ink underline">
              share something that builds others up
            </Link>
            .
          </>
        }
      />
    </>
  );
}
