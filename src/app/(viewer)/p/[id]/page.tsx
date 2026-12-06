import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { APP_NAME } from "@/lib/brand";
import { publicEnv } from "@/lib/env";
import { getPost } from "@/lib/viewer/data";
import { InstallButton } from "@/components/viewer/install-prompt";
import { PostCard } from "@/components/viewer/post-card";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

function firstLine(text: string | null): string | undefined {
  const line = (text ?? "").split("\n").find((l) => l.trim());
  return line ? (line.length > 200 ? `${line.slice(0, 199)}…` : line) : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return { title: "Post not found" };
  const post = await getPost(id);
  if (!post) return { title: "Post not found" };
  const url = `${publicEnv.siteUrl.replace(/\/$/, "")}/p/${post.id}`;
  const image = { url: `/api/og/${post.id}`, width: 1200, height: 630, type: "image/jpeg", alt: `${post.channel.name} on ${APP_NAME}` };
  const description = firstLine(post.caption) ?? `A post from ${post.channel.name} on ${APP_NAME}.`;
  return {
    title: post.channel.name,
    description,
    alternates: { canonical: url },
    openGraph: { type: "article", siteName: APP_NAME, title: post.channel.name, description, url, images: [image] },
    twitter: { card: "summary_large_image", title: post.channel.name, description, images: [image.url] },
  };
}

export default async function PostPage({ params }: Props) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const post = await getPost(id);
  if (!post) notFound();

  return (
    <>
      <header className="sticky top-[env(safe-area-inset-top)] z-30 flex items-center gap-3 border-b border-line/60 bg-night/95 px-4 py-3 backdrop-blur">
        <Link href="/" className="font-display text-xl text-ink">
          {APP_NAME}
        </Link>
      </header>
      <PostCard post={post} priority />
      <section className="flex flex-col items-center gap-3 px-6 py-8 text-center">
        <Link href="/" className="w-full rounded-xl bg-accent px-5 py-3 font-semibold text-on-accent">
          Open {APP_NAME}
        </Link>
        <InstallButton className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line px-5 py-3 text-sm font-semibold text-ink" />
        <p className="text-xs text-ink-3">
          On iPhone: tap Share in Safari, then “Add to Home Screen”.
        </p>
      </section>
    </>
  );
}
