import type { Metadata } from "next";
import { CaptchaBridge } from "./captcha-bridge";

export const metadata: Metadata = { title: "Security check", robots: { index: false } };

/**
 * Cloudflare Turnstile for the iPhone app. The app opens this page in a small
 * web view; the token is handed back with window.ReactNativeWebView.postMessage
 * and used once for sign-in, sign-up or a password reset.
 */
export default function CaptchaPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-white p-4">
      <CaptchaBridge />
    </main>
  );
}
