"use client";

import { Turnstile } from "@marsidev/react-turnstile";

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage: (message: string) => void };
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

function send(message: object) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(message));
}

export function CaptchaBridge() {
  if (!SITE_KEY) {
    // CAPTCHA not configured: the app continues without a token.
    if (typeof window !== "undefined") queueMicrotask(() => send({ type: "turnstile", token: null }));
    return null;
  }
  return (
    <Turnstile
      siteKey={SITE_KEY}
      options={{ action: "app", theme: "light", size: "normal" }}
      onSuccess={(token) => send({ type: "turnstile", token })}
      onError={() => send({ type: "turnstile_error" })}
      onExpire={() => send({ type: "turnstile_expired" })}
    />
  );
}
