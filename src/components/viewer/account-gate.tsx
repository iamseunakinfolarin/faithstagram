import Link from "next/link";
import type { Account } from "@/lib/account-session";
import { primaryButton } from "./form-ui";

/** Shown instead of a form when the person needs an account (or a profile) first. */
export function AccountGate({ account, next, action }: { account: Account; next: string; action: string }) {
  const needsProfile = account.state === "needs_profile";
  return (
    <div className="space-y-3 rounded-2xl border border-line p-4">
      <p className="text-sm text-ink-2">
        {needsProfile ? `Finish setting up your profile to ${action}.` : `Create a free account or sign in to ${action}.`}
      </p>
      <Link href={`/account?next=${encodeURIComponent(next)}`} className={primaryButton}>
        {needsProfile ? "Set up your profile" : "Create account or sign in"}
      </Link>
    </div>
  );
}
