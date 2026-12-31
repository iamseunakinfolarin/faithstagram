import { describe, expect, it } from "vitest";
import { CATEGORIES, CATEGORY_BY_SLUG, REACTIONS, isCategory } from "./categories";

describe("community categories", () => {
  it("has the eight agreed categories, each with a verse and prompt", () => {
    expect(CATEGORIES.map((c) => c.id)).toEqual([
      "what_i_learned",
      "sermon_notes",
      "act_of_kindness",
      "testimony",
      "scripture",
      "prayer",
      "encouragement",
      "personal_evangelism",
    ]);
    for (const c of CATEGORIES) {
      expect(c.verse.length).toBeGreaterThan(10);
      expect(c.reference).toMatch(/\d+:\d+/);
      expect(c.prompt.length).toBeGreaterThan(10);
    }
  });
  it("uses unique slugs and names the community channels", () => {
    expect(CATEGORY_BY_SLUG.size).toBe(CATEGORIES.length);
    expect(CATEGORIES.filter((c) => c.channel).map((c) => c.channel)).toEqual([
      "Sermon Notes",
      "Deliberately Kind",
      "Testimonies",
      "Prayer",
    ]);
    expect(CATEGORY_BY_SLUG.get("prayer")?.reference).toBe("James 5:16");
  });
  it("knows valid categories and the four reactions", () => {
    expect(isCategory("testimony")).toBe(true);
    expect(isCategory("gossip")).toBe(false);
    expect(REACTIONS.map((r) => r.label)).toEqual(["Amen", "Inspired", "Encouraged", "Praying"]);
  });
});
