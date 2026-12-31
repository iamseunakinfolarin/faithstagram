"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { safeNext } from "@/lib/accounts";
import { createClient } from "@/lib/supabase/client";
import { errorClass, fieldClass, labelClass, primaryButton } from "@/components/viewer/form-ui";

/** Reached from a password-reset email, after /auth/confirm signs the person in. */
export default function NewPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 8) {
      setError("Use a password of at least 8 characters.");
      return;
    }
    setPending(true);
    setError(null);
    const { error } = await createClient().auth.updateUser({ password });
    setPending(false);
    if (error) {
      setError(error.message);
      return;
    }
    // Back to where the reset started, e.g. the Studio sign-in.
    router.replace(safeNext(new URLSearchParams(window.location.search).get("next")));
    router.refresh();
  }

  return (
    <div className="space-y-5 px-4 py-6">
      <h1 className="font-display text-2xl text-ink">Choose a new password</h1>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="new_password" className={labelClass}>
            New password
          </label>
          <input
            id="new_password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={fieldClass}
          />
        </div>
        {error ? (
          <p role="alert" className={errorClass}>
            {error}
          </p>
        ) : null}
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "Saving…" : "Save password"}
        </button>
      </form>
      <Link href="/account" className="text-sm text-ink-2 underline">
        Back to your account
      </Link>
    </div>
  );
}
