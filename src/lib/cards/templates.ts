import { z } from "zod";

export const CARD_TEMPLATES = [
  "verse",
  "declaration",
  "prayer",
  "builders_note",
  "bible_story",
  "explainer",
  "gratitude",
] as const;

export type CardTemplate = (typeof CARD_TEMPLATES)[number];

type FieldSpec = { label: string; max: number; required: boolean; multiline: boolean };

export type TemplateSpec = {
  label: string;
  /** Small heading printed at the top of the card */
  eyebrow: string;
  headline: FieldSpec | null;
  body: FieldSpec | null;
  reference: "required" | "optional";
};

export const TEMPLATES: Record<CardTemplate, TemplateSpec> = {
  verse: {
    label: "Verse",
    eyebrow: "Today's verse",
    headline: null,
    body: null,
    reference: "required",
  },
  declaration: {
    label: "Declaration",
    eyebrow: "Say it out loud",
    headline: { label: "Declaration", max: 180, required: true, multiline: true },
    body: null,
    reference: "optional",
  },
  prayer: {
    label: "Prayer",
    eyebrow: "Pray this",
    headline: { label: "Title", max: 80, required: true, multiline: false },
    body: { label: "Prayer", max: 600, required: true, multiline: true },
    reference: "optional",
  },
  builders_note: {
    label: "Builder's note",
    eyebrow: "Builder's note",
    headline: { label: "Title", max: 80, required: true, multiline: false },
    body: { label: "Note", max: 500, required: true, multiline: true },
    reference: "optional",
  },
  bible_story: {
    label: "Bible story",
    eyebrow: "God's track record",
    headline: { label: "Title", max: 80, required: true, multiline: false },
    body: { label: "Story", max: 600, required: true, multiline: true },
    reference: "required",
  },
  explainer: {
    label: "Explainer",
    eyebrow: "Word in 60",
    headline: { label: "Title", max: 80, required: true, multiline: false },
    body: { label: "Explanation", max: 600, required: true, multiline: true },
    reference: "optional",
  },
  gratitude: {
    label: "Gratitude",
    eyebrow: "Count one blessing",
    headline: { label: "Prompt", max: 160, required: true, multiline: true },
    body: { label: "Follow-up (optional)", max: 300, required: false, multiline: true },
    reference: "optional",
  },
};

export const ACCENT = "#E8B04B";

export const cardSchema = z.object({
  template: z.enum(CARD_TEMPLATES),
  headline: z.string().trim().max(200).optional().default(""),
  body: z.string().trim().max(700).optional().default(""),
  reference: z.string().trim().max(60).optional().default(""),
  scripture: z
    .object({ display: z.string().max(60), text: z.string().max(2000) })
    .nullable()
    .optional()
    .default(null),
});

export type CardData = z.infer<typeof cardSchema>;

/** Returns the first problem that stops this card from being saved, or null. */
export function cardProblem(card: CardData): string | null {
  const spec = TEMPLATES[card.template];
  if (spec.headline?.required && !card.headline) return `${spec.headline.label} is required.`;
  if (spec.headline && card.headline.length > spec.headline.max) {
    return `${spec.headline.label} must be ${spec.headline.max} characters or fewer.`;
  }
  if (spec.body?.required && !card.body) return `${spec.body.label} is required.`;
  if (spec.body && card.body.length > spec.body.max) {
    return `${spec.body.label} must be ${spec.body.max} characters or fewer.`;
  }
  if (spec.reference === "required" && !card.scripture) return "Add a Scripture reference.";
  if (card.reference && !card.scripture) return "Look up the Scripture reference before saving.";
  return null;
}

/** Alt text built from the card's words. */
export function cardAltText(card: CardData): string {
  const spec = TEMPLATES[card.template];
  const parts = [
    `${spec.label} card.`,
    card.headline,
    card.body,
    card.scripture ? `"${card.scripture.text}" ${card.scripture.display}, BSB.` : "",
  ].filter(Boolean);
  const text = parts.join(" ").replace(/\s+/g, " ").trim();
  return text.length > 1000 ? `${text.slice(0, 997)}...` : text;
}

/** Encodes a card for the preview URL. */
export function encodeCard(card: CardData): string {
  const json = JSON.stringify(card);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeCard(value: string): CardData | null {
  try {
    const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const parsed = cardSchema.safeParse(JSON.parse(new TextDecoder().decode(bytes)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
