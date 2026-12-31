import type { Metadata } from "next";
import Link from "next/link";
import { getAccount } from "@/lib/account-session";
import { CATEGORY_BY_SLUG } from "@/lib/community/categories";
import { createClient } from "@/lib/supabase/server";
import { AccountGate } from "@/components/viewer/account-gate";
import { Composer } from "./composer";

export const metadata: Metadata = { title: "Share" };
export const dynamic = "force-dynamic";

export default async function SharePage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  const account = await getAccount();
  let isMinor = false;
  if (account.state === "ready") {
    // Under-18s only: the database keeps their prayer posts to followers either way.
    const supabase = await createClient();
    const { data } = await supabase.rpc("am_i_under_18");
    isMinor = data === true;
  }
  const initial = category ? (CATEGORY_BY_SLUG.get(category)?.id ?? null) : null;

  return (
    <>
      <header className="sticky top-[env(safe-area-inset-top)] z-30 flex items-center gap-3 border-b border-line/60 bg-night/95 px-4 py-3 backdrop-blur">
        <h1 className="min-w-0 flex-1 text-lg font-semibold text-ink">Share</h1>
        <Link href="/community" className="shrink-0 text-sm font-semibold text-accent-ink">
          Community
        </Link>
      </header>
      <div className="px-4 py-5">
        {account.state === "ready" ? (
          <Composer isMinor={isMinor} initialCategory={initial} />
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
