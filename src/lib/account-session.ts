import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

export type Account =
  | { state: "signed_out" }
  | { state: "guest"; userId: string }
  | { state: "needs_profile"; userId: string; email: string | null; isStaff: boolean }
  | { state: "ready"; userId: string; email: string | null; isStaff: boolean; profile: Profile };

/**
 * Who is using the viewer app. Guests (anonymous sessions) can like, save and
 * follow but have no account; a real account needs a profile before it can
 * send ministry requests. Cached per request.
 */
export const getAccount = cache(async (): Promise<Account> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return { state: "signed_out" };
  if (claims.is_anonymous === true) return { state: "guest", userId: claims.sub };

  const email = typeof claims.email === "string" ? claims.email : null;
  const [{ data: profile }, { count }] = await Promise.all([
    supabase.from("profiles").select("*").eq("user_id", claims.sub).maybeSingle(),
    supabase.from("workspace_members").select("workspace_id", { count: "exact", head: true }).eq("user_id", claims.sub),
  ]);
  const isStaff = Boolean(count);
  if (!profile) return { state: "needs_profile", userId: claims.sub, email, isStaff };
  return { state: "ready", userId: claims.sub, email, isStaff, profile };
});
