import "server-only";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";
import { createClient } from "./server";

type Claims = { sub?: string; is_anonymous?: boolean; [key: string]: unknown };

/**
 * Supabase client for an API route, acting as the caller. The iPhone app sends
 * its session as "Authorization: Bearer <access token>"; the website uses its
 * cookie. Either way row rules apply to the person making the request.
 */
export async function clientForRequest(
  request: NextRequest,
): Promise<{ supabase: SupabaseClient<Database>; claims: Claims | null }> {
  const header = request.headers.get("authorization");
  if (header?.startsWith("Bearer ")) {
    const token = header.slice(7).trim();
    const supabase = createSupabaseClient<Database>(publicEnv.supabaseUrl, publicEnv.supabasePublishableKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await supabase.auth.getClaims(token);
    return { supabase, claims: error ? null : ((data?.claims as Claims | undefined) ?? null) };
  }
  const supabase = (await createClient()) as unknown as SupabaseClient<Database>;
  const { data } = await supabase.auth.getClaims();
  return { supabase, claims: (data?.claims as Claims | undefined) ?? null };
}
