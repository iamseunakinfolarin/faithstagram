"use client";

/* eslint-disable @next/next/no-img-element -- local photo preview (blob URL) */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BODY_MAX, CATEGORIES, CATEGORY_BY_ID, type Category } from "@/lib/community/categories";
import { errorClass, fieldClass, hintClass, labelClass, noteClass, primaryButton, secondaryButton } from "@/components/viewer/form-ui";
import { shrinkPhoto } from "@/components/viewer/shrink-photo";

type Result = { id: string; status: "clear" | "held" | "removed" | "pending"; note: string | null; audience: string };

export type EditingPost = {
  id: string;
  category: Category;
  body: string;
  audience: "everyone" | "followers";
  photoUrl: string | null;
  photoAlt: string;
};

/**
 * The composer: choose what kind of post it is (each with its verse), write,
 * optionally add a photo, then the AI check. A gentle hint may appear while
 * writing; it never blocks posting.
 */
export function Composer({
  isMinor,
  initialCategory,
  editing = null,
}: {
  isMinor: boolean;
  initialCategory: Category | null;
  editing?: EditingPost | null;
}) {
  const [category, setCategory] = useState<Category | null>(editing?.category ?? initialCategory);
  const [body, setBody] = useState(editing?.body ?? "");
  const [audience, setAudience] = useState<"everyone" | "followers">(editing?.audience ?? "everyone");
  const [keepPhoto, setKeepPhoto] = useState(Boolean(editing?.photoUrl));
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [alt, setAlt] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const lastHinted = useRef("");

  const info = category ? CATEGORY_BY_ID.get(category) : null;
  const followersOnly = isMinor && category === "prayer";

  function choosePhoto(file: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    setPhoto(file);
    setPreview(file ? URL.createObjectURL(file) : null);
    if (!file) setAlt("");
  }

  // Gentle hints: after a pause in typing, only when the text changed enough.
  useEffect(() => {
    if (!category || body.trim().length < 30) return;
    if (Math.abs(body.length - lastHinted.current.length) < 25 && lastHinted.current) return;
    const timer = window.setTimeout(async () => {
      lastHinted.current = body;
      try {
        const res = await fetch("/api/community/hint", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ category, body }),
        });
        const json = (await res.json()) as { hint: string | null };
        setHint(json.hint);
      } catch {
        // Hints are optional.
      }
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [category, body]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!category) return;
    setPending(true);
    setError(null);
    try {
      if (editing) {
        const res = await fetch(`/api/community/posts/${editing.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            category,
            body,
            audience: followersOnly ? "followers" : audience,
            removePhoto: Boolean(editing.photoUrl) && !keepPhoto,
          }),
        });
        const json = (await res.json()) as Result & { error?: string };
        if (!res.ok) throw new Error(json.error ?? "Your changes could not be saved. Please try again.");
        setResult(json);
        return;
      }
      const form = new FormData();
      form.set("category", category);
      form.set("body", body);
      form.set("audience", followersOnly ? "followers" : audience);
      if (photo) {
        let upload: Blob = photo;
        try {
          upload = await shrinkPhoto(photo);
        } catch {
          // Older browsers: send the original; the server resizes it.
        }
        form.set("photo", upload, "photo.jpg");
        form.set("photo_alt", alt);
      }
      const res = await fetch("/api/community/posts", { method: "POST", body: form });
      const json = (await res.json()) as Result & { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Your post could not be shared. Please try again.");
      setResult(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Your post could not be shared. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (result) {
    return (
      <div className="space-y-4">
        {result.status === "clear" ? (
          <>
            <h2 className="font-display text-2xl text-ink">{editing ? "Updated" : "Shared"}</h2>
            <p className={noteClass}>
              Thank you for building others up.{" "}
              {result.audience === "followers" ? "Your followers can see it now." : "Others can see it now."}
            </p>
          </>
        ) : result.status === "removed" ? (
          <>
            <h2 className="font-display text-2xl text-ink">Not shared</h2>
            <p className={noteClass}>{result.note ?? "This post can't be shared on Faithstagram. Our team will review it."}</p>
          </>
        ) : (
          <>
            <h2 className="font-display text-2xl text-ink">Saved to your profile</h2>
            <p className={noteClass}>
              {result.note ?? "Thanks for sharing. Our team will take a quick look before it goes out to others."} Only you can
              see it for now.
            </p>
          </>
        )}
        <div className="flex flex-col gap-2">
          <Link href={`/community/post/${result.id}`} className={primaryButton}>
            See your post
          </Link>
          {editing ? null : (
          <button
            type="button"
            className={secondaryButton}
            onClick={() => {
              setResult(null);
              setBody("");
              choosePhoto(null);
              setHint(null);
              setCategory(null);
            }}
          >
            Share something else
          </button>
          )}
        </div>
      </div>
    );
  }

  if (!info) {
    return (
      <div className="space-y-4">
        <h2 className="font-display text-2xl text-ink">What would you like to share?</h2>
        <ul className="grid grid-cols-1 gap-2">
          {CATEGORIES.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => setCategory(c.id)}
                className="w-full rounded-2xl border border-line p-3 text-left hover:border-ink"
              >
                <span className="block font-semibold text-ink">{c.label}</span>
                <span className="block text-xs text-ink-3">
                  “{c.verse}” {c.reference}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="pt-2 text-center text-xs text-ink-3">
          Found a great clip from a ministry?{" "}
          <Link href="/suggest" className="underline">
            Suggest it
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="rounded-2xl bg-night-2 p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-ink">{info.label}</p>
          <button type="button" onClick={() => setCategory(null)} className="text-xs text-ink-2 underline">
            Change
          </button>
        </div>
        <p className="mt-2 font-display text-lg leading-snug text-ink">“{info.verse}”</p>
        <p className="text-xs text-ink-3">{info.reference}</p>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="body" className="sr-only">
          Your post
        </label>
        <textarea
          id="body"
          required
          rows={7}
          maxLength={BODY_MAX}
          placeholder={info.prompt}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className={fieldClass}
        />
        <p className={`${hintClass} text-right`}>
          {body.length.toLocaleString()} / {BODY_MAX.toLocaleString()}
        </p>
      </div>

      {hint ? (
        <p role="status" className="rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-ink">
          <span className="font-semibold">A thought: </span>
          {hint}
        </p>
      ) : null}

      {editing?.photoUrl ? (
        keepPhoto ? (
          <div className="relative overflow-hidden rounded-xl border border-line">
            <img src={editing.photoUrl} alt={editing.photoAlt} className="max-h-80 w-full object-contain" />
            <button
              type="button"
              onClick={() => setKeepPhoto(false)}
              className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-1 text-xs font-semibold text-white"
            >
              Remove photo
            </button>
          </div>
        ) : (
          <p className={hintClass}>
            The photo will be removed when you save.{" "}
            <button type="button" onClick={() => setKeepPhoto(true)} className="underline">
              Keep it
            </button>
          </p>
        )
      ) : null}

      {editing ? null : (
      <div className="space-y-2">
        {preview ? (
          <div className="space-y-2">
            <div className="relative overflow-hidden rounded-xl border border-line">
              <img src={preview} alt="" className="max-h-80 w-full object-contain" />
              <button
                type="button"
                onClick={() => choosePhoto(null)}
                className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-1 text-xs font-semibold text-white"
              >
                Remove
              </button>
            </div>
            <label htmlFor="alt" className={labelClass}>
              Describe the photo <span className="font-normal text-ink-3">(helps people who can&apos;t see it)</span>
            </label>
            <input id="alt" value={alt} maxLength={300} onChange={(e) => setAlt(e.target.value)} className={fieldClass} />
          </div>
        ) : (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm font-semibold text-ink">
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => choosePhoto(e.target.files?.[0] ?? null)}
            />
            Add a photo
          </label>
        )}
      </div>
      )}

      <fieldset className="space-y-1.5">
        <legend className={labelClass}>Who can see it</legend>
        {followersOnly ? (
          <p className={hintClass}>Prayer requests from under-18s are shared with your followers only.</p>
        ) : (
          <div className="flex gap-2">
            {(
              [
                ["everyone", "Everyone"],
                ["followers", "My followers"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={audience === value}
                onClick={() => setAudience(value)}
                className={`rounded-full border px-3 py-1.5 text-sm ${
                  audience === value ? "border-ink bg-ink text-night" : "border-line text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </fieldset>

      {error ? (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={pending || !body.trim()} className={primaryButton}>
        {pending ? (editing ? "Checking and saving…" : "Checking and sharing…") : editing ? "Save changes" : "Share"}
      </button>
      <p className={`${hintClass} text-center`}>
        Posts are checked to keep Faithstagram edifying. All Christian traditions are welcome.
      </p>
    </form>
  );
}
