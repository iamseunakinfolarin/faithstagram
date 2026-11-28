/**
 * Loads the full Berean Standard Bible into public.scripture.
 *
 * Source: formats/json/BSB.json in the public-domain scrollmapper/bible_databases
 * repository. Safe to re-run: rows upsert on (book, chapter, verse).
 *
 *   pnpm seed:bible
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local.
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/database.types";

config({ path: ".env.local", quiet: true });

const SOURCE_URL =
  "https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json/BSB.json";
const BATCH_SIZE = 1000;

type SourceFile = {
  translation: string;
  books: { name: string; chapters: { chapter: number; verses: { verse: number; text: string }[] }[] }[];
};

type ScriptureRow = Database["public"]["Tables"]["scripture"]["Insert"];

/** "I Samuel" -> "1 Samuel", "Revelation of John" -> "Revelation". */
function normalizeBookName(name: string): string {
  if (name === "Revelation of John") return "Revelation";
  return name.replace(/^(III|II|I) /, (m) => `${{ "I ": 1, "II ": 2, "III ": 3 }[m]} `);
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}. Add it to .env.local.`);
  return value;
}

async function main() {
  const supabase = createClient<Database>(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireEnv("SUPABASE_SECRET_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  console.log(`Downloading ${SOURCE_URL}`);
  const response = await fetch(SOURCE_URL);
  if (!response.ok) throw new Error(`Download failed: ${response.status} ${response.statusText}`);
  const source = (await response.json()) as SourceFile;

  if (!Array.isArray(source.books) || source.books.length !== 66) {
    throw new Error(`Expected 66 books, found ${source.books?.length ?? "none"}`);
  }

  const rows: ScriptureRow[] = [];
  let skipped = 0;
  source.books.forEach((book, index) => {
    for (const chapter of book.chapters) {
      for (const verse of chapter.verses) {
        const text = verse.text?.trim();
        // BSB leaves a few verses out of the main text (e.g. Matthew 17:21).
        if (!text) {
          skipped++;
          continue;
        }
        rows.push({
          book: normalizeBookName(book.name),
          book_order: index + 1,
          chapter: chapter.chapter,
          verse: verse.verse,
          text,
        });
      }
    }
  });

  console.log(`Upserting ${rows.length} verses (${skipped} empty verses skipped)`);
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    const { error } = await supabase
      .from("scripture")
      .upsert(batch, { onConflict: "book,chapter,verse" });
    if (error) throw new Error(`Batch starting at ${i} failed: ${error.message}`);
    process.stdout.write(`\r  ${Math.min(i + BATCH_SIZE, rows.length)} / ${rows.length}`);
  }
  process.stdout.write("\n");

  const { count, error } = await supabase
    .from("scripture")
    .select("*", { count: "exact", head: true });
  if (error) throw new Error(`Verification failed: ${error.message}`);
  if (count !== rows.length) throw new Error(`Expected ${rows.length} rows, found ${count}`);
  console.log(`Done: public.scripture holds ${count} verses across 66 books.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
