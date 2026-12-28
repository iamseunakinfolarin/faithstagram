import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { safeNext } from "@/lib/accounts";
import { createClient } from "@/lib/supabase/server";

/**
 * Landing page for links in Supabase emails (confirm your email, reset your
 * password). Accepts a PKCE code or a token_hash, signs the person in and
 * sends them on to `next`.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNext(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  const supabase = await createClient();
  let failed = Boolean(url.searchParams.get("error_description"));
  if (!failed && code) {
    failed = Boolean((await supabase.auth.exchangeCodeForSession(code)).error);
  } else if (!failed && tokenHash && type) {
    failed = Boolean((await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error);
  } else {
    failed = true;
  }

  const target = new URL(failed ? "/account" : next, url.origin);
  if (failed) target.searchParams.set("link", "expired");
  return NextResponse.redirect(target);
}
