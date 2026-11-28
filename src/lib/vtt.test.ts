import { describe, expect, it } from "vitest";
import { applyCueTexts, buildVtt, parseVtt } from "./vtt";

const SAMPLE = `WEBVTT

1
00:00:00.000 --> 00:00:02.500
Be strong and corageous.

00:00:02.500 --> 00:00:05.000 line:90%
Do not be afraid;
do not be dismayed.
`;

describe("VTT", () => {
  it("parses cues and keeps timings", () => {
    const doc = parseVtt(SAMPLE);
    expect(doc.cues).toHaveLength(2);
    expect(doc.cues[0]).toEqual({ id: "1", timing: "00:00:00.000 --> 00:00:02.500", text: "Be strong and corageous." });
    expect(doc.cues[1].timing).toBe("00:00:02.500 --> 00:00:05.000 line:90%");
  });

  it("changes words but never timings", () => {
    const doc = parseVtt(SAMPLE);
    const fixed = applyCueTexts(doc, ["Be strong and courageous.", doc.cues[1].text]);
    const out = buildVtt(fixed);
    expect(out).toContain("Be strong and courageous.");
    expect(out).toContain("00:00:00.000 --> 00:00:02.500");
    expect(parseVtt(out).cues.map((c) => c.timing)).toEqual(doc.cues.map((c) => c.timing));
  });

  it("refuses a different number of cues and strips cue arrows from text", () => {
    const doc = parseVtt(SAMPLE);
    expect(() => applyCueTexts(doc, ["one"])).toThrow();
    expect(applyCueTexts(doc, ["a --> b", "c"]).cues[0].text).toBe("a → b");
  });

  it("rejects files that are not WebVTT", () => {
    expect(() => parseVtt("hello")).toThrow();
  });
});
