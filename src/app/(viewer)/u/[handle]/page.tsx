import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPersonProfile } from "@/lib/community/data";
import { PostList } from "@/components/viewer/community-list";
import { PersonActions } from "./person-actions";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const { handle } = await params;
  return { title: `@${handle}`, robots: { index: false } };
}

/** A person's profile: their posts (the author also sees ones still being checked or held). */
export default async function PersonPage({ params }: { params: Promise<{ handle: string }> }) {
  const person = await getPersonProfile((await params).handle);
  if (!person) notFound();

  return (
    <>
      <header className="sticky top-[env(safe-area-inset-top)] z-30 flex items-center gap-3 border-b border-line/60 bg-night/95 px-4 py-3 backdrop-blur">
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold text-ink">@{person.handle}</h1>
        <Link href="/community" className="shrink-0 text-sm font-semibold text-accent-ink">
          Community
        </Link>
      </header>
      <section className="space-y-3 border-b border-line/70 px-4 py-5">
        <div className="flex items-center gap-4">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-night-3 text-2xl font-semibold text-accent-ink">
            {person.displayName.trim().charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h2 className="truncate font-display text-2xl text-ink">{person.displayName}</h2>
            <p className="text-sm text-ink-3">@{person.handle}</p>
          </div>
        </div>
        {person.bio ? <p className="whitespace-pre-line text-sm text-ink">{person.bio}</p> : null}
        {person.isMe ? (
          <div className="flex gap-2">
            <Link href="/account" className="rounded-xl border border-line px-4 py-2 text-sm font-semibold text-ink">
              Edit profile
            </Link>
            <Link href="/share" className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-on-accent">
              Share
            </Link>
          </div>
        ) : (
          <PersonActions userId={person.userId} name={person.displayName} following={person.following} blocked={person.blocked} />
        )}
      </section>
      {person.blocked ? (
        <p className="px-4 py-10 text-center text-sm text-ink-2">You blocked {person.displayName}. Unblock to see their posts.</p>
      ) : (
        <PostList
          posts={person.posts}
          nextHref={null}
          empty={person.isMe ? "You haven't shared anything yet." : `${person.displayName} hasn't shared anything yet.`}
        />
      )}
    </>
  );
}
