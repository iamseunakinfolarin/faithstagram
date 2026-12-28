import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAccount } from "@/lib/account-session";
import { createClient } from "@/lib/supabase/server";
import { AccountGate } from "@/components/viewer/account-gate";
import { noteClass } from "@/components/viewer/form-ui";
import { ClaimForm } from "../../ministries/request-forms";

export const metadata: Metadata = { title: "Claim a ministry" };
export const dynamic = "force-dynamic";

export default async function ClaimPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const supabase = await createClient();
  const { data: channel } = await supabase
    .from("channels")
    .select("id, handle, name, ministry_status")
    .eq("handle", handle.toLowerCase())
    .eq("status", "active")
    .maybeSingle();
  if (!channel) notFound();
  const account = await getAccount();

  return (
    <>
      <header className="sticky top-[env(safe-area-inset-top)] z-30 border-b border-line/60 bg-night/95 px-4 py-3 backdrop-blur">
        <h1 className="truncate text-lg font-semibold text-ink">Claim {channel.name}</h1>
      </header>
      <div className="space-y-5 px-4 py-5">
        <p className="text-sm text-ink-2">
          Faithstagram set up{" "}
          <Link href={`/c/${channel.handle}`} className="font-semibold text-ink underline">
            @{channel.handle}
          </Link>{" "}
          from {channel.name}&apos;s public content. If you lead or serve there, you can claim the page and run it yourself,
          or ask us to remove it. Our team checks every request.
        </p>
        {channel.ministry_status !== "unclaimed" ? (
          <p className={noteClass}>This ministry has already been claimed. If you think that&apos;s a mistake, contact us.</p>
        ) : account.state === "ready" ? (
          <ClaimForm channelId={channel.id} ministryName={channel.name} />
        ) : (
          <AccountGate account={account} next={`/claim/${channel.handle}`} action="claim this ministry" />
        )}
      </div>
    </>
  );
}
