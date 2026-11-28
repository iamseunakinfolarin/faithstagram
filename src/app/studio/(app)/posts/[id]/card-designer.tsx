"use client";

/* eslint-disable @next/next/no-img-element -- the preview is a live server render */
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { buttonPrimary, buttonSecondary, card, inputClass } from "@/components/studio/ui";
import { CARD_TEMPLATES, cardProblem, encodeCard, TEMPLATES, type CardData } from "@/lib/cards/templates";
import { lookupScripture, saveCard } from "../actions";

const EMPTY: CardData = { template: "verse", headline: "", body: "", reference: "", scripture: null };

export function CardDesigner({
  postId,
  channelId,
  initialCard,
  savedImageUrl,
}: {
  postId: string;
  channelId: string;
  initialCard: CardData | null;
  savedImageUrl: string | null;
}) {
  const router = useRouter();
  const [data, setData] = useState<CardData>(initialCard ?? EMPTY);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [looking, startLookup] = useTransition();
  const [saving, startSave] = useTransition();
  const spec = TEMPLATES[data.template];

  // The preview follows the form half a second after typing stops.
  const [previewCard, setPreviewCard] = useState<CardData>(data);
  useEffect(() => {
    const timer = setTimeout(() => setPreviewCard(data), 500);
    return () => clearTimeout(timer);
  }, [data]);
  const previewUrl = `/api/studio/cards/render?channel=${channelId}&d=${encodeCard(previewCard)}`;
  const problem = cardProblem(data);

  function update(patch: Partial<CardData>) {
    setData((d) => ({ ...d, ...patch }));
    setMessage(null);
  }

  function lookup(reference = data.reference) {
    if (!reference.trim()) {
      update({ reference: "", scripture: null });
      setLookupError(null);
      return;
    }
    startLookup(async () => {
      const result = await lookupScripture(reference);
      if (result.ok) {
        setLookupError(null);
        update({ reference: result.display, scripture: { display: result.display, text: result.text } });
      } else {
        setLookupError(result.error);
        update({ scripture: null });
      }
    });
  }

  function save() {
    startSave(async () => {
      const result = await saveCard(postId, data);
      setMessage(result.ok ? { ok: true, text: result.message ?? "Saved." } : { ok: false, text: result.error });
      if (result.ok) router.refresh();
    });
  }

  return (
    <section className={`${card} space-y-5`}>
      <h2 className="text-sm font-semibold text-stone-900">Card designer</h2>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,280px)]">
        <div className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="template" className="block text-sm font-medium text-stone-700">
              Template
            </label>
            <select
              id="template"
              value={data.template}
              onChange={(e) => update({ template: e.target.value as CardData["template"] })}
              className={inputClass}
            >
              {CARD_TEMPLATES.map((t) => (
                <option key={t} value={t}>
                  {TEMPLATES[t].label}
                </option>
              ))}
            </select>
          </div>

          {spec.headline ? (
            <div className="space-y-1">
              <label htmlFor="headline" className="block text-sm font-medium text-stone-700">
                {spec.headline.label}
              </label>
              {spec.headline.multiline ? (
                <textarea
                  id="headline"
                  rows={3}
                  maxLength={spec.headline.max}
                  value={data.headline}
                  onChange={(e) => update({ headline: e.target.value })}
                  className={inputClass}
                />
              ) : (
                <input
                  id="headline"
                  maxLength={spec.headline.max}
                  value={data.headline}
                  onChange={(e) => update({ headline: e.target.value })}
                  className={inputClass}
                />
              )}
              <p className="text-right text-xs text-stone-500">
                {data.headline.length} / {spec.headline.max}
              </p>
            </div>
          ) : null}

          {spec.body ? (
            <div className="space-y-1">
              <label htmlFor="body" className="block text-sm font-medium text-stone-700">
                {spec.body.label}
              </label>
              <textarea
                id="body"
                rows={5}
                maxLength={spec.body.max}
                value={data.body}
                onChange={(e) => update({ body: e.target.value })}
                className={inputClass}
              />
              <p className="text-right text-xs text-stone-500">
                {data.body.length} / {spec.body.max}
              </p>
            </div>
          ) : null}

          <div className="space-y-1">
            <label htmlFor="reference" className="block text-sm font-medium text-stone-700">
              Scripture reference {spec.reference === "required" ? "(required)" : "(optional)"}
            </label>
            <div className="flex gap-2">
              <input
                id="reference"
                value={data.reference}
                placeholder="Joshua 1:9 or Psalm 23:1-3"
                onChange={(e) => update({ reference: e.target.value, scripture: null })}
                onBlur={(e) => lookup(e.target.value)}
                className={inputClass}
              />
              <button type="button" className={buttonSecondary} disabled={looking} onClick={() => lookup()}>
                {looking ? "…" : "Look up"}
              </button>
            </div>
            <p className="text-xs text-stone-500">Up to 4 verses from one chapter, from the Berean Standard Bible.</p>
            {lookupError ? <p className="text-xs text-red-700">{lookupError}</p> : null}
            {data.scripture ? (
              <blockquote className="rounded-lg bg-stone-50 p-3 text-sm italic text-stone-700">
                {data.scripture.text} <span className="not-italic text-stone-500">({data.scripture.display} BSB)</span>
              </blockquote>
            ) : null}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-stone-500">Preview (matches the published image)</p>
          <img
            key={previewUrl}
            src={previewUrl}
            alt="Card preview"
            width={1080}
            height={1350}
            className="w-full rounded-lg border border-stone-200 bg-stone-900"
          />
          {savedImageUrl ? (
            <a href={savedImageUrl} target="_blank" rel="noreferrer" className="block text-xs text-stone-500 underline">
              Open the saved image
            </a>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={save} disabled={saving || looking || Boolean(problem)} className={buttonPrimary}>
          {saving ? "Rendering…" : "Save card"}
        </button>
        {problem ? <p className="text-sm text-stone-500">{problem}</p> : null}
        {message ? (
          <p role="status" className={`text-sm ${message.ok ? "text-green-700" : "text-red-700"}`}>
            {message.text}
          </p>
        ) : null}
      </div>
    </section>
  );
}
