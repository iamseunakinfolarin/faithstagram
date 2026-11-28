import { describe, expect, it } from "vitest";
import { clipEmbedUrl, isoDurationSeconds, normaliseHandle, parseClipUrl } from "./parse";

function clip(input: string) {
  const result = parseClipUrl(input);
  if (!result.ok) throw new Error(`${input}: ${"error" in result ? result.error : "needs resolve"}`);
  return result.clip;
}

describe("YouTube links", () => {
  it.each([
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "https://youtube.com/shorts/dQw4w9WgXcQ?feature=share",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=10s",
    "https://youtu.be/dQw4w9WgXcQ",
    "youtu.be/dQw4w9WgXcQ?si=abc",
  ])("reads the video ID from %s", (input) => {
    expect(clip(input)).toEqual({
      platform: "youtube",
      externalId: "dQw4w9WgXcQ",
      url: "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    });
  });

  it("rejects channel pages and malformed IDs", () => {
    expect(parseClipUrl("https://www.youtube.com/@somechannel").ok).toBe(false);
    expect(parseClipUrl("https://youtu.be/short").ok).toBe(false);
    expect(parseClipUrl("https://www.youtube.com/watch?v=").ok).toBe(false);
  });
});

describe("TikTok links", () => {
  it("reads the handle and video ID", () => {
    expect(clip("https://www.tiktok.com/@Some.Pastor/video/7234567890123456789?lang=en")).toEqual({
      platform: "tiktok",
      externalId: "7234567890123456789",
      handle: "some.pastor",
      url: "https://www.tiktok.com/@some.pastor/video/7234567890123456789",
    });
  });

  it("asks for short links to be resolved", () => {
    expect(parseClipUrl("https://vm.tiktok.com/ZMabc123/")).toEqual({
      ok: false,
      needsResolve: true,
      url: "https://vm.tiktok.com/ZMabc123/",
    });
  });

  it("rejects profile pages", () => {
    expect(parseClipUrl("https://www.tiktok.com/@somepastor").ok).toBe(false);
  });
});

describe("Instagram links", () => {
  it.each([
    "https://www.instagram.com/reel/C9abcDEF123/",
    "https://instagram.com/reels/C9abcDEF123",
    "https://www.instagram.com/p/C9abcDEF123/?igsh=xyz",
    "https://www.instagram.com/somechurch/reel/C9abcDEF123/",
  ])("reads the Reel code from %s", (input) => {
    expect(clip(input)).toEqual({
      platform: "instagram",
      externalId: "C9abcDEF123",
      url: "https://www.instagram.com/reel/C9abcDEF123/",
    });
  });

  it("rejects profile pages", () => {
    expect(parseClipUrl("https://www.instagram.com/somechurch/").ok).toBe(false);
  });
});

describe("helpers", () => {
  it("rejects other sites and empty input", () => {
    expect(parseClipUrl("https://vimeo.com/123").ok).toBe(false);
    expect(parseClipUrl("   ").ok).toBe(false);
  });

  it("builds each platform's embed URL", () => {
    expect(clipEmbedUrl("youtube", "dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(clipEmbedUrl("tiktok", "723")).toBe("https://www.tiktok.com/player/v1/723");
    expect(clipEmbedUrl("instagram", "C9a")).toBe("https://www.instagram.com/reel/C9a/embed");
  });

  it("reads ISO 8601 durations", () => {
    expect(isoDurationSeconds("PT59S")).toBe(59);
    expect(isoDurationSeconds("PT3M")).toBe(180);
    expect(isoDurationSeconds("PT1H2M3S")).toBe(3723);
    expect(isoDurationSeconds("nonsense")).toBeNull();
  });

  it("normalises handles", () => {
    expect(normaliseHandle("@Grace.Church ")).toBe("grace.church");
    expect(normaliseHandle("")).toBeNull();
  });
});
