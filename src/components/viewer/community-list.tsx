import Link from "next/link";
import { CATEGORIES, type CategoryInfo } from "@/lib/community/categories";
import type { CommunityPost } from "@/lib/community/data";
import { CommunityCard } from "./community-card";

/** Category chips across the top of Community pages. */
export function CategoryChips({ active }: { active: CategoryInfo | null }) {
  return (
    <nav aria-label="Categories" className="flex gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none]">
      <Link
        href="/community"
        aria-current={!active ? "page" : undefined}
        className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${!active ? "border-ink bg-ink text-night" : "border-line text-ink"}`}
      >
        All
      </Link>
      {CATEGORIES.map((c) => (
        <Link
          key={c.id}
          href={`/community/${c.slug}`}
          aria-current={active?.id === c.id ? "page" : undefined}
          className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${
            active?.id === c.id ? "border-ink bg-ink text-night" : "border-line text-ink"
          }`}
        >
          {c.channel ?? c.label}
        </Link>
      ))}
    </nav>
  );
}

export function PostList({
  posts,
  nextHref,
  empty,
}: {
  posts: CommunityPost[];
  nextHref: string | null;
  empty: React.ReactNode;
}) {
  if (posts.length === 0) return <div className="px-4 py-10 text-center text-sm text-ink-2">{empty}</div>;
  return (
    <>
      {posts.map((p) => (
        <CommunityCard key={p.id} post={p} />
      ))}
      {nextHref ? (
        <div className="px-4 py-6 text-center">
          <Link href={nextHref} className="text-sm font-semibold text-accent-ink underline">
            Older posts
          </Link>
        </div>
      ) : null}
    </>
  );
}
