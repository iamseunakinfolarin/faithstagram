"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { renderCardWebp } from "@/lib/cards/render";
import { cardAltText, cardProblem, cardSchema, type CardData } from "@/lib/cards/templates";
import { verifyClip } from "@/lib/clips/verify";
import { imagePaths } from "@/lib/media";
import { muxClient } from "@/lib/mux";
import { parseReference } from "@/lib/scripture/parse";
import { createClient } from "@/lib/supabase/server";
import { applyCueTexts, buildVtt, parseVtt } from "@/lib/vtt";
import type { Database } from "@/lib/database.types";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

type Format = Database["public"]["Enums"]["post_format"];

const uuid = z.uuid();

function fail(error: unknown, fallback = "Something went wrong."): ActionResult {
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return { ok: false, error: error.message };
  }
  return { ok: false, error: fallback };
}

function touch(postId?: string) {
  revalidatePath("/studio/queue");
  revalidatePath("/studio/stories");
  if (postId) revalidatePath(`/studio/posts/${postId}`);
}

async function loadPost(postId: string) {
  if (!uuid.safeParse(postId).success) throw new Error("Unknown post.");
  const supabase = await createClient();
  const { data: post, error } = await supabase
    .from("posts")
    .select("*, channels ( id, name, kind, youtube_channel_id, tiktok_handle, instagram_handle )")
    .eq("id", postId)
    .maybeSingle();
  if (error) throw error;
  if (!post || !post.channels) throw new Error("That post does not exist or you cannot edit it.");
  return { supabase, post, channel: post.channels };
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------
export async function createPost(formData: FormData): Promise<void> {
  await requireStaff();
  const parsed = z
    .object({
      format: z.enum(["photo", "carousel", "card", "video", "clip"]),
      channel_id: z.uuid(),
    })
    .safeParse({ format: formData.get("format"), channel_id: formData.get("channel_id") });
  if (!parsed.success) redirect("/studio/posts/new?error=choose");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("posts")
    .insert({ format: parsed.data.format as Format, channel_id: parsed.data.channel_id, status: "draft" })
    .select("id")
    .single();
  if (error || !data) redirect(`/studio/posts/new?error=${encodeURIComponent(error?.message ?? "create")}`);
  touch();
  redirect(`/studio/posts/${data.id}`);
}

// ---------------------------------------------------------------------------
// Details shared by every format
// ---------------------------------------------------------------------------
const detailsSchema = z.object({
  caption: z.string().max(2200, "Captions can be up to 2,200 characters."),
  topicIds: z.array(z.uuid()).max(9),
  showInFeed: z.boolean(),
  inStoryLoop: z.boolean(),
});

export async function saveDetails(postId: string, input: z.input<typeof detailsSchema>): Promise<ActionResult> {
  await requireStaff();
  const parsed = detailsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details." };
  try {
    const { supabase } = await loadPost(postId);
    const { error } = await supabase
      .from("posts")
      .update({
        caption: parsed.data.caption.trim() || null,
        show_in_feed: parsed.data.showInFeed,
        in_story_loop: parsed.data.inStoryLoop,
      })
      .eq("id", postId);
    if (error) return fail(error);

    const { error: delError } = await supabase.from("post_topics").delete().eq("post_id", postId);
    if (delError) return fail(delError);
    if (parsed.data.topicIds.length > 0) {
      const { error: insError } = await supabase
        .from("post_topics")
        .insert(parsed.data.topicIds.map((topic_id) => ({ post_id: postId, topic_id })));
      if (insError) return fail(insError);
    }
    touch(postId);
    return { ok: true, message: "Saved." };
  } catch (error) {
    return fail(error);
  }
}

// ---------------------------------------------------------------------------
// Status: draft, publish now, schedule, unpublish, delete
// ---------------------------------------------------------------------------
export async function setStatus(
  postId: string,
  action: "draft" | "publish" | "schedule" | "unpublish",
  publishAtIso?: string,
): Promise<ActionResult> {
  await requireStaff();
  try {
    const { supabase, post } = await loadPost(postId);
    let update: Database["public"]["Tables"]["posts"]["Update"];
    switch (action) {
      case "draft":
        update = { status: "draft" };
        break;
      case "publish":
        update = { status: "published", publish_at: new Date().toISOString() };
        break;
      case "schedule": {
        const when = publishAtIso ? new Date(publishAtIso) : null;
        if (!when || Number.isNaN(when.getTime())) return { ok: false, error: "Choose a date and time." };
        if (when.getTime() < Date.now() + 30_000) {
          return { ok: false, error: "Choose a time in the future, or publish now." };
        }
        update = { status: "scheduled", publish_at: when.toISOString() };
        break;
      }
      case "unpublish":
        if (post.status !== "published" && post.status !== "scheduled") {
          return { ok: false, error: "Only live or scheduled posts can be unpublished." };
        }
        update = { status: "archived" };
        break;
    }
    const { error } = await supabase.from("posts").update(update).eq("id", postId);
    if (error) return fail(error);
    touch(postId);
    const messages = {
      draft: "Saved as a draft.",
      publish: "Published.",
      schedule: "Scheduled.",
      unpublish: "Unpublished. The post is now archived.",
    };
    return { ok: true, message: messages[action] };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteDraft(postId: string): Promise<ActionResult> {
  await requireStaff();
  try {
    const { supabase, post } = await loadPost(postId);
    if (post.status !== "draft") return { ok: false, error: "Only drafts can be deleted. Unpublish live posts instead." };

    const { data: media } = await supabase
      .from("post_media")
      .select("kind, storage_path, thumb_path, provider_asset_id")
      .eq("post_id", postId);

    const { error } = await supabase.from("posts").delete().eq("id", postId);
    if (error) return fail(error);

    const paths = (media ?? []).flatMap((m) => [m.storage_path, m.thumb_path]).filter((p): p is string => !!p);
    if (paths.length) await supabase.storage.from("media").remove(paths);
    for (const m of media ?? []) {
      if (m.kind === "video" && m.provider_asset_id) {
        await muxClient().video.assets.delete(m.provider_asset_id).catch(() => undefined);
      }
    }
    touch();
    return { ok: true, message: "Draft deleted." };
  } catch (error) {
    return fail(error);
  }
}

// ---------------------------------------------------------------------------
// Photos and carousels
// ---------------------------------------------------------------------------
const imageSchema = z.object({
  position: z.number().int().min(0).max(9),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  altText: z.string().trim().max(1000),
});

/** Records an image the browser has already uploaded to its storage paths. */
export async function registerImage(postId: string, input: z.input<typeof imageSchema>): Promise<ActionResult> {
  await requireStaff();
  const parsed = imageSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That image could not be saved." };
  try {
    const { supabase, post } = await loadPost(postId);
    if (post.format !== "photo" && post.format !== "carousel") return { ok: false, error: "This post has no images." };
    const paths = imagePaths(post.channel_id, postId, parsed.data.position);
    const { error } = await supabase.from("post_media").upsert(
      {
        post_id: postId,
        position: parsed.data.position,
        kind: "image",
        storage_path: paths.full,
        thumb_path: paths.thumb,
        width: parsed.data.width,
        height: parsed.data.height,
        alt_text: parsed.data.altText || null,
        status: "ready",
      },
      { onConflict: "post_id,position" },
    );
    if (error) return fail(error);
    touch(postId);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function updateAltText(mediaId: string, altText: string): Promise<ActionResult> {
  await requireStaff();
  if (!uuid.safeParse(mediaId).success) return { ok: false, error: "Unknown image." };
  if (altText.length > 1000) return { ok: false, error: "Alt text can be up to 1,000 characters." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("post_media")
    .update({ alt_text: altText.trim() || null })
    .eq("id", mediaId)
    .select("post_id");
  if (error) return fail(error);
  if (!data?.length) return { ok: false, error: "That image was not found." };
  touch(data[0].post_id);
  return { ok: true, message: "Alt text saved." };
}

export async function removeImage(mediaId: string): Promise<ActionResult> {
  await requireStaff();
  if (!uuid.safeParse(mediaId).success) return { ok: false, error: "Unknown image." };
  const supabase = await createClient();
  const { data: media } = await supabase
    .from("post_media")
    .select("post_id, storage_path, thumb_path")
    .eq("id", mediaId)
    .maybeSingle();
  if (!media) return { ok: false, error: "That image was not found." };
  const { error } = await supabase.from("post_media").delete().eq("id", mediaId);
  if (error) return fail(error);
  const paths = [media.storage_path, media.thumb_path].filter((p): p is string => !!p);
  if (paths.length) await supabase.storage.from("media").remove(paths);
  touch(media.post_id);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------
export async function lookupScripture(
  reference: string,
): Promise<{ ok: true; display: string; text: string } | { ok: false; error: string }> {
  await requireStaff();
  const parsed = parseReference(reference);
  if (!parsed.ok) return parsed;
  const { book, chapter, verseStart, verseEnd, display } = parsed.ref;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("scripture")
    .select("verse, text")
    .eq("book", book)
    .eq("chapter", chapter)
    .gte("verse", verseStart)
    .lte("verse", verseEnd)
    .order("verse");
  if (error) return { ok: false, error: error.message };
  if (!data?.length) return { ok: false, error: `${display} is not in the Berean Standard Bible.` };
  if (data.length !== verseEnd - verseStart + 1) {
    return { ok: false, error: `Some verses in ${display} are not in the BSB text. Choose a different range.` };
  }
  return { ok: true, display, text: data.map((v) => v.text).join(" ") };
}

export async function saveCard(postId: string, input: CardData): Promise<ActionResult> {
  await requireStaff();
  const parsed = cardSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "The card's fields are not valid." };
  const card = parsed.data;
  const problem = cardProblem(card);
  if (problem) return { ok: false, error: problem };

  try {
    const { supabase, post, channel } = await loadPost(postId);
    if (post.format !== "card") return { ok: false, error: "This post is not a card." };

    // The stored verse text always comes from the scripture table.
    if (card.reference) {
      const verse = await lookupScripture(card.reference);
      if (!verse.ok) return verse;
      card.scripture = { display: verse.display, text: verse.text };
    } else {
      card.scripture = null;
    }

    const { full, thumb, width, height } = await renderCardWebp(card, channel.name);
    const paths = imagePaths(post.channel_id, postId, 0);
    const upload = (path: string, body: Buffer) =>
      supabase.storage.from("media").upload(path, body, { contentType: "image/webp", upsert: true, cacheControl: "60" });
    const [a, b] = await Promise.all([upload(paths.full, full), upload(paths.thumb, thumb)]);
    if (a.error || b.error) return fail(a.error ?? b.error);

    const { error: mediaError } = await supabase.from("post_media").upsert(
      {
        post_id: postId,
        position: 0,
        kind: "image",
        storage_path: paths.full,
        thumb_path: paths.thumb,
        width,
        height,
        alt_text: cardAltText(card),
        status: "ready",
      },
      { onConflict: "post_id,position" },
    );
    if (mediaError) return fail(mediaError);

    const { error } = await supabase.from("posts").update({ card }).eq("id", postId);
    if (error) return fail(error);
    touch(postId);
    return { ok: true, message: "Card saved." };
  } catch (error) {
    return fail(error);
  }
}

// ---------------------------------------------------------------------------
// Curated clips
// ---------------------------------------------------------------------------
export async function saveClip(postId: string, link: string, instagramConfirmed: boolean): Promise<ActionResult> {
  await requireStaff();
  try {
    const { supabase, post, channel } = await loadPost(postId);
    if (post.format !== "clip") return { ok: false, error: "This post is not a clip." };
    if (channel.kind !== "curated") return { ok: false, error: "Clips can only be posted to curated channels." };

    const result = await verifyClip(link, channel, { instagramConfirmed });
    if (!result.ok) return result;

    const { error } = await supabase
      .from("posts")
      .update({
        clip_platform: result.clip.platform,
        clip_url: result.clip.url,
        clip_external_id: result.clip.externalId,
        clip_checked_at: new Date().toISOString(),
      })
      .eq("id", postId);
    if (error) {
      if (error.code === "23505") return { ok: false, error: "That clip is already on another live or draft post." };
      return fail(error);
    }
    touch(postId);
    return { ok: true, message: result.note ?? "Clip checked and saved." };
  } catch (error) {
    return fail(error);
  }
}

// ---------------------------------------------------------------------------
// Reels: captions
// ---------------------------------------------------------------------------
async function loadVideo(mediaId: string) {
  if (!uuid.safeParse(mediaId).success) throw new Error("Unknown video.");
  const supabase = await createClient();
  const { data: media, error } = await supabase
    .from("post_media")
    .select("*, posts ( id, channel_id )")
    .eq("id", mediaId)
    .eq("kind", "video")
    .maybeSingle();
  if (error) throw error;
  if (!media || !media.posts) throw new Error("That video was not found.");
  return { supabase, media, post: media.posts };
}

export async function setCaptionsNotNeeded(mediaId: string, value: boolean): Promise<ActionResult> {
  await requireStaff();
  try {
    const { supabase, post } = await loadVideo(mediaId);
    const { error } = await supabase.from("post_media").update({ captions_not_needed: value }).eq("id", mediaId);
    if (error) return fail(error);
    touch(post.id);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function loadCaptions(
  mediaId: string,
): Promise<{ ok: true; cues: { timing: string; text: string }[] } | { ok: false; error: string }> {
  await requireStaff();
  try {
    const { media } = await loadVideo(mediaId);
    if (!media.provider_playback_id || !media.caption_track_id) {
      return { ok: false, error: "Captions are not ready yet." };
    }
    const res = await fetch(
      `https://stream.mux.com/${media.provider_playback_id}/text/${media.caption_track_id}.vtt`,
      { cache: "no-store" },
    );
    if (!res.ok) return { ok: false, error: `Mux returned ${res.status} for the captions.` };
    const doc = parseVtt(await res.text());
    return { ok: true, cues: doc.cues.map((c) => ({ timing: c.timing, text: c.text })) };
  } catch (error) {
    const result = fail(error);
    return result.ok ? { ok: false, error: "Could not load captions." } : result;
  }
}

export async function saveCaptions(mediaId: string, texts: string[]): Promise<ActionResult> {
  await requireStaff();
  try {
    const { supabase, media, post } = await loadVideo(mediaId);
    if (!media.provider_asset_id || !media.provider_playback_id || !media.caption_track_id) {
      return { ok: false, error: "Captions are not ready yet." };
    }
    // Start from the captions Mux is serving now, so timings never change.
    const res = await fetch(
      `https://stream.mux.com/${media.provider_playback_id}/text/${media.caption_track_id}.vtt`,
      { cache: "no-store" },
    );
    if (!res.ok) return { ok: false, error: `Mux returned ${res.status} for the captions.` };
    const vtt = buildVtt(applyCueTexts(parseVtt(await res.text()), texts));

    const path = `${post.channel_id}/${post.id}/captions-${Date.now()}.vtt`;
    const { error: uploadError } = await supabase.storage
      .from("media")
      .upload(path, new Blob([vtt], { type: "text/vtt" }), { contentType: "text/vtt", upsert: false });
    if (uploadError) return fail(uploadError);
    const { data: publicUrl } = supabase.storage.from("media").getPublicUrl(path);

    const mux = muxClient();
    const track = await mux.video.assets.createTrack(media.provider_asset_id, {
      url: publicUrl.publicUrl,
      type: "text",
      text_type: "subtitles",
      language_code: "en",
      name: "English",
      closed_captions: true,
    });
    if (!track.id) return { ok: false, error: "Mux did not accept the captions." };
    await mux.video.assets.deleteTrack(media.provider_asset_id, media.caption_track_id).catch(() => undefined);

    const { error } = await supabase.from("post_media").update({ caption_track_id: track.id }).eq("id", mediaId);
    if (error) return fail(error);
    touch(post.id);
    return { ok: true, message: "Captions saved. Mux takes a few seconds to process them." };
  } catch (error) {
    return fail(error);
  }
}
