import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getStaff } from "@/lib/auth";
import { renderCardResponse } from "@/lib/cards/render";
import { decodeCard } from "@/lib/cards/templates";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** Staff-only card preview. Uses the same renderer as the published image. */
export async function GET(request: NextRequest) {
  const staff = await getStaff();
  if (!staff) return NextResponse.json({ error: "Sign in as staff." }, { status: 401 });

  const card = decodeCard(request.nextUrl.searchParams.get("d") ?? "");
  const channelId = z.uuid().safeParse(request.nextUrl.searchParams.get("channel"));
  if (!card || !channelId.success) return NextResponse.json({ error: "Invalid card." }, { status: 400 });

  const supabase = await createClient();
  const { data: channel } = await supabase.from("channels").select("name").eq("id", channelId.data).maybeSingle();
  if (!channel) return NextResponse.json({ error: "Unknown channel." }, { status: 404 });

  const image = await renderCardResponse(card, channel.name);
  image.headers.set("Cache-Control", "private, max-age=60");
  return image;
}
