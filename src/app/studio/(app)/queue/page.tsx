/* eslint-disable @next/next/no-img-element -- small storage thumbnails */
import Link from "next/link";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { mediaThumb } from "@/lib/media";
import { createClient } from "@/lib/supabase/server";
import { LocalTime } from "@/components/studio/local-time";
import { buttonPrimary, FORMAT_LABELS, STATUS_STYLES } from "@/components/studio/ui";
import { isEmptyDraft, isReadyReel } from "@/lib/studio/drafts";
import { EmptyDraftsButton } from "./empty-drafts-button";
import { PublishReadyButton } from "./publish-ready-button";
import { QueueActions } from "./queue-actions";

const TABS = [
  { key: "drafts", status: "draft", label: "Drafts" },
  { key: "scheduled", status: "scheduled", label: "Scheduled" },
  { key: "published", status: "published", label: "Published" },
  { key: "archived", status: "archived", label: "Archived" },
] as const;

export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; channel?: string }>;
}) {
  const staff = await requireStaff();
  const params = await searchParams;
  const tab = TABS.find((t) => t.key === params.tab) ?? TABS[0];
  const channelId = z.uuid().safeParse(params.channel).success ? params.channel! : null;

  const supabase = await createClient();
  // Live posts are public, so limit the queue to this person's own workspaces.
  const { data: channels } = await supabase
    .from("channels")
    .select("id, name")
    .in("workspace_id", staff.memberships.map((m) => m.workspaceId))
    .order("name");
  const memberChannelIds = (channels ?? []).map((c) => c.id);

  let query = supabase
    .from("posts")
    .select(
      "id, format, status, caption, card, clip_url, publish_at, updated_at, show_in_feed, clip_platform, channels ( name ), post_media ( kind, position, thumb_path, storage_path, provider_asset_id, provider_playback_id, status, created_at )",
    )
    .eq("status", tab.status)
    .in("channel_id", memberChannelIds.length ? memberChannelIds : ["00000000-0000-0000-0000-000000000000"])
    .limit(100);
  if (channelId) query = query.eq("channel_id", channelId);
  query =
    tab.status === "scheduled"
      ? query.order("publish_at", { ascending: true })
      : tab.status === "published"
        ? query.order("publish_at", { ascending: false })
        : query.order("updated_at", { ascending: false });
  const { data: posts, error } = await query;

  const readyCount = tab.status === "draft" ? (posts ?? []).filter((p) => isReadyReel(p)).length : 0;
  const emptyCount = tab.status === "draft" ? (posts ?? []).filter((p) => isEmptyDraft(p)).length : 0;
  const href = (t: string, c: string | null) => `/studio/queue?tab=${t}${c ? `&channel=${c}` : ""}`;

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-stone-900">Queue</h1>
        <Link href="/studio/posts/new" className={buttonPrimary}>
          New post
        </Link>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Post status" className="flex gap-1 rounded-xl bg-stone-100 p-1">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={href(t.key, channelId)}
              aria-current={t.key === tab.key ? "page" : undefined}
              className={`rounded-lg px-3 py-1.5 text-sm ${
                t.key === tab.key ? "bg-white font-medium text-stone-900 shadow-sm" : "text-stone-600 hover:text-stone-900"
              }`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <form action="/studio/queue" className="flex items-center gap-2 text-sm">
          <input type="hidden" name="tab" value={tab.key} />
          <label htmlFor="channel" className="text-stone-600">
            Channel
          </label>
          <select
            id="channel"
            name="channel"
            defaultValue={channelId ?? ""}
            className="rounded-lg border border-stone-300 bg-white px-2 py-1.5"
          >
            <option value="">All channels</option>
            {(channels ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button type="submit" className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 hover:bg-stone-50">
            Filter
          </button>
        </form>
      </div>

      {error ? <p className="mt-6 text-sm text-red-700">Could not load posts: {error.message}</p> : null}

      {tab.status === "draft" ? (
        <div className="mt-4 flex flex-wrap items-start gap-4">
          <PublishReadyButton count={readyCount} channelId={channelId} />
          <EmptyDraftsButton count={emptyCount} channelId={channelId} />
        </div>
      ) : null}

      <ul className="mt-6 divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {(posts ?? []).map((post) => {
          const first = [...(post.post_media ?? [])].sort((a, b) => a.position - b.position)[0];
          const thumb = mediaThumb(first ?? null);
          return (
            <li key={post.id} className="flex flex-wrap items-center gap-4 px-4 py-3">
              <Link href={`/studio/posts/${post.id}`} className="flex min-w-0 flex-1 items-center gap-4">
                <div className="h-16 w-14 shrink-0 overflow-hidden rounded-lg bg-stone-100">
                  {thumb ? <img src={thumb} alt="" className="h-full w-full object-cover" /> : null}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-medium text-stone-900">
                    {post.caption?.split("\n")[0] || `${FORMAT_LABELS[post.format]} without a caption`}
                  </p>
                  <p className="text-sm text-stone-500">
                    {FORMAT_LABELS[post.format]}
                    {post.clip_platform ? ` · ${post.clip_platform}` : ""} · {post.channels?.name}
                    {!post.show_in_feed ? " · Story only" : ""}
                  </p>
                  <p className="text-xs text-stone-500">
                    {post.status === "scheduled" ? "Goes live " : post.status === "published" ? "Live since " : "Edited "}
                    <LocalTime iso={post.status === "scheduled" || post.status === "published" ? post.publish_at : post.updated_at} />
                  </p>
                </div>
              </Link>
              <span className={`rounded-full px-2 py-1 text-xs capitalize ${STATUS_STYLES[post.status]}`}>
                {post.status}
              </span>
              <QueueActions postId={post.id} status={post.status} publishAt={post.publish_at} />
            </li>
          );
        })}
        {posts && posts.length === 0 ? (
          <li className="px-4 py-8 text-center text-stone-500">No {tab.label.toLowerCase()} posts.</li>
        ) : null}
      </ul>
    </div>
  );
}
