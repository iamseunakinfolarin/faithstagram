import { NextResponse, type NextRequest } from "next/server";
import { isCategory } from "@/lib/community/categories";
import { writingHint } from "@/lib/community/moderation";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** A gentle suggestion while someone writes a post. Signed-in accounts only. */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub || claims.claims.is_anonymous === true) {
    return NextResponse.json({ hint: null }, { status: 401 });
  }
  const json = (await request.json().catch(() => null)) as { category?: unknown; body?: unknown } | null;
  const body = typeof json?.body === "string" ? json.body.trim().slice(0, 2000) : "";
  if (!isCategory(json?.category) || body.length < 30) return NextResponse.json({ hint: null });
  return NextResponse.json({ hint: await writingHint(json.category, body) });
}
