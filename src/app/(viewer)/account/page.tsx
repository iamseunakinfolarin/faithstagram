import type { Metadata } from "next";
import Link from "next/link";
import { safeNext } from "@/lib/accounts";
import { getAccount } from "@/lib/account-session";
import { createClient } from "@/lib/supabase/server";
import { noteClass, secondaryButton } from "@/components/viewer/form-ui";
import { LegalLinks } from "@/components/viewer/legal";
import { DeleteAccountButton, WithdrawRequestButton } from "./account-buttons";
import { AuthForm } from "./auth-form";
import { signOutOfAccount } from "./actions";
import { EditProfileForm, ProfileSetupForm } from "./profile-forms";

export const metadata: Metadata = { title: "Your account" };
export const dynamic = "force-dynamic";

const KIND_LABEL = { claim: "Claim", new_ministry: "New ministry", removal: "Removal" } as const;
const STATUS_STYLE = {
  pending: "bg-amber-50 text-amber-800",
  approved: "bg-emerald-50 text-emerald-800",
  rejected: "bg-stone-100 text-stone-600",
} as const;

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; link?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const account = await getAccount();

  return (
    <>
      <header className="sticky top-[env(safe-area-inset-top)] z-30 flex items-center gap-3 border-b border-line/60 bg-night/95 px-4 py-3 backdrop-blur">
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold text-ink">
          {account.state === "ready" ? `@${account.profile.handle}` : "Your account"}
        </h1>
        <Link href="/" className="shrink-0 text-sm font-semibold text-accent-ink">
          Back to the feed
        </Link>
      </header>
      <div className="space-y-6 px-4 py-5">
        {params.link === "expired" ? (
          <p role="alert" className={noteClass}>
            That link has expired or was already used. Sign in, or ask for a new link.
          </p>
        ) : null}

        {account.state === "signed_out" || account.state === "guest" ? (
          <AuthForm
            next={next}
            guest={account.state === "guest"}
            initialMode={params.mode === "forgot" ? "forgot" : params.mode === "signin" ? "signin" : "signup"}
          />
        ) : account.state === "needs_profile" ? (
          <section className="space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-2xl text-ink">Set up your profile</h2>
              <p className="text-sm text-ink-2">Signed in as {account.email}.</p>
            </div>
            <ProfileSetupForm next={next} />
            <form action={signOutOfAccount}>
              <button type="submit" className="text-sm text-ink-2 underline">
                Sign out
              </button>
            </form>
          </section>
        ) : (
          <ReadyAccount account={account} />
        )}
      </div>
    </>
  );
}

async function ReadyAccount({ account }: { account: Extract<Awaited<ReturnType<typeof getAccount>>, { state: "ready" }> }) {
  const supabase = await createClient();
  const { data: requests } = await supabase
    .from("ministry_requests")
    .select("id, kind, status, ministry_name, verification_code, review_note, created_at, channels!ministry_requests_channel_id_fkey ( handle )")
    .eq("requester_id", account.userId)
    .order("created_at", { ascending: false })
    .limit(20);

  return (
    <>
      <section className="space-y-1">
        <h2 className="font-display text-2xl text-ink">{account.profile.display_name}</h2>
        <p className="text-sm text-ink-2">{account.email}</p>
        <Link href={`/u/${account.profile.handle}`} className="inline-block pt-1 text-sm font-semibold text-accent-ink underline">
          View your profile and posts
        </Link>
        {account.profile.bio ? <p className="whitespace-pre-line pt-1 text-sm text-ink">{account.profile.bio}</p> : null}
      </section>

      <section className="space-y-3 rounded-2xl border border-line p-4">
        <h3 className="font-semibold text-ink">Ministries</h3>
        <p className="text-sm text-ink-2">
          Lead or serve at a church or ministry? Claim its page from the page itself, or bring a new one to Faithstagram.
        </p>
        <Link href="/ministries/new" className={secondaryButton}>
          Bring a ministry to Faithstagram
        </Link>
        {account.isStaff ? (
          <Link href="/studio" className={secondaryButton}>
            Open Studio
          </Link>
        ) : null}
        {requests && requests.length > 0 ? (
          <ul className="divide-y divide-line/70">
            {requests.map((r) => (
              <li key={r.id} className="space-y-1 py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">
                    {KIND_LABEL[r.kind]}: {r.ministry_name}
                  </p>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_STYLE[r.status]}`}>
                    {r.status}
                  </span>
                </div>
                {r.status === "pending" && r.kind === "claim" ? (
                  <p className="text-xs text-ink-2">
                    To speed up the review, post the code <strong className="font-mono">{r.verification_code}</strong> on the
                    ministry&apos;s website or official social account.
                  </p>
                ) : null}
                {r.status === "approved" && r.kind !== "removal" ? (
                  <p className="text-xs text-ink-2">
                    Approved. You can now manage it in <Link href="/studio" className="underline">Studio</Link>.
                  </p>
                ) : null}
                {r.review_note ? <p className="text-xs text-ink-3">Note from Faithstagram: {r.review_note}</p> : null}
                {r.status === "pending" ? <WithdrawRequestButton id={r.id} /> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold text-ink">Edit profile</h3>
        <EditProfileForm displayName={account.profile.display_name} bio={account.profile.bio} />
      </section>

      <section className="flex flex-col items-start gap-4 border-t border-line/70 pt-5">
        <form action={signOutOfAccount}>
          <button type="submit" className="text-sm font-semibold text-ink underline">
            Sign out
          </button>
        </form>
        <DeleteAccountButton />
      </section>
      <LegalLinks />
    </>
  );
}
