import "server-only";
import { isoDurationSeconds, normaliseHandle, parseClipUrl, type ParsedClip } from "./parse";

export type ClipChannel = {
  youtube_channel_id: string | null;
  tiktok_handle: string | null;
  instagram_handle: string | null;
};

export type VerifyResult = { ok: true; clip: ParsedClip; note?: string } | { ok: false; error: string };

const MAX_SECONDS = 180;

async function fetchJson(url: string): Promise<{ status: number; body: unknown }> {
  const res = await fetch(url, { headers: { accept: "application/json" }, cache: "no-store" });
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status, body };
}

async function verifyYouTube(clip: ParsedClip, channel: ClipChannel): Promise<VerifyResult> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return { ok: false, error: "YOUTUBE_API_KEY is not set, so YouTube links cannot be checked." };
  if (!channel.youtube_channel_id) {
    return { ok: false, error: "Add this channel's YouTube channel ID on the Channels screen first." };
  }
  const api = new URL("https://www.googleapis.com/youtube/v3/videos");
  api.searchParams.set("part", "snippet,status,contentDetails");
  api.searchParams.set("id", clip.externalId);
  api.searchParams.set("key", key);
  const { status, body } = await fetchJson(api.toString());
  if (status !== 200) return { ok: false, error: `YouTube did not answer the check (status ${status}).` };
  const item = (body as { items?: Array<Record<string, Record<string, unknown>>> })?.items?.[0];
  if (!item) return { ok: false, error: "That YouTube video does not exist or is not public." };
  if (item.status?.privacyStatus !== "public") return { ok: false, error: "That YouTube video is not public." };
  if (item.status?.embeddable !== true) return { ok: false, error: "That YouTube video does not allow embedding." };
  const seconds = isoDurationSeconds(String(item.contentDetails?.duration ?? ""));
  if (seconds === null || seconds > MAX_SECONDS) {
    return { ok: false, error: "Clips must be 3 minutes or shorter." };
  }
  if (item.snippet?.channelId !== channel.youtube_channel_id.trim()) {
    return { ok: false, error: "That video is not from this channel's YouTube account." };
  }
  return { ok: true, clip };
}

async function verifyTikTok(clip: ParsedClip, channel: ClipChannel): Promise<VerifyResult> {
  const expected = normaliseHandle(channel.tiktok_handle);
  if (!expected) return { ok: false, error: "Add this channel's TikTok handle on the Channels screen first." };
  const { status, body } = await fetchJson(
    `https://www.tiktok.com/oembed?url=${encodeURIComponent(clip.url)}`,
  );
  if (status !== 200 || !body) return { ok: false, error: "TikTok could not find that video, or it is private." };
  const authorUrl = String((body as { author_url?: string }).author_url ?? "");
  const handle = normaliseHandle(authorUrl.match(/@([A-Za-z0-9._]+)/)?.[1]);
  if (handle !== expected) {
    return { ok: false, error: `That video is from @${handle ?? "unknown"}, not @${expected}.` };
  }
  return { ok: true, clip };
}

async function verifyInstagram(clip: ParsedClip, channel: ClipChannel, confirmed: boolean): Promise<VerifyResult> {
  if (!normaliseHandle(channel.instagram_handle)) {
    return { ok: false, error: "Add this channel's Instagram handle on the Channels screen first." };
  }
  if (!confirmed) {
    return { ok: false, error: `Tick the box to confirm this Reel comes from @${normaliseHandle(channel.instagram_handle)}.` };
  }
  // Instagram's oEmbed returns no author; Meta often refuses requests without a
  // token, so a refusal is not treated as a failure (the editor's tick stands).
  const { status } = await fetchJson(
    `https://graph.facebook.com/v25.0/instagram_oembed?url=${encodeURIComponent(clip.url)}`,
  ).catch(() => ({ status: 0 }));
  if (status === 404) return { ok: false, error: "Instagram could not find that Reel." };
  return {
    ok: true,
    clip,
    note: status === 200 ? undefined : "Instagram did not confirm the Reel; saved on your confirmation.",
  };
}

/** Follows a TikTok short link to the full video link. */
async function resolveShortLink(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { method: "HEAD", redirect: "follow", cache: "no-store" });
    return res.url || null;
  } catch {
    return null;
  }
}

export async function verifyClip(
  input: string,
  channel: ClipChannel,
  options: { instagramConfirmed: boolean },
): Promise<VerifyResult> {
  let parsed = parseClipUrl(input);
  if (!parsed.ok && parsed.needsResolve) {
    const resolved = await resolveShortLink(parsed.url);
    parsed = resolved ? parseClipUrl(resolved) : { ok: false, error: "That TikTok short link did not open." };
  }
  if (!parsed.ok) return { ok: false, error: "error" in parsed ? parsed.error : "That link could not be read." };

  try {
    switch (parsed.clip.platform) {
      case "youtube":
        return await verifyYouTube(parsed.clip, channel);
      case "tiktok":
        return await verifyTikTok(parsed.clip, channel);
      case "instagram":
        return await verifyInstagram(parsed.clip, channel, options.instagramConfirmed);
    }
  } catch {
    return { ok: false, error: "The platform could not be reached. Try again in a moment." };
  }
}
