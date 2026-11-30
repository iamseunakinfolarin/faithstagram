import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getFeedPage, getSavedPage } from "@/lib/viewer/data";

const noStore = { headers: { "Cache-Control": "private, no-store" } };

/** More feed pages for infinite scroll. Reads go through the normal row rules. */
export async function GET(request: NextRequest) {
  const kind = request.nextUrl.searchParams.get("kind");
  if (kind === "saved") {
    const offset = Number(request.nextUrl.searchParams.get("offset") ?? "0");
    if (!Number.isInteger(offset) || offset < 0) return NextResponse.json({ error: "Bad offset." }, { status: 400 });
    return NextResponse.json(await getSavedPage(offset), noStore);
  }
  if (kind !== "home" && kind !== "reels") return NextResponse.json({ error: "Unknown feed." }, { status: 400 });
  const page = await getFeedPage(kind, request.nextUrl.searchParams.get("cursor"));
  return NextResponse.json(page, noStore);
}

const FeedRequest = z.object({
  kind: z.enum(["home", "reels"]),
  cursor: z.string().max(200).nullish(),
  // Posts this device has already shown (short IDs, oldest first).
  seen: z.array(z.string().regex(/^[0-9a-f]{12}$/)).max(1000).default([]),
});

/** Home and Reels pages that take into account what this device has already seen. */
export async function POST(request: NextRequest) {
  const body = FeedRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Bad feed request." }, { status: 400 });
  const page = await getFeedPage(body.data.kind, body.data.cursor, body.data.seen);
  return NextResponse.json(page, noStore);
}
