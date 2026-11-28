import { requireStaff } from "@/lib/auth";
import { mediaThumb } from "@/lib/media";
import { createClient } from "@/lib/supabase/server";
import { StoriesBoard, type BoardChannel } from "./stories-board";

function utcDay(offset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

export default async function StoriesPage() {
  const staff = await requireStaff();
  const supabase = await createClient();
  const workspaceIds = staff.memberships.map((m) => m.workspaceId);

  const { data: channels } = await supabase
    .from("channels")
    .select("id, name, handle, stories_per_day, status")
    .eq("kind", "original")
    .in("workspace_id", workspaceIds)
    .order("name");
  const channelIds = (channels ?? []).map((c) => c.id);

  // Wide enough to cover "today" and "tomorrow" in any time zone.
  const [{ data: stories }, { data: posts }] = await Promise.all([
    supabase
      .from("stories")
      .select(
        "id, channel_id, story_date, position, source, view_count, post_id, posts!stories_post_fkey ( format, caption ), post_media!stories_media_fkey ( kind, thumb_path, storage_path, provider_playback_id )",
      )
      .in("channel_id", channelIds.length ? channelIds : ["00000000-0000-0000-0000-000000000000"])
      .gte("story_date", utcDay(-1))
      .lte("story_date", utcDay(2))
      .is("removed_at", null)
      .order("position"),
    supabase
      .from("posts")
      .select("id, channel_id, format, caption, publish_at, show_in_feed, post_media ( kind, position, thumb_path, storage_path, provider_playback_id )")
      .in("channel_id", channelIds.length ? channelIds : ["00000000-0000-0000-0000-000000000000"])
      .eq("status", "published")
      .lte("publish_at", new Date().toISOString())
      .neq("format", "clip")
      .order("publish_at", { ascending: false })
      .limit(500),
  ]);

  const board: BoardChannel[] = (channels ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    handle: c.handle,
    hidden: c.status === "hidden",
    storiesPerDay: c.stories_per_day,
    stories: (stories ?? [])
      .filter((s) => s.channel_id === c.id)
      .map((s) => ({
        id: s.id,
        date: s.story_date,
        position: s.position,
        source: s.source,
        views: s.view_count,
        format: s.posts?.format ?? null,
        caption: s.posts?.caption ?? null,
        thumb: mediaThumb(s.post_media ?? null),
      })),
    posts: (posts ?? [])
      .filter((p) => p.channel_id === c.id)
      .map((p) => {
        const first = [...(p.post_media ?? [])].sort((a, b) => a.position - b.position)[0];
        return {
          id: p.id,
          format: p.format,
          caption: p.caption,
          storyOnly: !p.show_in_feed,
          thumb: mediaThumb(first ?? null),
        };
      }),
  }));

  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-semibold text-stone-900">Stories</h1>
      <p className="mt-1 text-sm text-stone-500">
        The daily loop fills each Original&apos;s Stories from its own posts, two days ahead. Removing a Story leaves
        its slot empty.
      </p>
      <StoriesBoard channels={board} />
    </div>
  );
}
