import { uploadStalled } from "@/lib/studio/drafts";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { cardSchema } from "@/lib/cards/templates";
import { mediaThumb, mediaUrl } from "@/lib/media";
import { createClient } from "@/lib/supabase/server";
import { FORMAT_LABELS, STATUS_STYLES } from "@/components/studio/ui";
import { LocalTime } from "@/components/studio/local-time";
import { CardDesigner } from "./card-designer";
import { ClipEditor } from "./clip-editor";
import { DetailsForm } from "./details-form";
import { ImageManager } from "./image-manager";
import { PublishPanel } from "./publish-panel";
import { ReelEditor } from "./reel-editor";

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: post } = await supabase
    .from("posts")
    .select(
      "*, channels ( id, name, handle, kind, youtube_channel_id, tiktok_handle, instagram_handle ), post_media ( * ), post_topics ( topic_id )",
    )
    .eq("id", id)
    .maybeSingle();
  if (!post || !post.channels) notFound();

  const [{ data: topics }, { data: readiness }] = await Promise.all([
    supabase.from("topics").select("id, name").order("position"),
    supabase.rpc("post_readiness", { p_post_id: id }),
  ]);

  const media = [...(post.post_media ?? [])].sort((a, b) => a.position - b.position);
  const channel = post.channels;
  const savedCard = cardSchema.safeParse(post.card);

  return (
    <div className="max-w-5xl">
      <Link href="/studio/queue" className="text-sm text-stone-500 hover:text-stone-900">
        ← Queue
      </Link>
      <div className="mb-6 mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold text-stone-900">
          {FORMAT_LABELS[post.format]} for {channel.name}
        </h1>
        <span className={`rounded-full px-2 py-1 text-xs font-medium capitalize ${STATUS_STYLES[post.status]}`}>
          {post.status}
        </span>
        {post.publish_at && post.status !== "draft" ? (
          <span className="text-sm text-stone-500">
            {post.status === "scheduled" ? "Goes live " : "Live since "}
            <LocalTime iso={post.publish_at} />
          </span>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          {post.format === "photo" || post.format === "carousel" ? (
            <ImageManager
              postId={post.id}
              channelId={post.channel_id}
              format={post.format}
              media={media
                .filter((m) => m.kind === "image")
                .map((m) => ({
                  id: m.id,
                  position: m.position,
                  width: m.width,
                  height: m.height,
                  altText: m.alt_text ?? "",
                  thumbUrl: mediaThumb(m),
                  fullUrl: mediaUrl(m.storage_path),
                  updatedKey: `${m.id}-${m.storage_path}`,
                }))}
            />
          ) : null}

          {post.format === "card" ? (
            <CardDesigner
              postId={post.id}
              channelId={post.channel_id}
              initialCard={savedCard.success ? savedCard.data : null}
              savedImageUrl={mediaUrl(media[0]?.storage_path)}
            />
          ) : null}

          {post.format === "video" ? (
            <ReelEditor
              postId={post.id}
              status={post.status}
              media={
                media[0]
                  ? {
                      id: media[0].id,
                      status: media[0].status,
                      playbackId: media[0].provider_playback_id,
                      duration: media[0].duration_seconds,
                      width: media[0].width,
                      height: media[0].height,
                      captionTrackId: media[0].caption_track_id,
                      captionsNotNeeded: media[0].captions_not_needed,
                      // Mux never received the file: no asset an hour after the upload was prepared.
                      stalled: uploadStalled(media[0]),
                    }
                  : null
              }
            />
          ) : null}

          {post.format === "clip" ? (
            <ClipEditor
              postId={post.id}
              channel={{
                instagramHandle: channel.instagram_handle,
                tiktokHandle: channel.tiktok_handle,
                youtubeChannelId: channel.youtube_channel_id,
              }}
              clip={
                post.clip_platform && post.clip_external_id && post.clip_url
                  ? {
                      platform: post.clip_platform,
                      externalId: post.clip_external_id,
                      url: post.clip_url,
                      checkedAt: post.clip_checked_at,
                    }
                  : null
              }
            />
          ) : null}

          <DetailsForm
            postId={post.id}
            topics={topics ?? []}
            initial={{
              caption: post.caption ?? "",
              topicIds: (post.post_topics ?? []).map((t) => t.topic_id),
              showInFeed: post.show_in_feed,
              inStoryLoop: post.in_story_loop,
            }}
            allowLoop={post.format !== "clip"}
          />
        </div>

        <PublishPanel
          postId={post.id}
          status={post.status}
          publishAt={post.publish_at}
          problems={readiness ?? []}
        />
      </div>
    </div>
  );
}
