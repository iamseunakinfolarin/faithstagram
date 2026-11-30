"use client";

import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { createContext, useCallback, useContext, useMemo, useRef, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";

type GuestContext = {
  /** Returns a signed-in user ID, creating an anonymous guest session if needed. */
  ensureGuestSession: () => Promise<string>;
  /** The current user ID without creating a session. */
  currentUserId: () => Promise<string | null>;
};

const Context = createContext<GuestContext | null>(null);

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

/**
 * Reading needs no session. The first like, save, share, follow or Story view
 * creates an anonymous Supabase session, after an invisible Cloudflare
 * Turnstile check prepared in the background. An existing session (a guest's,
 * or a staff member's) is always reused and never replaced.
 */
export function GuestProvider({ children }: { children: ReactNode }) {
  const turnstile = useRef<TurnstileInstance | undefined>(undefined);
  const pending = useRef<Promise<string> | null>(null);

  const currentUserId = useCallback(async () => {
    const { data } = await createClient().auth.getSession();
    return data.session?.user.id ?? null;
  }, []);

  const getCaptchaToken = useCallback(async (): Promise<string | undefined> => {
    if (!SITE_KEY) return undefined; // CAPTCHA not configured: Supabase must have it off too
    const widget = turnstile.current;
    if (!widget) throw new Error("The security check is still loading. Try again in a moment.");
    if (widget.isExpired()) widget.reset();
    try {
      return await widget.getResponsePromise(30_000);
    } catch {
      throw new Error("The security check did not finish. Check your connection and try again.");
    }
  }, []);

  const ensureGuestSession = useCallback(async () => {
    const existing = await currentUserId();
    if (existing) return existing;
    // Several taps at once share one sign-in.
    pending.current ??= (async () => {
      try {
        const captchaToken = await getCaptchaToken();
        const { data, error } = await createClient().auth.signInAnonymously({
          options: captchaToken ? { captchaToken } : undefined,
        });
        if (error || !data.user) throw new Error(error?.message ?? "Could not start a guest session.");
        return data.user.id;
      } finally {
        // Tokens are single-use: prepare a fresh one for next time.
        turnstile.current?.reset();
        pending.current = null;
      }
    })();
    return pending.current;
  }, [currentUserId, getCaptchaToken]);

  const value = useMemo(() => ({ ensureGuestSession, currentUserId }), [ensureGuestSession, currentUserId]);

  return (
    <Context value={value}>
      {children}
      {SITE_KEY ? (
        // A Managed widget: it checks in the background and stays hidden for
        // almost everyone ("interaction-only"). If Cloudflare does want a tap,
        // the box appears here, above the bottom bar, where it can be tapped.
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-50 flex justify-center [&>*]:pointer-events-auto">
          <Turnstile
            ref={turnstile}
            siteKey={SITE_KEY}
            options={{ size: "normal", appearance: "interaction-only", action: "guest", theme: "dark" }}
          />
        </div>
      ) : null}
    </Context>
  );
}

export function useGuest(): GuestContext {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("useGuest must be used inside GuestProvider");
  return ctx;
}
