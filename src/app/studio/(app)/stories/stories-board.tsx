"use client";

/* eslint-disable @next/next/no-img-element -- small storage and Mux thumbnails */
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import { FORMAT_LABELS } from "@/components/studio/ui";
import { chooseStoryPost, nextInLoop, removeStory, setStoriesPerDay, type StoryActionResult } from "./actions";

type Format = keyof typeof FORMAT_LABELS;

export type BoardStory = {
  id: string;
  date: string;
  position: number;
  source: "loop" | "editor";
  views: number;
  format: Format | null;
  caption: string | null;
  thumb: string | null;
};

export type BoardPost = { id: string; format: Format; caption: string | null; storyOnly: boolean; thumb: string | null };

export type BoardChannel = {
  id: string;
  name: string;
  handle: string;
  hidden: boolean;
  storiesPerDay: number;
  stories: BoardStory[];
  posts: BoardPost[];
};

const subscribe = () => () => {};

/** Today and tomorrow as YYYY-MM-DD in the viewer's time zone. */
function useLocalDays(): { today: string; tomorrow: string } | null {
  const key = useSyncExternalStore(
    subscribe,
    () => {
      const fmt = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const now = new Date();
      const next = new Date(now);
      next.setDate(now.getDate() + 1);
      return `${fmt(now)}|${fmt(next)}`;
    },
    () => null,
  );
  if (!key) return null;
  const [today, tomorrow] = key.split("|");
  return { today, tomorrow };
}

export function StoriesBoard({ channels }: { channels: BoardChannel[] }) {
  const days = useLocalDays();
  if (!days) return <p className="mt-6 text-sm text-stone-500">Loading…</p>;
  if (!channels.length) return <p className="mt-6 text-sm text-stone-500">There are no Original channels yet.</p>;
  return (
    <div className="mt-6 space-y-6">
      {channels.map((channel) => (
        <ChannelStories key={channel.id} channel={channel} days={days} />
      ))}
    </div>
  );
}

function ChannelStories({ channel, days }: { channel: BoardChannel; days: { today: string; tomorrow: string } }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<StoryActionResult>) {
    startTransition(async () => {
      const result = await action();
      setError(result.ok ? null : result.error);
      router.refresh();
    });
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-stone-900">
            {channel.name}
            {channel.hidden ? <span className="ml-2 text-xs font-normal text-amber-700">hidden</span> : null}
          </h2>
          <p className="text-sm text-stone-500">
            @{channel.handle} · {channel.posts.length} live post{channel.posts.length === 1 ? "" : "s"} that can be Stories
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-stone-700">
          Stories a day
          <select
            value={channel.storiesPerDay}
            disabled={pending}
            onChange={(e) => run(() => setStoriesPerDay(channel.id, Number(e.target.value)))}
            className="rounded-lg border border-stone-300 bg-white px-2 py-1"
          >
            {Array.from({ length: 21 }, (_, n) => n).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <div className="mt-4 grid gap-5 md:grid-cols-2">
        {[
          { label: "Today", date: days.today },
          { label: "Tomorrow", date: days.tomorrow },
        ].map(({ label, date }) => {
          const stories = channel.stories.filter((s) => s.date === date);
          const slots = Math.max(channel.storiesPerDay, ...stories.map((s) => s.position), 0);
          return (
            <div key={date}>
              <h3 className="mb-2 text-sm font-medium text-stone-700">
                {label} <span className="font-normal text-stone-400">{date}</span>
              </h3>
              {slots === 0 ? (
                <p className="text-sm text-stone-500">No Stories for this channel.</p>
              ) : (
                <ol className="space-y-2">
                  {Array.from({ length: slots }, (_, i) => i + 1).map((position) => (
                    <Slot
                      key={position}
                      channel={channel}
                      date={date}
                      position={position}
                      story={stories.find((s) => s.position === position) ?? null}
                      pending={pending}
                      run={run}
                    />
                  ))}
                </ol>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Slot({
  channel,
  date,
  position,
  story,
  pending,
  run,
}: {
  channel: BoardChannel;
  date: string;
  position: number;
  story: BoardStory | null;
  pending: boolean;
  run: (action: () => Promise<StoryActionResult>) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const small =
    "rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-50";

  return (
    <li className="rounded-xl border border-stone-200 p-3">
      <div className="flex items-center gap-3">
        <span className="w-5 text-center text-xs font-semibold text-stone-400">{position}</span>
        <div className="h-16 w-12 shrink-0 overflow-hidden rounded-md bg-stone-100">
          {story?.thumb ? <img src={story.thumb} alt="" className="h-full w-full object-cover" /> : null}
        </div>
        <div className="min-w-0 flex-1 text-sm">
          {story ? (
            <>
              <p className="truncate text-stone-900">
                {story.caption?.split("\n")[0] || (story.format ? FORMAT_LABELS[story.format] : "Post")}
              </p>
              <p className="text-xs text-stone-500">
                {story.source === "loop" ? "Loop" : "Editor's pick"} · {story.views} view{story.views === 1 ? "" : "s"}
              </p>
            </>
          ) : (
            <p className="text-stone-400">Empty slot</p>
          )}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap justify-end gap-1">
        {story ? (
          <button type="button" className={small} disabled={pending} onClick={() => run(() => nextInLoop(story.id))}>
            Next in loop
          </button>
        ) : null}
        <button type="button" className={small} disabled={pending} onClick={() => setChoosing((c) => !c)}>
          {choosing ? "Close" : "Choose a post"}
        </button>
        {story ? (
          <button
            type="button"
            className={`${small} text-red-700`}
            disabled={pending}
            onClick={() => run(() => removeStory(story.id))}
          >
            Remove
          </button>
        ) : null}
      </div>
      {choosing ? (
        <div className="mt-2 max-h-72 overflow-y-auto rounded-lg border border-stone-200">
          {channel.posts.length ? (
            <ul className="divide-y divide-stone-100">
              {channel.posts.map((post) => (
                <li key={post.id}>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setChoosing(false);
                      run(() => chooseStoryPost(channel.id, date, position, post.id));
                    }}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-stone-50"
                  >
                    <div className="h-12 w-10 shrink-0 overflow-hidden rounded bg-stone-100">
                      {post.thumb ? <img src={post.thumb} alt="" className="h-full w-full object-cover" /> : null}
                    </div>
                    <span className="min-w-0 flex-1 truncate">
                      {post.caption?.split("\n")[0] || FORMAT_LABELS[post.format]}
                    </span>
                    <span className="text-xs text-stone-500">
                      {FORMAT_LABELS[post.format]}
                      {post.storyOnly ? " · Story only" : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-3 text-sm text-stone-500">This channel has no live posts yet.</p>
          )}
        </div>
      ) : null}
    </li>
  );
}
