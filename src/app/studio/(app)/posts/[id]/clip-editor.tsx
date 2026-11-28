"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LocalTime } from "@/components/studio/local-time";
import { buttonPrimary, card, inputClass } from "@/components/studio/ui";
import { clipEmbedUrl, normaliseHandle, type ClipPlatform } from "@/lib/clips/parse";
import { saveClip } from "../actions";

type Clip = { platform: ClipPlatform; externalId: string; url: string; checkedAt: string | null };

const PLATFORM_LABELS: Record<ClipPlatform, string> = {
  youtube: "YouTube",
  tiktok: "TikTok",
  instagram: "Instagram",
};

export function ClipEditor({
  postId,
  channel,
  clip,
}: {
  postId: string;
  channel: { instagramHandle: string | null; tiktokHandle: string | null; youtubeChannelId: string | null };
  clip: Clip | null;
}) {
  const router = useRouter();
  const [link, setLink] = useState(clip?.url ?? "");
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const isInstagram = /instagram\.com/i.test(link);
  const instagramHandle = normaliseHandle(channel.instagramHandle);

  function check() {
    startTransition(async () => {
      const result = await saveClip(postId, link, confirmed);
      setMessage(result.ok ? { ok: true, text: result.message ?? "Saved." } : { ok: false, text: result.error });
      if (result.ok) router.refresh();
    });
  }

  return (
    <section className={`${card} space-y-5`}>
      <h2 className="text-sm font-semibold text-stone-900">Curated clip</h2>
      <p className="text-sm text-stone-600">
        Paste a link to a video from this channel&apos;s own account. We keep only the link and its ID, and show
        it in the platform&apos;s own player.
      </p>
      <ul className="text-xs text-stone-500">
        <li>YouTube channel ID: {channel.youtubeChannelId || "not set"}</li>
        <li>TikTok: {channel.tiktokHandle ? `@${normaliseHandle(channel.tiktokHandle)}` : "not set"}</li>
        <li>Instagram: {instagramHandle ? `@${instagramHandle}` : "not set"}</li>
      </ul>

      <div className="space-y-2">
        <label htmlFor="clip-link" className="block text-sm font-medium text-stone-700">
          Video link
        </label>
        <input
          id="clip-link"
          value={link}
          onChange={(e) => {
            setLink(e.target.value);
            setMessage(null);
          }}
          placeholder="https://www.youtube.com/shorts/… · tiktok.com/@…/video/… · instagram.com/reel/…"
          className={inputClass}
        />
        {isInstagram ? (
          <label className="flex items-start gap-2 text-sm text-stone-800">
            <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            <span>
              I confirm this Reel comes from {instagramHandle ? `@${instagramHandle}` : "this channel's Instagram account"}.
              Instagram does not tell us who posted it.
            </span>
          </label>
        ) : null}
        <button type="button" className={buttonPrimary} disabled={pending || !link.trim()} onClick={check}>
          {pending ? "Checking…" : clip ? "Check and replace" : "Check and save"}
        </button>
      </div>

      {message ? (
        <p role="status" className={`text-sm ${message.ok ? "text-green-700" : "text-red-700"}`}>
          {message.text}
        </p>
      ) : null}

      {clip ? (
        <div className="space-y-2">
          <p className="text-xs text-stone-500">
            {PLATFORM_LABELS[clip.platform]} · checked <LocalTime iso={clip.checkedAt} /> ·{" "}
            <a href={clip.url} target="_blank" rel="noreferrer" className="underline">
              open on {PLATFORM_LABELS[clip.platform]}
            </a>
          </p>
          <iframe
            key={`${clip.platform}-${clip.externalId}`}
            src={clipEmbedUrl(clip.platform, clip.externalId)}
            title={`${PLATFORM_LABELS[clip.platform]} player`}
            className="mx-auto block aspect-[9/16] w-full max-w-[325px] rounded-xl border-0 bg-black"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            loading="lazy"
          />
        </div>
      ) : null}
    </section>
  );
}
