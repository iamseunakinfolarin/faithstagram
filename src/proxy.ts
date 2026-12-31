import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/lib/database.types";

/**
 * Refreshes the Supabase session cookie on every request and sends signed-out
 * visitors away from the Studio. This is a fast first check only: the Studio
 * layout and every Server Action check membership again on the server.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // Do not run code between createServerClient and getClaims().
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const isStaffSession = Boolean(claims?.sub) && claims?.is_anonymous !== true;

  const { pathname } = request.nextUrl;

  // Supabase sends people to the Site URL with ?code=... when an email link's
  // redirect is not on its allow list. Finish the sign-in instead of dropping it.
  const code = request.nextUrl.searchParams.get("code");
  if (pathname === "/" && code) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/confirm";
    url.search = "";
    url.searchParams.set("code", code);
    url.searchParams.set("next", "/account");
    const redirect = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }

  const isStudio = pathname === "/studio" || pathname.startsWith("/studio/");
  // Sign-in and invitation pages work without a staff session.
  const isLogin = pathname === "/studio/login" || pathname === "/studio/set-password";

  if (isStudio && !isLogin && !isStaffSession) {
    const url = request.nextUrl.clone();
    url.pathname = "/studio/login";
    url.search = "";
    url.searchParams.set("next", pathname);
    const redirect = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }

  return response;
}

export const config = {
  matcher: [
    // Everything except static files and images.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
