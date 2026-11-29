import { NextResponse, type NextRequest } from "next/server";
import { getFeedPage, getSavedPage } from "@/lib/viewer/data";

/** More feed pages for infinite scroll. Reads go through the normal row rules. */
export async function GET(request: NextRequest) {
  const kind = request.nextUrl.searchParams.get("kind");
  if (kind === "saved") {
    const offset = Number(request.nextUrl.searchParams.get("offset") ?? "0");
    if (!Number.isInteger(offset) || offset < 0) return NextResponse.json({ error: "Bad offset." }, { status: 400 });
    return NextResponse.json(await getSavedPage(offset), { headers: { "Cache-Control": "private, no-store" } });
  }
  if (kind !== "home" && kind !== "reels") return NextResponse.json({ error: "Unknown feed." }, { status: 400 });
  const page = await getFeedPage(kind, request.nextUrl.searchParams.get("cursor"));
  return NextResponse.json(page, { headers: { "Cache-Control": "private, no-store" } });
}
