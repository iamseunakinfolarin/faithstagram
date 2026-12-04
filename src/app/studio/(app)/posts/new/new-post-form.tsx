"use client";

import { useState } from "react";
import { buttonPrimary, card, inputClass } from "@/components/studio/ui";
import { createPost } from "../actions";

type Channel = { id: string; name: string; handle: string; kind: "original" | "curated"; status: string };

const FORMATS = [
  { value: "photo", label: "Photo", hint: "One image, 4:5 or 1:1.", kind: "original" },
  { value: "carousel", label: "Carousel", hint: "2 to 10 images in one ratio.", kind: "original" },
  { value: "card", label: "Designed card", hint: "Verse, prayer, declaration and more.", kind: "original" },
  { value: "video", label: "Reel", hint: "Video up to 5 minutes, with captions. Vertical works best.", kind: "original" },
  { value: "clip", label: "Curated clip", hint: "A YouTube, TikTok or Instagram video.", kind: "curated" },
] as const;

export function NewPostForm({ channels }: { channels: Channel[] }) {
  const [format, setFormat] = useState<(typeof FORMATS)[number]["value"]>("photo");
  const kind = FORMATS.find((f) => f.value === format)!.kind;
  const options = channels.filter((c) => c.kind === kind);

  return (
    <form action={createPost} className="space-y-6">
      <fieldset className={`${card} space-y-3`}>
        <legend className="mb-2 text-sm font-semibold text-stone-900">Format</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {FORMATS.map((f) => (
            <label
              key={f.value}
              className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${
                format === f.value ? "border-stone-900 bg-stone-50" : "border-stone-200 hover:border-stone-400"
              }`}
            >
              <input
                type="radio"
                name="format"
                value={f.value}
                checked={format === f.value}
                onChange={() => setFormat(f.value)}
                className="mt-1"
              />
              <span>
                <span className="block font-medium text-stone-900">{f.label}</span>
                <span className="block text-sm text-stone-500">{f.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className={`${card} space-y-2`}>
        <label htmlFor="channel_id" className="block text-sm font-semibold text-stone-900">
          {kind === "original" ? "Original channel" : "Curated channel"}
        </label>
        {options.length ? (
          <select id="channel_id" name="channel_id" required className={inputClass} key={kind}>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} (@{c.handle}){c.status === "hidden" ? " · hidden" : ""}
              </option>
            ))}
          </select>
        ) : (
          <p className="text-sm text-stone-500">
            There are no {kind} channels yet. Create one on the Channels screen first.
          </p>
        )}
      </div>

      <button type="submit" disabled={!options.length} className={buttonPrimary}>
        Create draft
      </button>
    </form>
  );
}
