import type { Metadata } from "next";
import { getAccount } from "@/lib/account-session";
import { AccountGate } from "@/components/viewer/account-gate";
import { NewMinistryForm } from "../request-forms";

export const metadata: Metadata = { title: "Bring your ministry" };
export const dynamic = "force-dynamic";

export default async function NewMinistryPage() {
  const account = await getAccount();
  return (
    <>
      <header className="sticky top-[env(safe-area-inset-top)] z-30 border-b border-line/60 bg-night/95 px-4 py-3 backdrop-blur">
        <h1 className="text-lg font-semibold text-ink">Bring your ministry</h1>
      </header>
      <div className="space-y-5 px-4 py-5">
        <p className="text-sm text-ink-2">
          Share your church or ministry&apos;s teaching, Stories and Scripture with people looking for edifying content. It&apos;s
          free. Our team reviews every application.
        </p>
        {account.state === "ready" ? (
          <NewMinistryForm />
        ) : (
          <AccountGate account={account} next="/ministries/new" action="apply for your ministry" />
        )}
      </div>
    </>
  );
}
