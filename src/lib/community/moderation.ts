import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { CATEGORY_BY_ID, type Category } from "./categories";

/**
 * AI moderation for personal posts (docs/product-plan.md, "Moderation").
 * Judges tone, purpose and safety, never doctrine: every Christian tradition
 * is welcome. Without ANTHROPIC_API_KEY every post waits for the team.
 */

const MODEL = "claude-opus-5-6";

const POLICY = `You review posts for Faithstagram, a Christian app whose purpose is edification: people share what they learned in church, sermon notes, acts of kindness, testimonies, Scripture, prayer requests, encouragement and personal evangelism.

All Christian traditions are welcome (Catholic, Orthodox, Protestant, Pentecostal and others). Never judge doctrine, denomination or theology. Honest struggle, grief, lament, doubt and hard testimonies are welcome when shared in good faith.

Decide one outcome:
- "clear": fits the purpose and is safe. Short posts are welcome: a brief praise ("Praise God for a good day!"), a one-line prayer, a verse, a few words of encouragement or a quick note from church are all clear. Never hold a post for being short, simple, vague or lacking detail. When in doubt between clear and held for an ordinary good-faith post, choose clear.
- "held": safe but not aligned with the purpose: off-topic, promotion or selling, fundraising links, political campaigning, a rant or attack on a person, church or group, mocking, gossip, or content clearly unrelated to faith. The author still sees it; it just doesn't reach others.
- "removed": harmful: sexual content, nudity, hate or slurs, harassment or threats, violence or self-harm encouragement, scams or phishing, sharing someone's private information, content involving minors in any unsafe way, or illegal activity.

If the post suggests the author may be in danger or thinking of self-harm, choose "held" and say so kindly in the note, encouraging them to reach out to someone they trust or local emergency services.

The note is shown to the author when the outcome is not "clear". Write it warmly in one or two short sentences, explain what would make the post fit, and never lecture. Leave it empty for "clear".`;

const Verdict = z.object({
  outcome: z.enum(["clear", "held", "removed"]),
  labels: z.array(z.string()).describe("Short tags for reviewers, e.g. off_topic, promotion, hate, sexual, self_harm. Empty when clear."),
  note: z.string().describe("Kind note to the author when not clear; empty string when clear."),
});

const Hint = z.object({
  hint: z.string().describe("One short, gentle suggestion, or an empty string when the draft is fine."),
});

export type ModerationResult = {
  status: "clear" | "held" | "removed";
  note: string | null;
  labels: string[];
};

let client: Anthropic | null = null;
function getClient(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  client ??= new Anthropic();
  return client;
}

export const WAITING_FOR_TEAM: ModerationResult = {
  status: "held",
  note: "Thanks for sharing. Our team will take a quick look before it goes out to others.",
  labels: ["awaiting_review"],
};

function describe(category: Category, body: string): string {
  const info = CATEGORY_BY_ID.get(category);
  return `Category: ${info?.label ?? category}\nPost:\n"""\n${body}\n"""`;
}

/** Final check when someone shares a post. Never throws: on any failure the post waits for the team. */
export async function moderatePost(input: {
  category: Category;
  body: string;
  photo?: { base64: string; mediaType: "image/webp" | "image/jpeg" | "image/png" } | null;
}): Promise<ModerationResult> {
  const anthropic = getClient();
  if (!anthropic) return WAITING_FOR_TEAM;

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (input.photo) {
    content.push({ type: "image", source: { type: "base64", media_type: input.photo.mediaType, data: input.photo.base64 } });
  }
  content.push({
    type: "text",
    text: `${describe(input.category, input.body)}${input.photo ? "\nThe post includes the photo above; judge it too." : ""}`,
  });

  try {
    const response = await anthropic.beta.messages.parse({
      model: MODEL,
      max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: POLICY,
      output_config: { effort: "low", format: betaZodOutputFormat(Verdict) },
      messages: [{ role: "user", content }],
    });
    if (response.stop_reason === "refusal") {
      // The model declined to review it at all: let a person decide.
      return { status: "held", note: WAITING_FOR_TEAM.note, labels: ["model_refused"] };
    }
    const verdict = response.parsed_output;
    if (response.stop_reason !== "end_turn" || !verdict) return WAITING_FOR_TEAM;
    return {
      status: verdict.outcome,
      note: verdict.outcome === "clear" ? null : verdict.note.trim().slice(0, 500) || WAITING_FOR_TEAM.note,
      labels: verdict.labels.slice(0, 10).map((l) => l.slice(0, 40)),
    };
  } catch (error) {
    console.error("moderatePost failed", error instanceof Anthropic.APIError ? `${error.status} ${error.message}` : error);
    return WAITING_FOR_TEAM;
  }
}

/** A gentle hint while someone writes. Returns null when there is nothing to say or AI is off. */
export async function writingHint(category: Category, body: string): Promise<string | null> {
  const anthropic = getClient();
  if (!anthropic) return null;
  try {
    const response = await anthropic.beta.messages.parse({
      model: MODEL,
      max_tokens: 1000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: `${POLICY}

Now you are helping someone while they write, before they post. If the draft would likely be "held" or "removed", or reads as harsh, give ONE short, warm suggestion (under 25 words) to help it build others up. Otherwise return an empty hint. Do not correct spelling, grammar or theology, and never ask for more detail on a short post.`,
      output_config: { effort: "low", format: betaZodOutputFormat(Hint) },
      messages: [{ role: "user", content: describe(category, body) }],
    });
    if (response.stop_reason !== "end_turn" || !response.parsed_output) return null;
    const hint = response.parsed_output.hint.trim();
    return hint ? hint.slice(0, 200) : null;
  } catch {
    return null;
  }
}
