import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CATEGORY_BY_SLUG } from "@/lib/community/categories";
import { listCommunityPosts } from "@/lib/community/data";
import { CategoryChips, PostList } from "@/components/viewer/community-list";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const info = CATEGORY_BY_SLUG.get((await params).slug);
  return { title: info ? (info.channel ?? info.label) : "Community" };
}

/** A community channel (e.g. Deliberately Kind, Prayer) or category, under its verse. */
export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ before?: string }>;
}) {
  const info = CATEGORY_BY_SLUG.get((await params).slug);
  if (!info) notFound();
  const { before } = await searchParams;
  const { posts, nextBefore } = await listCommunityPosts({ category: info.id, before: before ?? null });

  return (
    <>
      <header className="sticky top-[env(safe-area-inset-top)] z-30 flex items-center gap-3 border-b border-line/60 bg-night/95 px-4 py-3 backdrop-blur">
        <h1 className="min-w-0 flex-1 truncate font-display text-2xl tracking-tight text-ink">{info.channel ?? info.label}</h1>
        <Link
          href={`/share?category=${info.slug}`}
          className="shrink-0 rounded-full bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent"
        >
          Share
        </Link>
      </header>
      <CategoryChips active={info} />
      <section className="mx-4 mb-2 rounded-2xl bg-night-2 p-4">
        <p className="font-display text-lg leading-snug text-ink">“{info.verse}”</p>
        <p className="mt-1 text-xs text-ink-3">{info.reference}</p>
        <p className="mt-3 text-sm text-ink-2">{info.prompt}</p>
      </section>
      <PostList
        posts={posts}
        nextHref={nextBefore ? `/community/${info.slug}?before=${encodeURIComponent(nextBefore)}` : null}
        empty={
          <>
            Nothing here yet.{" "}
            <Link href={`/share?category=${info.slug}`} className="font-semibold text-accent-ink underline">
              Share the first post
            </Link>
            .
          </>
        }
      />
    </>
  );
}
