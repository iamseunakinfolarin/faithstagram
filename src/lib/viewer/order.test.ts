import { describe, expect, it } from "vitest";
import { freshnessShuffle, limitRuns, pageOfSequence, publicCount, seenRanks, shortId, shuffle, storyDay, type Candidate } from "./order";

function post(id: string, channelId: string, hoursAgo: number, now: Date): Candidate {
  return { id, channelId, publishAt: new Date(now.getTime() - hoursAgo * 3600_000).toISOString() };
}

const NOW = new Date("2026-11-29T12:00:00Z");

function maxRun(ids: string[], byId: Map<string, Candidate>) {
  let best = 0;
  let run = 0;
  let last = "";
  for (const id of ids) {
    const channel = byId.get(id)!.channelId;
    run = channel === last ? run + 1 : 1;
    last = channel;
    best = Math.max(best, run);
  }
  return best;
}

describe("limitRuns", () => {
  it("never shows a channel more than twice in a row when others are available", () => {
    const items = ["a", "a", "a", "a", "b", "c"].map((c, i) => ({ id: `${i}`, channelId: c }));
    const out = limitRuns(items).map((i) => i.channelId);
    expect(out).toEqual(["a", "a", "b", "a", "a", "c"]);
  });

  it("keeps the original order when there is nothing to fix", () => {
    const items = ["a", "b", "a", "b"].map((c, i) => ({ id: `${i}`, channelId: c }));
    expect(limitRuns(items).map((i) => i.id)).toEqual(["0", "1", "2", "3"]);
  });
});

describe("pageOfSequence", () => {
  const candidates = [
    post("p1", "A", 1, NOW),
    post("p2", "A", 2, NOW),
    post("p3", "A", 3, NOW),
    post("p4", "B", 4, NOW),
    post("p5", "C", 24 * 10, NOW),
    post("p6", "B", 24 * 8, NOW),
  ];
  const byId = new Map(candidates.map((c) => [c.id, c]));

  it("puts recent posts from followed channels first, then the caught-up line", () => {
    const page = pageOfSequence({
      candidates,
      followedChannelIds: new Set(["B"]),
      now: NOW,
      seed: 1,
      offset: 0,
      limit: 3,
      withFollowedFirst: true,
    });
    // p4 is B's only post from the last 7 days; p6 is older than a week.
    expect(page.slice(0, 2)).toEqual([{ type: "post", id: "p4" }, { type: "caught_up" }]);
    expect(page[2].type === "post" && page[2].id !== "p4").toBe(true);
  });

  it("shows no caught-up line when nothing is followed", () => {
    const page = pageOfSequence({ candidates, now: NOW, seed: 1, offset: 0, limit: 6, withFollowedFirst: true });
    expect(page.every((e) => e.type === "post")).toBe(true);
    // Every post once in the first pass, in a shuffled order, runs capped at 2.
    const ids = page.map((e) => (e.type === "post" ? e.id : ""));
    expect([...ids].sort()).toEqual(["p1", "p2", "p3", "p4", "p5", "p6"]);
    expect(maxRun(ids, byId)).toBeLessThanOrEqual(2);
  });

  it("varies the first pass from visit to visit", () => {
    const orders = new Set(
      [1, 2, 3, 4, 5, 6, 7, 8].map((seed) =>
        pageOfSequence({ candidates, now: NOW, seed, offset: 0, limit: 6, withFollowedFirst: true })
          .map((e) => (e.type === "post" ? e.id : ""))
          .join(","),
      ),
    );
    expect(orders.size).toBeGreaterThan(3);
  });

  it("never ends, and consecutive pages join without gaps or repeats", () => {
    const all = pageOfSequence({ candidates, now: NOW, seed: 7, offset: 0, limit: 40, withFollowedFirst: false });
    expect(all).toHaveLength(40);
    const joined = [0, 10, 20, 30].flatMap((offset) =>
      pageOfSequence({ candidates, now: NOW, seed: 7, offset, limit: 10, withFollowedFirst: false }),
    );
    expect(joined).toEqual(all);
    const ids = all.map((e) => (e.type === "post" ? e.id : ""));
    expect(maxRun(ids, byId)).toBeLessThanOrEqual(2);
  });

  it("returns nothing when there are no posts", () => {
    expect(pageOfSequence({ candidates: [], now: NOW, seed: 1, offset: 0, limit: 5, withFollowedFirst: true })).toEqual([]);
  });
});

describe("shuffle", () => {
  it("is repeatable from its seed and keeps every item", () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    expect(shuffle(items, 42)).toEqual(shuffle(items, 42));
    expect([...shuffle(items, 42)].sort((a, b) => a - b)).toEqual(items);
  });
});

describe("storyDay", () => {
  it("changes at 4 a.m. local time, not midnight", () => {
    // 03:30 in Chicago on 30 Nov is still the 29th's Story day.
    expect(storyDay(new Date("2026-11-30T09:30:00Z"), "America/Chicago")).toBe("2026-11-29");
    // 04:30 in Chicago is the 30th.
    expect(storyDay(new Date("2026-11-30T10:30:00Z"), "America/Chicago")).toBe("2026-11-30");
    // Lagos is ahead of UTC.
    expect(storyDay(new Date("2026-11-30T02:30:00Z"), "Africa/Lagos")).toBe("2026-11-29");
    expect(storyDay(new Date("2026-11-30T03:30:00Z"), "Africa/Lagos")).toBe("2026-11-30");
  });
});

describe("publicCount", () => {
  it("hides counts below 10", () => {
    expect(publicCount(9)).toBeNull();
    expect(publicCount(10)).toBe(10);
  });
});

describe("freshnessShuffle", () => {
  const many = Array.from({ length: 30 }, (_, i) => post(`q${i}`, "A", i * 24, NOW)); // q0 newest, q29 a month old

  it("is repeatable from its seed and differs between seeds", () => {
    expect(freshnessShuffle(many, 11, NOW)).toEqual(freshnessShuffle(many, 11, NOW));
    expect(freshnessShuffle(many, 11, NOW)).not.toEqual(freshnessShuffle(many, 12, NOW));
  });

  it("keeps every item exactly once", () => {
    expect(freshnessShuffle(many, 5, NOW).map((c) => c.id).sort()).toEqual(many.map((c) => c.id).sort());
  });

  it("tends to put newer posts near the top", () => {
    let newInTop5 = 0;
    let oldInTop5 = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const top = freshnessShuffle(many, seed, NOW).slice(0, 5).map((c) => c.id);
      if (top.includes("q0")) newInTop5++;
      if (top.includes("q29")) oldInTop5++;
    }
    expect(newInTop5).toBeGreaterThan(80);
    expect(oldInTop5).toBeLessThan(10);
  });

  it("mixes posts published together (a bulk upload)", () => {
    const batch = Array.from({ length: 20 }, (_, i) => post(`b${i}`, "A", i / 60, NOW)); // a minute apart
    const firstIds = new Set([1, 2, 3, 4, 5, 6].map((seed) => freshnessShuffle(batch, seed, NOW)[0].id));
    expect(firstIds.size).toBeGreaterThan(3);
  });
});

describe("seen posts (per device)", () => {
  const library = Array.from({ length: 12 }, (_, i) =>
    post(`${String(i).padStart(8, "0")}-0000-4000-8000-000000000000`, i % 2 ? "A" : "B", i * 6, NOW),
  );
  const ids = (entries: ReturnType<typeof pageOfSequence>) => entries.map((e) => (e.type === "post" ? e.id : "|"));

  it("shows unseen posts first, then starts again with the ones seen longest ago", () => {
    const seenIds = [library[3].id, library[0].id, library[7].id]; // oldest seen first
    const page = pageOfSequence({
      candidates: library,
      now: NOW,
      seed: 4,
      offset: 0,
      limit: 12,
      withFollowedFirst: true,
      seen: seenRanks(seenIds.map(shortId)),
    });
    const order = ids(page);
    expect(new Set(order.slice(0, 9))).toEqual(new Set(library.filter((c) => !seenIds.includes(c.id)).map((c) => c.id)));
    expect(order.slice(9)).toEqual(seenIds);
  });

  it("leaves seen posts from followed channels out of the top section", () => {
    const followedRecent = library.filter((c) => c.channelId === "A" && Date.parse(c.publishAt) >= NOW.getTime() - 7 * 86400_000);
    const page = pageOfSequence({
      candidates: library,
      followedChannelIds: new Set(["A"]),
      now: NOW,
      seed: 1,
      offset: 0,
      limit: 12,
      withFollowedFirst: true,
      seen: seenRanks(followedRecent.map((c) => shortId(c.id))),
    });
    // All of A's recent posts were seen, so nothing is pinned and no caught-up line appears.
    expect(page.some((e) => e.type === "caught_up")).toBe(false);
  });

  it("keeps pages consistent for the same seen list and seed", () => {
    const seen = seenRanks([shortId(library[2].id)]);
    const all = pageOfSequence({ candidates: library, now: NOW, seed: 9, offset: 0, limit: 30, withFollowedFirst: true, seen });
    const joined = [0, 10, 20].flatMap((offset) =>
      pageOfSequence({ candidates: library, now: NOW, seed: 9, offset, limit: 10, withFollowedFirst: true, seen }),
    );
    expect(joined).toEqual(all);
  });
});
