/**
 * The eight kinds of personal post (docs/product-plan.md). Each is anchored in
 * a verse (KJV) shown in the composer and on its channel page, with a prompt
 * that keeps the purpose in front of people as they write.
 */
import type { Database } from "@/lib/database.types";

export type Category = Database["public"]["Enums"]["post_category"];

export type CategoryInfo = {
  id: Category;
  label: string;
  /** URL segment for the category page, e.g. /community/deliberately-kind */
  slug: string;
  /** Name of the community channel this category feeds, if any. */
  channel: string | null;
  verse: string;
  reference: string;
  prompt: string;
};

export const CATEGORIES: CategoryInfo[] = [
  {
    id: "what_i_learned",
    label: "What I learned",
    slug: "what-i-learned",
    channel: null,
    verse: "A wise man will hear, and will increase learning.",
    reference: "Proverbs 1:5",
    prompt: "What did you learn, and what will you do differently this week?",
  },
  {
    id: "sermon_notes",
    label: "Sermon notes",
    slug: "sermon-notes",
    channel: "Sermon Notes",
    verse: "Faith cometh by hearing, and hearing by the word of God.",
    reference: "Romans 10:17",
    prompt: "Which church or preacher, and what was the key point that stayed with you?",
  },
  {
    id: "act_of_kindness",
    label: "Act of kindness",
    slug: "deliberately-kind",
    channel: "Deliberately Kind",
    verse: "Be ye kind one to another.",
    reference: "Ephesians 4:32",
    prompt: "What did you do, or see someone do, to show kindness today?",
  },
  {
    id: "testimony",
    label: "Testimony",
    slug: "testimonies",
    channel: "Testimonies",
    verse: "They overcame him by the blood of the Lamb, and by the word of their testimony.",
    reference: "Revelation 12:11",
    prompt: "What has God done? Tell it simply, so it encourages someone else.",
  },
  {
    id: "scripture",
    label: "Scripture",
    slug: "scripture",
    channel: null,
    verse: "Thy word is a lamp unto my feet, and a light unto my path.",
    reference: "Psalm 119:105",
    prompt: "Share a verse and what it means to you today.",
  },
  {
    id: "prayer",
    label: "Prayer",
    slug: "prayer",
    channel: "Prayer",
    verse: "Pray one for another, that ye may be healed.",
    reference: "James 5:16",
    prompt: "What would you like others to pray with you about?",
  },
  {
    id: "encouragement",
    label: "Encouragement",
    slug: "encouragement",
    channel: null,
    verse: "Comfort yourselves together, and edify one another.",
    reference: "1 Thessalonians 5:11",
    prompt: "Write a word that would lift someone up today.",
  },
  {
    id: "personal_evangelism",
    label: "Personal evangelism",
    slug: "personal-evangelism",
    channel: null,
    verse: "Go ye into all the world, and preach the gospel to every creature.",
    reference: "Mark 16:15",
    prompt: "Who did you share the gospel with, and how did it go?",
  },
];

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
export const CATEGORY_BY_SLUG = new Map(CATEGORIES.map((c) => [c.slug, c]));

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && CATEGORY_BY_ID.has(value as Category);
}

export const REACTIONS = [
  { id: "amen", label: "Amen", emoji: "🙏" },
  { id: "inspired", label: "Inspired", emoji: "✨" },
  { id: "encouraged", label: "Encouraged", emoji: "💛" },
  { id: "praying", label: "Praying", emoji: "🕊️" },
] as const satisfies { id: Database["public"]["Enums"]["reaction_kind"]; label: string; emoji: string }[];

export const BODY_MAX = 2000;
