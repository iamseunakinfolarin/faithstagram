import "server-only";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { ACCENT, APP_NAME } from "@/lib/brand";
import { LOGO_DATA_URL } from "@/lib/brand-logo";
import { loadFonts } from "@/lib/cards/render";
import type { ViewerPost } from "@/lib/viewer/data";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
const BG = "#0E0C0A";
const INK = "#F6F1E7";
const MUTED = "#B9AF9F";

function firstLine(text: string | null, max = 120): string {
  const line = (text ?? "").split("\n").find((l) => l.trim()) ?? "";
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

/**
 * A 1200 x 630 JPEG under 300 KB for link previews: the post's image (or the
 * Reel's Mux thumbnail) on a branded frame. Curated clips get a branded card
 * with the channel name, never the platform's thumbnail.
 */
export async function renderOgJpeg(post: ViewerPost | null): Promise<Buffer> {
  const fonts = await loadFonts();
  const media = post?.media[0];
  const image = post && post.format !== "clip" ? (media?.kind === "video" ? media.thumbUrl : media?.url) : null;
  const title = post?.channel.name ?? APP_NAME;
  const line = post ? firstLine(post.caption) : "Short, Scripture-rooted posts for your day.";

  const response = new ImageResponse(
    (
      <div style={{ width: OG_WIDTH, height: OG_HEIGHT, display: "flex", backgroundColor: BG, fontFamily: "Inter" }}>
        {image ? (
          <div style={{ display: "flex", width: 470, height: OG_HEIGHT, backgroundColor: "#000" }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- rendered by ImageResponse, not the browser */}
            <img src={image} width={470} height={OG_HEIGHT} style={{ objectFit: "cover" }} alt="" />
          </div>
        ) : null}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            flexGrow: 1,
            padding: "64px 64px 56px",
            borderLeft: image ? `8px solid ${ACCENT}` : "none",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            {post?.format === "clip" ? (
              <div style={{ display: "flex", fontSize: 26, letterSpacing: 4, textTransform: "uppercase", color: ACCENT }}>
                Curated clip
              </div>
            ) : null}
            <div style={{ display: "flex", fontFamily: "Fraunces", fontWeight: 600, fontSize: image ? 64 : 84, color: INK, lineHeight: 1.1 }}>
              {title}
            </div>
            {line ? (
              <div style={{ display: "flex", fontSize: 34, color: MUTED, lineHeight: 1.35 }}>{line}</div>
            ) : null}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- rendered by ImageResponse, not the browser */}
            <img src={LOGO_DATA_URL} width={56} height={56} alt="" />
            <div style={{ display: "flex", fontFamily: "Fraunces", fontWeight: 600, fontSize: 36, color: ACCENT }}>
              {APP_NAME}
            </div>
          </div>
        </div>
      </div>
    ),
    { width: OG_WIDTH, height: OG_HEIGHT, fonts },
  );
  const png = Buffer.from(await response.arrayBuffer());
  let jpeg = await sharp(png).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  if (jpeg.length > 290 * 1024) jpeg = await sharp(png).jpeg({ quality: 65, mozjpeg: true }).toBuffer();
  return jpeg;
}
