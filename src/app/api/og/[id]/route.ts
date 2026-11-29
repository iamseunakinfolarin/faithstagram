import { NextResponse } from "next/server";
import { z } from "zod";
import { renderOgJpeg } from "@/lib/og";
import { getPost } from "@/lib/viewer/data";

export const runtime = "nodejs";

/** Link-preview image for /p/[id]. Public posts only, through the normal row rules. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const post = await getPost(id);
  const jpeg = await renderOgJpeg(post);
  return new NextResponse(new Uint8Array(jpeg), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
