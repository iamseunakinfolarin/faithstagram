"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Phase = "checking" | "ready" | "invalid" | "saving";

const input =
  "block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-stone-900 shadow-sm focus:border-stone-900 focus:outline-none focus:ring-1 focus:ring-stone-900";

/**
 * Accepts the session from an invitation link in any of the forms Supabase
 * sends (tokens in the URL fragment, a token_hash, or a PKCE code), then lets
 * the invitee choose a password.
 */
export function SetPasswordForm() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("checking");
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  useEffect(() => {
    const supabase = createClient();
    async function establish() {
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const query = new URLSearchParams(window.location.search);
      let failure: string | null = hash.get("error_description") ?? query.get("error_description");

      if (!failure && hash.get("access_token") && hash.get("refresh_token")) {
        const { error } = await supabase.auth.setSession({
          access_token: hash.get("access_token")!,
          refresh_token: hash.get("refresh_token")!,
        });
        failure = error?.message ?? null;
      } else if (!failure && query.get("token_hash")) {
        const { error } = await supabase.auth.verifyOtp({
          token_hash: query.get("token_hash")!,
          type: (query.get("type") as "invite" | "recovery" | "email") ?? "invite",
        });
        failure = error?.message ?? null;
      } else if (!failure && query.get("code")) {
        const { error } = await supabase.auth.exchangeCodeForSession(query.get("code")!);
        failure = error?.message ?? null;
      }
      window.history.replaceState(null, "", window.location.pathname);

      const { data } = await supabase.auth.getUser();
      if (failure || !data.user || data.user.is_anonymous) {
        setError(failure ?? "This link has expired or was already used. Ask an admin to invite you again.");
        setPhase("invalid");
      } else {
        setPhase("ready");
      }
    }
    void establish();
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 10) return setError("Use at least 10 characters.");
    if (password !== confirm) return setError("The two passwords do not match.");
    setError(null);
    setPhase("saving");
    const { error } = await createClient().auth.updateUser({ password });
    if (error) {
      setError(error.message);
      setPhase("ready");
      return;
    }
    router.replace("/studio");
    router.refresh();
  }

  if (phase === "checking") return <p className="text-sm text-stone-500">Checking your invitation…</p>;
  if (phase === "invalid") {
    return (
      <div className="space-y-3">
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
        <a href="/studio/login" className="text-sm text-stone-700 underline">
          Go to sign-in
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1">
        <label htmlFor="password" className="block text-sm font-medium text-stone-700">
          New password
        </label>
        <input
          id="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={input}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="confirm" className="block text-sm font-medium text-stone-700">
          Confirm password
        </label>
        <input
          id="confirm"
          type="password"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className={input}
        />
      </div>
      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={phase === "saving"}
        className="w-full rounded-lg bg-stone-900 px-4 py-2 font-medium text-white hover:bg-stone-700 disabled:opacity-60"
      >
        {phase === "saving" ? "Saving…" : "Set password and continue"}
      </button>
    </form>
  );
}
