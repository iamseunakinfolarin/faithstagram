"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type StoryActionResult = { ok: true } | { ok: false; error: string };

const uuid = z.uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function done(error: { message: string } | null): StoryActionResult {
  revalidatePath("/studio/stories");
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function nextInLoop(storyId: string): Promise<StoryActionResult> {
  await requireStaff();
  if (!uuid.safeParse(storyId).success) return { ok: false, error: "Unknown Story." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("next_in_loop", { p_story_id: storyId });
  if (!error && !data) {
    revalidatePath("/studio/stories");
    return { ok: false, error: "No other post can loop here right now, so the slot is empty." };
  }
  return done(error);
}

export async function chooseStoryPost(
  channelId: string,
  storyDate: string,
  position: number,
  postId: string,
): Promise<StoryActionResult> {
  await requireStaff();
  if (!uuid.safeParse(channelId).success || !uuid.safeParse(postId).success || !day.safeParse(storyDate).success) {
    return { ok: false, error: "Choose a post." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("choose_story_post", {
    p_channel_id: channelId,
    p_story_date: storyDate,
    p_position: position,
    p_post_id: postId,
  });
  return done(error);
}

export async function removeStory(storyId: string): Promise<StoryActionResult> {
  await requireStaff();
  if (!uuid.safeParse(storyId).success) return { ok: false, error: "Unknown Story." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_story", { p_story_id: storyId });
  return done(error);
}

export async function setStoriesPerDay(channelId: string, value: number): Promise<StoryActionResult> {
  await requireStaff();
  if (!uuid.safeParse(channelId).success || !Number.isInteger(value) || value < 0 || value > 20) {
    return { ok: false, error: "Choose 0 to 20." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("channels")
    .update({ stories_per_day: value })
    .eq("id", channelId)
    .eq("kind", "original")
    .select("id");
  if (!error && !data?.length) return { ok: false, error: "You cannot change this channel." };
  revalidatePath("/studio/channels");
  return done(error);
}
