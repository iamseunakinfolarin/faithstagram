import { describe, expect, it } from "vitest";
import { formatDuration, isVideoFile, reelProblem, runLimited, sortByName, takeFiles } from "./bulk";

describe("reelProblem", () => {
  it("accepts a video of 5 minutes or less", () => {
    expect(reelProblem({ width: 720, height: 1280, duration: 300 })).toBeNull();
    expect(reelProblem({ width: 720, height: 1280, duration: 300.4 })).toBeNull();
    expect(reelProblem({ width: 720, height: 1280, duration: 240 })).toBeNull();
  });
  it("accepts landscape and square video", () => {
    expect(reelProblem({ width: 1920, height: 1080, duration: 30 })).toBeNull();
    expect(reelProblem({ width: 1080, height: 1080, duration: 30 })).toBeNull();
  });
  it("rejects video over 5 minutes with its length", () => {
    expect(reelProblem({ width: 720, height: 1280, duration: 312 })).toBe("5:12 long. The limit is 5:00.");
  });
  it("rejects an unreadable length", () => {
    expect(reelProblem({ width: 720, height: 1280, duration: Number.NaN })).toMatch(/length/);
  });
});

describe("helpers", () => {
  it("formats durations", () => {
    expect(formatDuration(5)).toBe("0:05");
    expect(formatDuration(140.38)).toBe("2:20");
  });
  it("recognises video files by type or extension", () => {
    expect(isVideoFile({ name: "a.bin", type: "video/mp4" })).toBe(true);
    expect(isVideoFile({ name: "IMG_1.MOV", type: "" })).toBe(true);
    expect(isVideoFile({ name: "photo.jpg", type: "image/jpeg" })).toBe(false);
  });
  it("keeps at most 100 files", () => {
    const { kept, skipped } = takeFiles(Array.from({ length: 103 }, (_, i) => i));
    expect(kept).toHaveLength(100);
    expect(skipped).toBe(3);
  });
  it("sorts files the way a folder shows them", () => {
    const names = sortByName([{ name: "sermon 10.mp4" }, { name: "Sermon 2.mp4" }, { name: "sermon 1.mp4" }]).map((f) => f.name);
    expect(names).toEqual(["sermon 1.mp4", "Sermon 2.mp4", "sermon 10.mp4"]);
  });
});

describe("runLimited", () => {
  it("never runs more than the limit at once and finishes every task", async () => {
    let running = 0;
    let peak = 0;
    const done: number[] = [];
    await runLimited(Array.from({ length: 10 }, (_, i) => i), 3, async (i) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      if (i === 4) throw new Error("one failure");
      done.push(i);
    });
    expect(peak).toBe(3);
    expect(done).toHaveLength(9);
  });
});
