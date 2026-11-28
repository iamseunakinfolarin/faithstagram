"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonPrimary, card, inputClass } from "@/components/studio/ui";
import { saveDetails } from "../actions";

type Details = { caption: string; topicIds: string[]; showInFeed: boolean; inStoryLoop: boolean };

export function DetailsForm({
  postId,
  topics,
  initial,
  allowLoop,
}: {
  postId: string;
  topics: { id: string; name: string }[];
  initial: Details;
  allowLoop: boolean;
}) {
  const router = useRouter();
  const [details, setDetails] = useState<Details>(initial);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function toggleTopic(id: string) {
    setDetails((d) => ({
      ...d,
      topicIds: d.topicIds.includes(id) ? d.topicIds.filter((t) => t !== id) : [...d.topicIds, id],
    }));
  }

  function save() {
    startTransition(async () => {
      const result = await saveDetails(postId, details);
      setMessage(result.ok ? { ok: true, text: result.message ?? "Saved." } : { ok: false, text: result.error });
      if (result.ok) router.refresh();
    });
  }

  return (
    <section className={`${card} space-y-5`}>
      <h2 className="text-sm font-semibold text-stone-900">Caption, topics and placement</h2>

      <div className="space-y-1">
        <label htmlFor="caption" className="block text-sm font-medium text-stone-700">
          Caption
        </label>
        <textarea
          id="caption"
          rows={5}
          maxLength={2200}
          value={details.caption}
          onChange={(e) => setDetails((d) => ({ ...d, caption: e.target.value }))}
          className={inputClass}
        />
        <p className="text-right text-xs text-stone-500">{details.caption.length} / 2,200</p>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-stone-700">Topics</legend>
        <div className="flex flex-wrap gap-2">
          {topics.map((t) => {
            const on = details.topicIds.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleTopic(t.id)}
                className={`rounded-full border px-3 py-1 text-sm ${
                  on ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 text-stone-700 hover:bg-stone-50"
                }`}
              >
                {t.name}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="space-y-3">
        <label className="flex items-start gap-3 text-sm text-stone-800">
          <input
            type="checkbox"
            className="mt-1"
            checked={details.showInFeed}
            onChange={(e) => {
              const showInFeed = e.target.checked;
              // A Story-only post stays out of the loop unless an editor turns it on.
              setDetails((d) => ({ ...d, showInFeed, inStoryLoop: showInFeed ? d.inStoryLoop : false }));
            }}
          />
          <span>
            <span className="font-medium">Show in feed</span>
            <span className="block text-stone-500">Turn off to make a Story-only post.</span>
          </span>
        </label>
        {allowLoop ? (
          <label className="flex items-start gap-3 text-sm text-stone-800">
            <input
              type="checkbox"
              className="mt-1"
              checked={details.inStoryLoop}
              onChange={(e) => setDetails((d) => ({ ...d, inStoryLoop: e.target.checked }))}
            />
            <span>
              <span className="font-medium">Allow in Stories loop</span>
              <span className="block text-stone-500">The daily loop may reuse this post as a Story.</span>
            </span>
          </label>
        ) : (
          <p className="text-sm text-stone-500">Clips never appear in Stories.</p>
        )}
      </div>

      <div className="flex items-center gap-3">
        <button type="button" onClick={save} disabled={pending} className={buttonPrimary}>
          {pending ? "Saving…" : "Save details"}
        </button>
        {message ? (
          <p role="status" className={`text-sm ${message.ok ? "text-green-700" : "text-red-700"}`}>
            {message.text}
          </p>
        ) : null}
      </div>
    </section>
  );
}
