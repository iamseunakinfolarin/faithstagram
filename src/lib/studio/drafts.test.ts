import { describe, expect, it } from "vitest";
import { isEmptyDraft, uploadStalled, type DraftLike } from "./drafts";

const now = Date.parse("2026-11-29T12:00:00Z");
const old = "2026-11-29T10:00:00Z";
const base: DraftLike = { status: "draft", caption: null, card: null, clip_url: null, updated_at: old, post_media: [] };

describe("isEmptyDraft", () => {
  it("finds a draft with nothing in it", () => {
    expect(isEmptyDraft(base, now)).toBe(true);
    expect(isEmptyDraft({ ...base, caption: "   " }, now)).toBe(true);
  });
  it("counts an upload that never reached Mux as empty", () => {
    expect(isEmptyDraft({ ...base, post_media: [{ storage_path: null, provider_asset_id: null }] }, now)).toBe(true);
  });
  it("keeps drafts with any content", () => {
    expect(isEmptyDraft({ ...base, caption: "Grace" }, now)).toBe(false);
    expect(isEmptyDraft({ ...base, card: { template: "verse" } }, now)).toBe(false);
    expect(isEmptyDraft({ ...base, clip_url: "https://youtu.be/x" }, now)).toBe(false);
    expect(isEmptyDraft({ ...base, post_media: [{ storage_path: "a/b.webp", provider_asset_id: null }] }, now)).toBe(false);
    expect(isEmptyDraft({ ...base, post_media: [{ storage_path: null, provider_asset_id: "mux123" }] }, now)).toBe(false);
  });
  it("keeps drafts edited in the last 10 minutes", () => {
    expect(isEmptyDraft({ ...base, updated_at: "2026-11-29T11:55:00Z" }, now)).toBe(false);
  });
  it("keeps a draft whose upload started in the last 2 hours", () => {
    const sending = { storage_path: null, provider_asset_id: null, status: "pending", created_at: "2026-11-29T11:00:00Z" };
    expect(isEmptyDraft({ ...base, post_media: [sending] }, now)).toBe(false);
    const stale = { ...sending, created_at: "2026-11-29T09:00:00Z" };
    expect(isEmptyDraft({ ...base, post_media: [stale] }, now)).toBe(true);
  });
  it("only applies to drafts", () => {
    expect(isEmptyDraft({ ...base, status: "published" }, now)).toBe(false);
  });
});

describe("uploadStalled", () => {
  const m = { status: "pending", provider_asset_id: null, created_at: "2026-11-29T10:30:00Z" };
  it("is stalled when Mux never got the file after an hour", () => {
    expect(uploadStalled(m, now)).toBe(true);
  });
  it("is not stalled while recent, once Mux has it, or once processed", () => {
    expect(uploadStalled({ ...m, created_at: "2026-11-29T11:30:00Z" }, now)).toBe(false);
    expect(uploadStalled({ ...m, provider_asset_id: "mux1" }, now)).toBe(false);
    expect(uploadStalled({ ...m, status: "ready" }, now)).toBe(false);
  });
});
