"use client";

/* eslint-disable @next/next/no-img-element -- previews of freshly uploaded files */
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState, useTransition } from "react";
import Cropper from "react-easy-crop";
import { buttonDanger, buttonPrimary, buttonSecondary, card, inputClass } from "@/components/studio/ui";
import { cropToWebp, ratioOf, RATIOS, type PixelArea, type Ratio } from "@/lib/images/process";
import { imagePaths } from "@/lib/media";
import { createClient } from "@/lib/supabase/client";
import { registerImage, removeImage, updateAltText } from "../actions";

type Media = {
  id: string;
  position: number;
  width: number | null;
  height: number | null;
  altText: string;
  thumbUrl: string | null;
  fullUrl: string | null;
  updatedKey: string;
};

const MAX = { photo: 1, carousel: 10 } as const;

export function ImageManager({
  postId,
  channelId,
  format,
  media,
}: {
  postId: string;
  channelId: string;
  format: "photo" | "carousel";
  media: Media[];
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const lockedRatio = ratioOf(media[0]?.width ?? null, media[0]?.height ?? null);
  const [chosenRatio, setChosenRatio] = useState<Ratio>("4:5");
  const ratio = lockedRatio ?? chosenRatio;
  const [queue, setQueue] = useState<{ url: string; name: string }[]>([]);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<PixelArea | null>(null);
  const [alt, setAlt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();

  const remaining = MAX[format] - media.length;
  const current = queue[0];
  const onCropComplete = useCallback((_: unknown, pixels: PixelArea) => setArea(pixels), []);

  function pickFiles(files: FileList | null) {
    setError(null);
    if (!files?.length) return;
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (list.length > remaining) {
      setError(`You can add ${remaining} more image${remaining === 1 ? "" : "s"}.`);
    }
    setQueue(list.slice(0, Math.max(remaining, 0)).map((f) => ({ url: URL.createObjectURL(f), name: f.name })));
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setAlt("");
  }

  function nextInQueue() {
    if (current) URL.revokeObjectURL(current.url);
    setQueue((q) => q.slice(1));
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setAlt("");
    setArea(null);
  }

  async function uploadCurrent() {
    if (!current || !area) return;
    if (!alt.trim()) {
      setError("Describe the image for people who use screen readers.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { full, thumb, width, height } = await cropToWebp(current.url, area, ratio);
      const used = new Set(media.map((m) => m.position));
      let position = 0;
      while (used.has(position)) position++;
      const paths = imagePaths(channelId, postId, position);
      const supabase = createClient();
      const options = { contentType: "image/webp", upsert: true, cacheControl: "60" };
      const [a, b] = await Promise.all([
        supabase.storage.from("media").upload(paths.full, full, options),
        supabase.storage.from("media").upload(paths.thumb, thumb, options),
      ]);
      if (a.error || b.error) throw new Error((a.error ?? b.error)!.message);
      const result = await registerImage(postId, { position, width, height, altText: alt.trim() });
      if (!result.ok) throw new Error(result.error);
      nextInQueue();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The image could not be uploaded.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${card} space-y-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-stone-900">
          {format === "photo" ? "Photo" : `Carousel images (${media.length} of 2 to 10)`}
        </h2>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-stone-500">Ratio</span>
          {(Object.keys(RATIOS) as Ratio[]).map((r) => (
            <button
              key={r}
              type="button"
              disabled={Boolean(lockedRatio)}
              onClick={() => setChosenRatio(r)}
              className={`rounded-full border px-3 py-1 ${
                ratio === r ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 text-stone-700"
              } disabled:cursor-not-allowed`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>
      {lockedRatio ? <p className="text-xs text-stone-500">Every image in a post uses the same ratio.</p> : null}

      {media.length ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {media.map((m, index) => (
            <li key={m.updatedKey} className="space-y-2 rounded-xl border border-stone-200 p-3">
              <div className="flex items-start gap-3">
                {m.thumbUrl ? (
                  <img src={m.thumbUrl} alt="" className="w-24 shrink-0 rounded-lg bg-stone-100" />
                ) : null}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-medium text-stone-500">Image {index + 1}</p>
                  <AltTextField mediaId={m.id} initial={m.altText} />
                </div>
              </div>
              <button
                type="button"
                className={`${buttonDanger} w-full`}
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const result = await removeImage(m.id);
                    if (!result.ok) setError(result.error);
                    router.refresh();
                  })
                }
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {current ? (
        <div className="space-y-3 rounded-xl border border-stone-300 p-4">
          <p className="text-sm font-medium text-stone-800">
            Crop {current.name} to {ratio}
            {queue.length > 1 ? ` (${queue.length - 1} more waiting)` : ""}
          </p>
          <div className="relative h-80 w-full overflow-hidden rounded-lg bg-stone-900">
            <Cropper
              image={current.url}
              crop={crop}
              zoom={zoom}
              aspect={RATIOS[ratio].aspect}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
            />
          </div>
          <label className="block text-sm text-stone-700">
            Zoom
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="ml-3 align-middle"
            />
          </label>
          <div className="space-y-1">
            <label htmlFor="new-alt" className="block text-sm font-medium text-stone-700">
              Alt text (required)
            </label>
            <input
              id="new-alt"
              value={alt}
              maxLength={1000}
              onChange={(e) => setAlt(e.target.value)}
              placeholder="What does the image show?"
              className={inputClass}
            />
          </div>
          <div className="flex gap-2">
            <button type="button" className={buttonPrimary} disabled={busy || !area} onClick={uploadCurrent}>
              {busy ? "Uploading…" : "Crop and upload"}
            </button>
            <button type="button" className={buttonSecondary} disabled={busy} onClick={nextInQueue}>
              Skip
            </button>
          </div>
        </div>
      ) : remaining > 0 ? (
        <div>
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            multiple={format === "carousel"}
            className="hidden"
            onChange={(e) => {
              pickFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <button type="button" className={buttonSecondary} onClick={() => fileInput.current?.click()}>
            {media.length ? "Add images" : format === "photo" ? "Choose a photo" : "Choose images"}
          </button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function AltTextField({ mediaId, initial }: { mediaId: string; initial: string }) {
  const [value, setValue] = useState(initial);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-1">
      <textarea
        aria-label="Alt text"
        rows={2}
        value={value}
        maxLength={1000}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => {
          if (value === initial) return;
          startTransition(async () => {
            const result = await updateAltText(mediaId, value);
            setStatus(result.ok ? "Saved." : result.error);
          });
        }}
        placeholder="Alt text (required)"
        className={`${inputClass} text-sm ${value.trim() ? "" : "border-amber-400"}`}
      />
      {pending ? <p className="text-xs text-stone-500">Saving…</p> : null}
      {status && !pending ? <p className="text-xs text-stone-500">{status}</p> : null}
    </div>
  );
}
