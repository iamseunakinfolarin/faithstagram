import { NextResponse } from "next/server";
import sharp from "sharp";
import { getStaff } from "@/lib/auth";

export const runtime = "nodejs";

const MAX_BYTES = 4 * 1024 * 1024;

/**
 * WebP fallback for browsers that cannot encode WebP from a canvas (Safari).
 * Takes an already cropped and resized image and returns it as WebP, at the
 * requested width, at about 300 KB or less.
 */
export async function POST(request: Request) {
  const staff = await getStaff();
  if (!staff) return NextResponse.json({ error: "Sign in as staff." }, { status: 401 });

  const width = Number(new URL(request.url).searchParams.get("width") ?? "1080");
  if (![360, 1080].includes(width)) return NextResponse.json({ error: "Unsupported width." }, { status: 400 });

  const input = Buffer.from(await request.arrayBuffer());
  if (input.length === 0 || input.length > MAX_BYTES) {
    return NextResponse.json({ error: "Images must be under 4 MB." }, { status: 413 });
  }

  let output: Buffer | null = null;
  for (const quality of [85, 78, 70, 62, 55]) {
    output = await sharp(input).resize({ width, withoutEnlargement: true }).webp({ quality }).toBuffer();
    if (output.length <= 300 * 1024) break;
  }
  return new NextResponse(new Uint8Array(output!), { headers: { "Content-Type": "image/webp" } });
}
