import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CATEGORY_BY_ID } from "@/lib/community/categories";
import { getCommunityPost } from "@/lib/community/data";
import { CommunityCard } from "@/components/viewer/community-card";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return { title: "Post" };
  const post = await getCommunityPost(id);
  if (!post || post.status !== "clear") return { title: "Post", robots: { index: false } };
  const label = CATEGORY_BY_ID.get(post.category)?.label ?? "Post";
  return {
    title: `${post.author.displayName}: ${label}`,
    description: post.body.slice(0, 160),
    robots: { index: false },
  };
}

export default async function CommunityPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const post = await getCommunityPost(id);
  if (!post) notFound();

  return (
    <>
      <header className="sticky top-[env(safe-area-inset-top)] z-30 flex items-center gap-3 border-b border-line/60 bg-night/95 px-4 py-3 backdrop-blur">
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold text-ink">Post</h1>
        <Link href="/community" className="shrink-0 text-sm font-semibold text-accent-ink">
          Community
        </Link>
      </header>
      <CommunityCard post={post} link={false} />
    </>
  );
}
