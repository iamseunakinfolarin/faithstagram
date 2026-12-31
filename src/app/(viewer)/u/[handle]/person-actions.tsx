"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { useGuest } from "@/components/viewer/guest";

/** Follow or unfollow a person, and block or unblock them. */
export function PersonActions({
  userId,
  name,
  following: initialFollowing,
  blocked,
}: {
  userId: string;
  name: string;
  following: boolean;
  blocked: boolean;
}) {
  const router = useRouter();
  const { ensureGuestSession } = useGuest();
  const [following, setFollowing] = useState(initialFollowing);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run(task: () => Promise<void>) {
    setError(null);
    start(async () => {
      try {
        await task();
      } catch {
        setError("That didn't save. Try again.");
      }
    });
  }

  const toggleFollow = () =>
    run(async () => {
      const me = await ensureGuestSession();
      const supabase = createClient();
      const next = !following;
      setFollowing(next);
      const { error } = next
        ? await supabase.from("person_follows").upsert({ follower_id: me, followee_id: userId }, { ignoreDuplicates: true })
        : await supabase.from("person_follows").delete().eq("follower_id", me).eq("followee_id", userId);
      if (error) {
        setFollowing(!next);
        throw error;
      }
      router.refresh();
    });

  const toggleBlock = () =>
    run(async () => {
      if (!blocked && !window.confirm(`Block ${name}? You won't see each other's posts.`)) return;
      const me = await ensureGuestSession();
      const supabase = createClient();
      const { error } = blocked
        ? await supabase.from("user_blocks").delete().eq("blocker_id", me).eq("blocked_id", userId)
        : await supabase.from("user_blocks").upsert({ blocker_id: me, blocked_id: userId }, { ignoreDuplicates: true });
      if (error) throw error;
      router.refresh();
    });

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        {!blocked ? (
          <button
            type="button"
            disabled={pending}
            onClick={toggleFollow}
            className={`rounded-xl px-5 py-2 text-sm font-semibold ${
              following ? "border border-line text-ink" : "bg-accent text-on-accent"
            }`}
          >
            {following ? "Following" : "Follow"}
          </button>
        ) : null}
        <button type="button" disabled={pending} onClick={toggleBlock} className="rounded-xl border border-line px-4 py-2 text-sm text-ink-2">
          {blocked ? "Unblock" : "Block"}
        </button>
      </div>
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
