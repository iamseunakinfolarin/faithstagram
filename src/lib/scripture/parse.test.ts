import { describe, expect, it } from "vitest";
import { BOOKS } from "./books";
import { parseReference, resolveBook } from "./parse";

function ref(input: string) {
  const result = parseReference(input);
  if (!result.ok) throw new Error(`${input}: ${result.error}`);
  return result.ref;
}

describe("resolveBook", () => {
  it.each([
    ["1 John", "1 John"],
    ["1John", "1 John"],
    ["I John", "1 John"],
    ["1 Jn.", "1 John"],
    ["First John", "1 John"],
    ["III John", "3 John"],
    ["II Cor", "2 Corinthians"],
    ["Ps", "Psalms"],
    ["Psalm", "Psalms"],
    ["psalms", "Psalms"],
    ["Song of Songs", "Song of Solomon"],
    ["Song of Solomon", "Song of Solomon"],
    ["Gen", "Genesis"],
    ["Matt", "Matthew"],
    ["Mt", "Matthew"],
    ["Rom", "Romans"],
    ["Rev", "Revelation"],
    ["Phil", "Philippians"],
    ["Philem", "Philemon"],
    ["Isa", "Isaiah"],
    ["Jas", "James"],
    ["Josh", "Joshua"],
    ["1 Sam", "1 Samuel"],
  ])("%s resolves to %s", (input, book) => {
    expect(resolveBook(input)).toBe(book);
  });

  it("returns null for unknown books", () => {
    expect(resolveBook("Hezekiah")).toBeNull();
    expect(resolveBook("4 John")).toBeNull();
  });

  it("has no alias shared by two books", () => {
    const seen = new Map<string, string>();
    for (const { name, aliases } of BOOKS) {
      for (const alias of [name, ...aliases]) {
        const key = alias.toLowerCase().replace(/\s+/g, "");
        expect(seen.get(key) ?? name, `${alias} is used by ${seen.get(key)} and ${name}`).toBe(name);
        seen.set(key, name);
      }
    }
  });

  it("covers all 66 books", () => {
    expect(BOOKS).toHaveLength(66);
  });
});

describe("parseReference", () => {
  it("reads a single verse", () => {
    expect(ref("Joshua 1:9")).toEqual({
      book: "Joshua",
      chapter: 1,
      verseStart: 9,
      verseEnd: 9,
      display: "Joshua 1:9",
    });
  });

  it("reads a verse range and shows Psalms in the singular", () => {
    expect(ref("Psalm 23:1-3")).toMatchObject({
      book: "Psalms",
      chapter: 23,
      verseStart: 1,
      verseEnd: 3,
      display: "Psalm 23:1-3",
    });
  });

  it("accepts spaces, en dashes and abbreviations", () => {
    expect(ref("Ps 23 : 1 – 4")).toMatchObject({ book: "Psalms", verseStart: 1, verseEnd: 4 });
    expect(ref("1John 4:8")).toMatchObject({ book: "1 John", display: "1 John 4:8" });
    expect(ref("I John 4:7-8")).toMatchObject({ book: "1 John", verseEnd: 8 });
    expect(ref("Song of Songs 2:4")).toMatchObject({ book: "Song of Solomon", chapter: 2 });
    expect(ref("Rom 8:28")).toMatchObject({ book: "Romans", chapter: 8, verseStart: 28 });
  });

  it("allows at most four verses", () => {
    expect(parseReference("Psalm 23:1-4").ok).toBe(true);
    expect(parseReference("Psalm 23:1-5")).toEqual({
      ok: false,
      error: "Choose up to 4 verses from one chapter.",
    });
  });

  it("rejects ranges across chapters, backwards ranges and junk", () => {
    expect(parseReference("John 3:16-4:2").ok).toBe(false);
    expect(parseReference("John 3:18-16").ok).toBe(false);
    expect(parseReference("John").ok).toBe(false);
    expect(parseReference("Hezekiah 1:1").ok).toBe(false);
    expect(parseReference("John 0:1").ok).toBe(false);
  });
});
