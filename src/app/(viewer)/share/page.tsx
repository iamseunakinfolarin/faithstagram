import type { Metadata } from "next";
import Link from "next/link";
import { getAccount } from "@/lib/account-session";
import { CATEGORY_BY_SLUG } from "@/lib/community/categories";
import { getCommunityPost } from "@/lib/community/data";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { AccountGate } from "@/components/viewer/account-gate";
import { Composer, type EditingPost } from "./composer";

export const metadata: Metadata = { title: "Share" };
export const dynamic = "force-dynamic";

export default async function SharePage({ searchParams }: { searchParams: Promise<{ category?: string; edit?: string }> }) {
  const { category, edit } = await searchParams;
  const account = await getAccount();
  let isMinor = false;
  if (account.state === "ready") {
    // Under-18s only: the database keeps their prayer posts to followers either way.
    const supabase = await createClient();
    const { data } = await supabase.rpc("am_i_under_18");
    isMinor = data === true;
  }
  const initial = category ? (CATEGORY_BY_SLUG.get(category)?.id ?? null) : null;

  // Editing one of your own posts (not one the team removed).
  let editing: EditingPost | null = null;
  let editProblem: string | null = null;
  if (edit && account.state === "ready") {
    const post = z.uuid().safeParse(edit).success ? await getCommunityPost(edit) : null;
    if (!post || !post.mine) editProblem = "That post can't be found.";
    else if (post.status === "removed") editProblem = "This post was removed and can't be edited. You're welcome to share a new one.";
    else
      editing = {
        id: post.id,
        category: post.category,
        body: post.body,
        audience: post.audience,
        photoUrl: post.photo?.url ?? null,
        photoAlt: post.photo?.alt ?? "",
      };
  }

  return (
    <>
      <header className="sticky top-[env(safe-area-inset-top)] z-30 flex items-center gap-3 border-b border-line/60 bg-night/95 px-4 py-3 backdrop-blur">
        <h1 className="min-w-0 flex-1 text-lg font-semibold text-ink">{editing ? "Edit post" : "Share"}</h1>
        <Link href="/community" className="shrink-0 text-sm font-semibold text-accent-ink">
          Community
        </Link>
      </header>
      <div className="px-4 py-5">
        {account.state === "ready" ? (
          editProblem ? (
            <p className="rounded-xl border border-line bg-night-2 px-3 py-2 text-sm text-ink-2">{editProblem}</p>
          ) : (
            <Composer key={editing?.id ?? "new"} isMinor={isMinor} initialCategory={initial} editing={editing} />
          )
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-ink-2">
              Share what you learned in church, a sermon note, an act of kindness, a testimony or a prayer request.
            </p>
            <AccountGate account={account} next={category ? `/share?category=${category}` : "/share"} action="share posts" />
          </div>
        )}
      </div>
    </>
  );
}
