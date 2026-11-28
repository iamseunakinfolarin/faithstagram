export type ClipPlatform = "youtube" | "tiktok" | "instagram";

export type ParsedClip = {
  platform: ClipPlatform;
  externalId: string;
  /** Canonical link stored on the post. */
  url: string;
  /** TikTok only: the handle in the link, without "@". */
  handle?: string;
};

export type ClipParseResult =
  | { ok: true; clip: ParsedClip }
  /** A TikTok short link (vm.tiktok.com/…) that must be resolved first. */
  | { ok: false; needsResolve: true; url: string }
  | { ok: false; needsResolve?: false; error: string };

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const INSTAGRAM_CODE = /^[A-Za-z0-9_-]{5,40}$/;

function toUrl(input: string): URL | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    return new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
}

function host(url: URL): string {
  return url.hostname.toLowerCase().replace(/^(www\.|m\.|mobile\.)/, "");
}

export function parseYouTube(url: URL): string | null {
  const h = host(url);
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | null = null;
  if (h === "youtu.be") {
    id = parts[0] ?? null;
  } else if (h === "youtube.com" || h === "music.youtube.com" || h === "youtube-nocookie.com") {
    if (parts[0] === "watch") id = url.searchParams.get("v");
    else if (["shorts", "embed", "live", "v"].includes(parts[0] ?? "")) id = parts[1] ?? null;
  }
  return id && YOUTUBE_ID.test(id) ? id : null;
}

export function parseTikTok(url: URL): { id: string; handle: string | null } | "short" | null {
  const h = host(url);
  if (h === "vm.tiktok.com" || h === "vt.tiktok.com" || (h === "tiktok.com" && url.pathname.startsWith("/t/"))) {
    return "short";
  }
  if (h !== "tiktok.com") return null;
  const match = url.pathname.match(/^\/@([A-Za-z0-9._]{1,40})\/video\/(\d{8,25})\/?$/);
  if (match) return { handle: match[1].toLowerCase(), id: match[2] };
  const embed = url.pathname.match(/^\/(?:embed(?:\/v2)?|player\/v1)\/(\d{8,25})\/?$/);
  if (embed) return { handle: null, id: embed[1] };
  return null;
}

export function parseInstagram(url: URL): string | null {
  const h = host(url);
  if (h !== "instagram.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  // /reel/CODE, /reels/CODE, /p/CODE, or /{user}/reel/CODE
  const index = parts.findIndex((p) => p === "reel" || p === "reels" || p === "p");
  const code = index >= 0 ? parts[index + 1] : undefined;
  return code && INSTAGRAM_CODE.test(code) ? code : null;
}

export function parseClipUrl(input: string): ClipParseResult {
  const url = toUrl(input);
  if (!url) return { ok: false, error: "Paste a full link to a YouTube, TikTok or Instagram video." };

  const youtube = parseYouTube(url);
  if (youtube) {
    return {
      ok: true,
      clip: { platform: "youtube", externalId: youtube, url: `https://www.youtube.com/shorts/${youtube}` },
    };
  }

  const tiktok = parseTikTok(url);
  if (tiktok === "short") return { ok: false, needsResolve: true, url: url.toString() };
  if (tiktok) {
    if (!tiktok.handle) {
      return { ok: false, error: "Paste the TikTok link that includes the @handle, from the Share menu." };
    }
    return {
      ok: true,
      clip: {
        platform: "tiktok",
        externalId: tiktok.id,
        handle: tiktok.handle,
        url: `https://www.tiktok.com/@${tiktok.handle}/video/${tiktok.id}`,
      },
    };
  }

  const instagram = parseInstagram(url);
  if (instagram) {
    return {
      ok: true,
      clip: { platform: "instagram", externalId: instagram, url: `https://www.instagram.com/reel/${instagram}/` },
    };
  }

  return { ok: false, error: "That link is not a YouTube, TikTok or Instagram video we can read." };
}

/** The platform's own embedded player for a stored clip. */
export function clipEmbedUrl(platform: ClipPlatform, externalId: string): string {
  switch (platform) {
    case "youtube":
      return `https://www.youtube-nocookie.com/embed/${externalId}`;
    case "tiktok":
      return `https://www.tiktok.com/player/v1/${externalId}`;
    case "instagram":
      return `https://www.instagram.com/reel/${externalId}/embed`;
  }
}

/** Seconds in an ISO 8601 duration such as "PT1M5S". */
export function isoDurationSeconds(value: string): number | null {
  const match = value.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/);
  if (!match) return null;
  const [, d, h, m, s] = match;
  return Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0);
}

export function normaliseHandle(handle: string | null | undefined): string | null {
  const h = handle?.trim().replace(/^@/, "").toLowerCase();
  return h ? h : null;
}
