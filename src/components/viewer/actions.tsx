"use client";

import { useCallback, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useGuest } from "./guest";

export type ShareTarget = "native" | "copy_link";

/**
 * A toggle that updates the screen at once and rolls back if the write fails.
 */
export function useOptimisticToggle(initial: boolean, write: (next: boolean) => Promise<void>) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggle = useCallback(
    async (force?: boolean) => {
      const next = force ?? !on;
      if (next === on || busy) return;
      setOn(next);
      setBusy(true);
      setError(null);
      try {
        await write(next);
      } catch (e) {
        setOn(!next);
        setError(e instanceof Error ? e.message : "That did not save. Try again.");
      } finally {
        setBusy(false);
      }
    },
    [on, busy, write],
  );
  return { on, toggle, error };
}

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** Writes the guest's own activity rows; row rules allow nothing else. */
export function useGuestActions() {
  const { ensureGuestSession } = useGuest();

  const setLiked = useCallback(
    async (postId: string, liked: boolean) => {
      const userId = await ensureGuestSession();
      const supabase = createClient();
      if (liked) {
        const { error } = await supabase
          .from("likes")
          .upsert({ post_id: postId, guest_id: userId }, { onConflict: "guest_id,post_id", ignoreDuplicates: true });
        check(error);
      } else {
        const { error } = await supabase.from("likes").delete().eq("post_id", postId).eq("guest_id", userId);
        check(error);
      }
    },
    [ensureGuestSession],
  );

  const setSaved = useCallback(
    async (postId: string, saved: boolean) => {
      const userId = await ensureGuestSession();
      const supabase = createClient();
      if (saved) {
        const { error } = await supabase
          .from("saves")
          .upsert({ post_id: postId, guest_id: userId }, { onConflict: "guest_id,post_id", ignoreDuplicates: true });
        check(error);
      } else {
        const { error } = await supabase.from("saves").delete().eq("post_id", postId).eq("guest_id", userId);
        check(error);
      }
    },
    [ensureGuestSession],
  );

  const setFollowing = useCallback(
    async (channelId: string, following: boolean) => {
      const userId = await ensureGuestSession();
      const supabase = createClient();
      if (following) {
        const { error } = await supabase
          .from("follows")
          .upsert({ channel_id: channelId, guest_id: userId }, { onConflict: "guest_id,channel_id", ignoreDuplicates: true });
        check(error);
      } else {
        const { error } = await supabase.from("follows").delete().eq("channel_id", channelId).eq("guest_id", userId);
        check(error);
      }
    },
    [ensureGuestSession],
  );

  const recordShare = useCallback(
    async (postId: string, target: ShareTarget) => {
      const userId = await ensureGuestSession();
      const { error } = await createClient().from("shares").insert({ post_id: postId, guest_id: userId, target });
      check(error);
    },
    [ensureGuestSession],
  );

  const recordStoryView = useCallback(
    async (storyId: string) => {
      const userId = await ensureGuestSession();
      const { error } = await createClient()
        .from("story_views")
        .upsert({ story_id: storyId, guest_id: userId }, { onConflict: "guest_id,story_id", ignoreDuplicates: true });
      check(error);
    },
    [ensureGuestSession],
  );

  return { setLiked, setSaved, setFollowing, recordShare, recordStoryView };
}

/** Opens the share sheet, or copies the link where sharing is not available. */
export async function shareLink(url: string, title: string): Promise<ShareTarget | null> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ url, title });
      return "native";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return null; // the guest closed the sheet
    }
  }
  await navigator.clipboard.writeText(url);
  return "copy_link";
}
