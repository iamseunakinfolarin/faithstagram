/**
 * Minimal WebVTT handling for the caption editor: editors change the words of
 * each cue, never its timing.
 */
export type VttCue = {
  /** Optional cue identifier line */
  id: string | null;
  /** The timing line, kept exactly as received */
  timing: string;
  text: string;
};

export type VttDocument = { header: string; cues: VttCue[] };

const TIMING = /^\s*(\d{2}:)?\d{2}:\d{2}\.\d{3}\s+-->\s+(\d{2}:)?\d{2}:\d{2}\.\d{3}.*$/;

export function parseVtt(source: string): VttDocument {
  const blocks = source.replace(/\r\n?/g, "\n").trim().split(/\n{2,}/);
  const header = blocks.shift() ?? "WEBVTT";
  if (!header.startsWith("WEBVTT")) throw new Error("This is not a WebVTT caption file.");
  const cues: VttCue[] = [];
  for (const block of blocks) {
    const lines = block.split("\n");
    const timingIndex = lines.findIndex((line) => TIMING.test(line));
    if (timingIndex < 0) continue; // NOTE, STYLE and REGION blocks are dropped
    cues.push({
      id: timingIndex > 0 ? lines.slice(0, timingIndex).join(" ") : null,
      timing: lines[timingIndex].trim(),
      text: lines.slice(timingIndex + 1).join("\n"),
    });
  }
  return { header: header.split("\n")[0], cues };
}

export function buildVtt(doc: VttDocument): string {
  const body = doc.cues
    .map((cue) => [cue.id, cue.timing, cue.text.trim() || " "].filter((part) => part !== null).join("\n"))
    .join("\n\n");
  return `${doc.header}\n\n${body}\n`;
}

/** Replace cue texts, keeping every timing exactly as it was. */
export function applyCueTexts(doc: VttDocument, texts: string[]): VttDocument {
  if (texts.length !== doc.cues.length) throw new Error("Caption cue count changed.");
  return {
    header: doc.header,
    cues: doc.cues.map((cue, i) => ({ ...cue, text: texts[i].replace(/-->/g, "→") })),
  };
}
