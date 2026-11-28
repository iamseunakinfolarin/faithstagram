import { BOOKS } from "./books";

export type ScriptureRef = {
  /** Book name exactly as stored in public.scripture.book */
  book: string;
  chapter: number;
  verseStart: number;
  verseEnd: number;
  /** Display form, e.g. "Psalm 23:1-3" or "1 John 4:8" */
  display: string;
};

export type ParseResult = { ok: true; ref: ScriptureRef } | { ok: false; error: string };

export const MAX_VERSES = 4;

function normaliseBook(raw: string): string {
  let s = raw.toLowerCase().replace(/\./g, " ").replace(/\s+/g, " ").trim();
  // Leading roman numerals: "I John", "II Cor", "III John"
  s = s.replace(/^(iii|ii|i)\s+(?=[a-z])/, (m) => ({ "iii ": "3", "ii ": "2", "i ": "1" })[m] ?? m);
  // "1st John", "first John"
  s = s
    .replace(/^(1st|first)\s*/, "1")
    .replace(/^(2nd|second)\s*/, "2")
    .replace(/^(3rd|third)\s*/, "3");
  return s.replace(/\s+/g, "");
}

const ALIASES = new Map<string, string>();
for (const { name, aliases } of BOOKS) {
  for (const key of [name, ...aliases]) {
    ALIASES.set(normaliseBook(key), name);
  }
}

export function resolveBook(raw: string): string | null {
  return ALIASES.get(normaliseBook(raw)) ?? null;
}

/** The singular display name for one-verse Psalms references ("Psalm 23:1"). */
function displayBook(book: string): string {
  return book === "Psalms" ? "Psalm" : book;
}

/**
 * Parses references such as "Joshua 1:9", "Psalm 23:1-3", "1John 4:8",
 * "I John 4:7-8", "Song of Songs 2:4" or "Rom 8:28". One chapter only, at
 * most four verses.
 */
export function parseReference(input: string): ParseResult {
  const text = input
    .trim()
    .replace(/[–—‒]/g, "-")
    .replace(/\s*-\s*/g, "-")
    .replace(/\s*:\s*/g, ":");
  const match = text.match(/^(.+?)\s*(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?$/);
  if (!match) {
    return { ok: false, error: "Use a reference like Joshua 1:9 or Psalm 23:1-3." };
  }
  const [, rawBook, chapterText, startText, endText] = match;
  const book = resolveBook(rawBook);
  if (!book) {
    return { ok: false, error: `"${rawBook.trim()}" is not a book of the Bible we recognise.` };
  }
  const chapter = Number(chapterText);
  const verseStart = Number(startText);
  const verseEnd = endText ? Number(endText) : verseStart;
  if (chapter < 1 || verseStart < 1) {
    return { ok: false, error: "Chapters and verses start at 1." };
  }
  if (verseEnd < verseStart) {
    return { ok: false, error: "The last verse must come after the first." };
  }
  if (verseEnd - verseStart + 1 > MAX_VERSES) {
    return { ok: false, error: `Choose up to ${MAX_VERSES} verses from one chapter.` };
  }
  const verses = verseEnd === verseStart ? `${verseStart}` : `${verseStart}-${verseEnd}`;
  return {
    ok: true,
    ref: { book, chapter, verseStart, verseEnd, display: `${displayBook(book)} ${chapter}:${verses}` },
  };
}
