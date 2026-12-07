import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { ACCENT, TEMPLATES, type CardData } from "./templates";

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

const fontDir = join(process.cwd(), "src/assets/fonts");
let fontsPromise: Promise<{ name: string; data: Buffer; weight: 400 | 600; style: "normal" | "italic" }[]> | null =
  null;

export function loadFonts() {
  fontsPromise ??= Promise.all([
    readFile(join(fontDir, "fraunces-latin-600-normal.woff")),
    readFile(join(fontDir, "fraunces-latin-600-italic.woff")),
    readFile(join(fontDir, "inter-latin-400-normal.woff")),
    readFile(join(fontDir, "inter-latin-600-normal.woff")),
    readFile(join(fontDir, "outfit-latin-600-normal.woff")),
  ]).then(([fraunces, frauncesItalic, inter, interSemi, outfit]) => [
    { name: "Fraunces", data: fraunces, weight: 600, style: "normal" },
    { name: "Fraunces", data: frauncesItalic, weight: 600, style: "italic" },
    { name: "Inter", data: inter, weight: 400, style: "normal" },
    { name: "Inter", data: interSemi, weight: 600, style: "normal" },
    { name: "Outfit", data: outfit, weight: 600, style: "normal" },
  ]);
  return fontsPromise;
}

/** Shrinks type for longer text: full size up to `target` characters. */
function fit(text: string, base: number, min: number, target: number): number {
  const length = Math.max(text.length, 1);
  if (length <= target) return base;
  return Math.max(min, Math.round(base * Math.sqrt(target / length)));
}

const BACKGROUND = "#17130E";
const INK = "#F6F1E7";
const MUTED = "#B9AF9F";

function CardImage({ card, channelName }: { card: CardData; channelName: string }) {
  const spec = TEMPLATES[card.template];
  const isVerse = card.template === "verse";
  const scriptureText = card.scripture?.text ?? "";
  const hasBody = Boolean(card.body);
  const hasHeadline = Boolean(card.headline);

  // Space is shared between blocks; each block shrinks with its own length.
  const headlineSize = fit(card.headline, hasBody || scriptureText ? 72 : 88, 40, hasBody ? 50 : 90);
  const bodySize = fit(card.body, 40, 24, scriptureText ? 160 : 260);
  const heroVerseSize = fit(scriptureText, 80, 34, 120);
  const sideVerseSize = fit(scriptureText, 34, 22, hasBody ? 140 : 220);

  return (
    <div
      style={{
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        display: "flex",
        flexDirection: "column",
        backgroundColor: BACKGROUND,
        color: INK,
        padding: "96px 92px 84px",
        fontFamily: "Inter",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <div style={{ display: "flex", width: 56, height: 6, backgroundColor: ACCENT, borderRadius: 3 }} />
        <div
          style={{
            display: "flex",
            fontSize: 28,
            fontWeight: 600,
            letterSpacing: 5,
            textTransform: "uppercase",
            color: ACCENT,
          }}
        >
          {spec.eyebrow}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", gap: 40 }}>
        {isVerse ? (
          <div
            style={{
              display: "flex",
              fontFamily: "Fraunces",
              fontWeight: 600,
              fontSize: heroVerseSize,
              lineHeight: 1.22,
            }}
          >
            {`“${scriptureText}”`}
          </div>
        ) : null}

        {!isVerse && hasHeadline ? (
          <div
            style={{
              display: "flex",
              fontFamily: "Fraunces",
              fontWeight: 600,
              fontSize: headlineSize,
              lineHeight: 1.15,
            }}
          >
            {card.headline}
          </div>
        ) : null}

        {!isVerse && hasBody ? (
          <div
            style={{ display: "flex", fontSize: bodySize, lineHeight: 1.45, color: INK, whiteSpace: "pre-wrap" }}
          >
            {card.body}
          </div>
        ) : null}

        {!isVerse && scriptureText ? (
          <div
            style={{
              display: "flex",
              borderLeft: `6px solid ${ACCENT}`,
              paddingLeft: 32,
              fontFamily: "Fraunces",
              fontStyle: "italic",
              fontWeight: 600,
              fontSize: sideVerseSize,
              lineHeight: 1.35,
              color: MUTED,
            }}
          >
            {`“${scriptureText}”`}
          </div>
        ) : null}
      </div>

      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 32 }}>
        <div style={{ display: "flex", fontSize: 32, fontWeight: 600, color: ACCENT }}>
          {card.scripture ? `${card.scripture.display} BSB` : ""}
        </div>
        <div style={{ display: "flex", fontSize: 26, color: MUTED }}>{channelName}</div>
      </div>
    </div>
  );
}

/** Renders the card exactly as published, as a PNG response. */
export async function renderCardResponse(card: CardData, channelName: string): Promise<ImageResponse> {
  const fonts = await loadFonts();
  return new ImageResponse(<CardImage card={card} channelName={channelName} />, {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    fonts,
  });
}

/** Renders the card and converts it to the stored WebP files. */
export async function renderCardWebp(card: CardData, channelName: string) {
  const response = await renderCardResponse(card, channelName);
  const png = Buffer.from(await response.arrayBuffer());
  const full = await sharp(png).webp({ quality: 88 }).toBuffer();
  const thumb = await sharp(png).resize({ width: 360 }).webp({ quality: 80 }).toBuffer();
  return { full, thumb, width: CARD_WIDTH, height: CARD_HEIGHT };
}
