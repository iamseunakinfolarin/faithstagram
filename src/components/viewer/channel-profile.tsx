"use client";

/* eslint-disable @next/next/no-img-element -- grid thumbnails from our bucket and Mux */
import Link from "next/link";
import { useState } from "react";
import type { ChannelProfile } from "@/lib/viewer/data";
import { publicCount } from "@/lib/viewer/order";
import { GridIcon, ReelIcon, OfficialBadge } from "./icons";
import { ChannelAvatar, FollowButton } from "./post-card";
import { useStories } from "./stories";

export function ChannelProfileView({ channel }: { channel: ChannelProfile }) {
  const { ringFor, open } = useStories();
  const [tab, setTab] = useState<"posts" | "reels">("posts");
  const [followers, setFollowers] = useState(channel.followerCount);
  const ring = ringFor(channel.id);
  // Like Instagram: the main grid shows everything, the Reels tab only videos.
  const posts = channel.posts;
  const reels = channel.posts.filter((p) => p.format === "video" || p.format === "clip");
  const shown = tab === "posts" ? posts : reels;
  const followerCount = publicCount(followers);

  return (
    <div>
      <header className="sticky top-[env(safe-area-inset-top)] z-30 border-b border-line/60 bg-night/95 px-4 py-3 backdrop-blur">
        <h1 className="truncate text-lg font-semibold text-ink">@{channel.handle}</h1>
      </header>

      <section className="space-y-3 px-4 py-4">
        <div className="flex items-center gap-5">
          {ring ? (
            <button type="button" onClick={() => open(channel.id)} aria-label={`Watch ${channel.name} Stories`}>
              <ChannelAvatar channel={channel} size={88} ring={ring} />
            </button>
          ) : (
            <ChannelAvatar channel={channel} size={88} />
          )}
          <div className="min-w-0 flex-1 space-y-2">
            <h2 className="font-display text-2xl leading-tight text-ink">
              {channel.verified ? <NameWithBadge name={channel.name} /> : channel.name}
            </h2>
            {channel.unclaimed ? (
              <span
                className="inline-block rounded-full border border-line bg-night-2 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-ink-3"
                title="Set up by Faithstagram from this ministry's public content"
              >
                Unclaimed
              </span>
            ) : null}
            <p className="text-sm text-ink-2">
              {channel.posts.length} posts
              {followerCount !== null ? ` · ${followerCount.toLocaleString()} followers` : ""}
            </p>
          </div>
        </div>
        {channel.kind === "curated" ? (
          <p className="rounded-lg border border-line bg-night-2 px-3 py-2 text-xs text-ink-2">
            Curated, not an official account.
            {channel.contactEmail ? (
              <>
                {" "}
                Contact:{" "}
                <a href={`mailto:${channel.contactEmail}`} className="text-accent-ink underline">
                  {channel.contactEmail}
                </a>
              </>
            ) : null}
          </p>
        ) : null}
        {channel.bio ? <p className="whitespace-pre-line text-sm text-ink">{channel.bio}</p> : null}
        {channel.unclaimed ? (
          <p className="text-xs text-ink-3">
            Is this your ministry?{" "}
            <Link href={`/claim/${channel.handle}`} className="font-semibold text-accent-ink underline">
              Claim it
            </Link>
          </p>
        ) : null}
        <FollowButton
          channelId={channel.id}
          initial={channel.following}
          onChange={(following) => setFollowers((n) => Math.max(0, n + (following ? 1 : -1)))}
        />
      </section>

      <div role="tablist" className="flex border-y border-line/60">
        {(
          [
            ["posts", "Posts", GridIcon],
            ["reels", "Reels", ReelIcon],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`flex flex-1 items-center justify-center gap-2 py-3 text-sm ${
              tab === key ? "border-b-2 border-accent text-ink" : "text-ink-3"
            }`}
          >
            <Icon width={20} height={20} /> {label}
          </button>
        ))}
      </div>

      {shown.length ? (
        <ul className="grid grid-cols-3 gap-0.5">
          {shown.map((p) => (
            <li key={p.id}>
              <Link
                href={`/p/${p.id}`}
                className={`block overflow-hidden bg-night-2 ${tab === "reels" ? "aspect-[9/16]" : "aspect-[4/5]"}`}
              >
                {p.thumbUrl ? (
                  <img src={p.thumbUrl} alt={p.alt} loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center p-2 text-center text-xs text-ink-3">
                    {p.format === "clip" ? "Clip" : "Post"}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-6 py-12 text-center text-sm text-ink-3">No {tab === "posts" ? "posts" : "Reels"} yet.</p>
      )}
    </div>
  );
}

/** Keeps the badge on the same line as the last word of the name. */
function NameWithBadge({ name }: { name: string }) {
  const cut = name.lastIndexOf(" ");
  const head = cut === -1 ? "" : name.slice(0, cut + 1);
  const last = cut === -1 ? name : name.slice(cut + 1);
  return (
    <>
      {head}
      <span className="whitespace-nowrap">
        {last}
        <OfficialBadge size={20} className="ml-1.5 inline-block align-[-0.15em]" />
      </span>
    </>
  );
}
