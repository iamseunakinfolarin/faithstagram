"use client";

import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { errorClass, fieldClass, labelClass, noteClass, primaryButton } from "@/components/viewer/form-ui";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

type Mode = "signup" | "signin" | "forgot";

const TITLES: Record<Mode, string> = {
  signup: "Create your account",
  signin: "Sign in",
  forgot: "Reset your password",
};

/**
 * Email and password sign-up and sign-in, with the same Cloudflare Turnstile
 * check Supabase requires for guests and the Studio. A new account confirms
 * its email first when Supabase is set to require it.
 */
export function AuthForm({ next, guest, initialMode = "signup" }: { next: string; guest: boolean; initialMode?: Mode }) {
  const router = useRouter();
  const turnstile = useRef<TurnstileInstance | undefined>(undefined);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  /** Waits for Cloudflare's check (usually already done in the background). */
  async function getCaptchaToken(): Promise<string | undefined> {
    if (!SITE_KEY) return undefined; // CAPTCHA not configured: Supabase must have it off too
    const widget = turnstile.current;
    if (!widget) throw new Error("The security check is still loading. Try again in a moment.");
    if (widget.isExpired()) widget.reset();
    const ready = widget.getResponse();
    if (ready) return ready;
    try {
      return await widget.getResponsePromise(30_000);
    } catch {
      throw new Error("The security check did not finish. Check your connection and try again.");
    }
  }

  function switchTo(m: Mode) {
    setMode(m);
    setError(null);
    setSent(null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (mode !== "forgot" && password.length < 8) {
      setError("Use a password of at least 8 characters.");
      return;
    }
    setPending(true);
    const supabase = createClient();
    const confirmUrl = (to: string) => `${window.location.origin}/auth/confirm?next=${encodeURIComponent(to)}`;
    try {
      const captchaToken = await getCaptchaToken();
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { captchaToken, emailRedirectTo: confirmUrl(`/account?next=${encodeURIComponent(next)}`) },
        });
        if (error) throw error;
        // Supabase answers a sign-up for an existing email with a user that
        // has no identities (and sends nothing), so it cannot be used to
        // discover accounts. Point the person to sign in instead.
        if (data.user && (data.user.identities?.length ?? 0) === 0) {
          setMode("signin");
          setError("That email already has an account. Sign in with your password below.");
        } else if (data.session) {
          router.refresh();
        } else {
          setSent(`We sent a link to ${email}. Open it on this device to confirm your email and finish setting up.`);
        }
      } else if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } });
        if (error) throw error;
        router.refresh();
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          captchaToken,
          redirectTo: confirmUrl(`/account/new-password?next=${encodeURIComponent(next)}`),
        });
        if (error) throw error;
        setSent(`If ${email} has an account, we sent it a link to choose a new password.`);
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      setError(
        /invalid login/i.test(message)
          ? "That email and password don't match an account."
          : /already registered|already exists/i.test(message)
            ? "That email already has an account. Sign in instead."
            : /captcha/i.test(message)
              ? "The security check failed. Wait a moment and try again."
              : message || "Something went wrong. Please try again.",
      );
    } finally {
      setPending(false);
      // Each token works once: prepare a fresh one for the next attempt.
      turnstile.current?.reset();
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="font-display text-2xl text-ink">{TITLES[mode]}</h2>
        {mode === "signup" ? (
          <p className="text-sm text-ink-2">
            Share what builds others up, and claim or bring your ministry. You need to be 13 or older.
          </p>
        ) : null}
        {guest && mode !== "forgot" ? (
          <p className="text-xs text-ink-3">Likes and saves from browsing as a guest stay on this device&apos;s guest session.</p>
        ) : null}
      </div>

      {sent ? (
        <p role="status" className={noteClass}>
          {sent}
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="email" className={labelClass}>
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={fieldClass}
            />
          </div>
          {mode !== "forgot" ? (
            <div className="space-y-1.5">
              <label htmlFor="password" className={labelClass}>
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={fieldClass}
              />
            </div>
          ) : null}
          {SITE_KEY ? (
            <Turnstile
              ref={turnstile}
              siteKey={SITE_KEY}
              options={{ action: "account", theme: "light", size: "flexible", appearance: "interaction-only" }}
            />
          ) : null}
          {error ? (
            <p role="alert" className={errorClass}>
              {error}
            </p>
          ) : null}
          <button type="submit" disabled={pending} className={primaryButton}>
            {pending ? "Please wait…" : mode === "signup" ? "Create account" : mode === "signin" ? "Sign in" : "Send link"}
          </button>
          {mode === "signup" ? (
            <p className="text-center text-xs text-ink-3">
              By creating an account you agree to our{" "}
              <a href="/terms" className="underline">
                Terms of use
              </a>{" "}
              and{" "}
              <a href="/privacy" className="underline">
                Privacy policy
              </a>
              .
            </p>
          ) : null}
        </form>
      )}

      <div className="space-y-2 text-center text-sm text-ink-2">
        {mode === "signup" ? (
          <p>
            Already have an account?{" "}
            <button type="button" onClick={() => switchTo("signin")} className="font-semibold text-accent-ink underline">
              Sign in
            </button>
          </p>
        ) : (
          <p>
            New here?{" "}
            <button type="button" onClick={() => switchTo("signup")} className="font-semibold text-accent-ink underline">
              Create an account
            </button>
          </p>
        )}
        {mode === "signin" ? (
          <p>
            <button type="button" onClick={() => switchTo("forgot")} className="underline">
              Forgot your password?
            </button>
          </p>
        ) : null}
      </div>
    </div>
  );
}
