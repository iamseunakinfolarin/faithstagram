"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { buttonPrimary, buttonSecondary, card, inputClass } from "@/components/studio/ui";
import { readVideoMetadata } from "@/lib/images/process";
import { loadCaptions, saveCaptions, setCaptionsNotNeeded } from "../actions";

const MuxUploader = dynamic(() => import("@mux/mux-uploader-react"), { ssr: false });
const MuxPlayer = dynamic(() => import("@mux/mux-player-react"), { ssr: false });

type Media = {
  id: string;
  status: "pending" | "processing" | "ready" | "failed";
  playbackId: string | null;
  duration: number | null;
  width: number | null;
  height: number | null;
  captionTrackId: string | null;
  captionsNotNeeded: boolean;
  /** The upload was prepared but the file never reached Mux. */
  stalled?: boolean;
};

/** 3 minutes. The database allows 1 extra second for rounding. */
const MAX_SECONDS = 180;
const MAX_LABEL = "3 minutes";

export function ReelEditor({
  postId,
  status,
  media,
}: {
  postId: string;
  status: "draft" | "scheduled" | "published" | "archived";
  media: Media | null;
}) {
  const router = useRouter();
  const [replacing, setReplacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState(false);
  // Remounting the uploader clears its own error so the editor can pick another file.
  const [uploaderKey, setUploaderKey] = useState(0);
  const waiting =
    (uploaded && !media?.playbackId) ||
    (media?.status === "pending" && !media.stalled) ||
    media?.status === "processing" ||
    (media?.status === "ready" && !media.captionTrackId && !media.captionsNotNeeded);

  // Mux reports progress through the webhook; refresh until the video and its captions are in.
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [waiting, router]);

  /** Shows one plain message and resets the uploader to "choose a file". */
  function reject(message: string): never {
    setError(message);
    setTimeout(() => setUploaderKey((k) => k + 1), 0);
    throw new Error(message);
  }

  async function endpoint(file?: File): Promise<string> {
    setError(null);
    if (!file) reject("Choose a video.");
    const meta = await readVideoMetadata(file).catch(() => reject("That file could not be read as a video."));
    if (!(meta.height > meta.width)) {
      reject("Reels must be vertical video (taller than wide). Choose another file.");
    }
    if (meta.duration > MAX_SECONDS + 0.5) {
      reject(
        `This video is ${Math.round(meta.duration)} seconds long. Reels can be at most ${MAX_LABEL} (${MAX_SECONDS} seconds), so trim it and choose it again.`,
      );
    }
    const res = await fetch("/api/studio/mux/upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ postId }),
    });
    const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
    if (!res.ok || !body.url) reject(body.error ?? "Could not start the upload. Try again.");
    return body.url;
  }

  const showUploader = !media || media.status === "failed" || media.stalled || replacing;

  return (
    <section className={`${card} space-y-5`}>
      <h2 className="text-sm font-semibold text-stone-900">Reel</h2>

      {showUploader ? (
        <div className="space-y-2">
          {media?.status === "failed" ? (
            <p className="text-sm text-red-700">Mux could not process the last upload. Try another file.</p>
          ) : null}
          {media?.stalled ? (
            <p className="text-sm text-red-700">
              The last upload did not finish, so there is no video yet. Choose the video again.
            </p>
          ) : null}
          <p className="text-sm text-stone-600">Vertical video, {MAX_LABEL} or shorter.</p>
          <MuxUploader
            key={uploaderKey}
            endpoint={endpoint}
            onSuccess={() => {
              setUploaded(true);
              setReplacing(false);
              router.refresh();
            }}
            onUploadError={() => setError((e) => e ?? "The upload failed. Try again.")}
          />
          {replacing ? (
            <button type="button" className={buttonSecondary} onClick={() => setReplacing(false)}>
              Cancel
            </button>
          ) : null}
        </div>
      ) : null}

      {!showUploader && media && (media.status === "pending" || media.status === "processing") ? (
        <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">
          Uploaded. Mux is processing the video; this page updates by itself.
        </p>
      ) : null}

      {!showUploader && media?.status === "ready" && media.playbackId ? (
        <div className="space-y-4">
          <div className="mx-auto w-full max-w-xs overflow-hidden rounded-xl bg-black">
            <MuxPlayer
              playbackId={media.playbackId}
              streamType="on-demand"
              accentColor="#E8B04B"
              style={{ aspectRatio: "9 / 16", width: "100%" }}
              defaultHiddenCaptions={false}
            />
          </div>
          <p className="text-center text-xs text-stone-500">
            {media.duration ? `${Math.round(media.duration)} seconds` : ""}
            {media.width && media.height ? ` · ${media.width}×${media.height}` : ""}
          </p>

          <CaptionsPanel media={media} />

          {status === "draft" ? (
            <button type="button" className={buttonSecondary} onClick={() => setReplacing(true)}>
              Replace video
            </button>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function CaptionsPanel({ media }: { media: Media }) {
  const router = useRouter();
  const [cues, setCues] = useState<{ timing: string; text: string }[] | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-3 rounded-xl border border-stone-200 p-4">
      <h3 className="text-sm font-semibold text-stone-900">Captions</h3>
      {media.captionTrackId ? (
        <p className="text-sm text-stone-600">Mux generated English captions. Fix any wrong words below.</p>
      ) : media.captionsNotNeeded ? (
        <p className="text-sm text-stone-600">Marked as having no speech, so no captions are needed.</p>
      ) : (
        <p className="text-sm text-stone-600">Mux is generating captions. This page updates by itself.</p>
      )}

      <label className="flex items-center gap-2 text-sm text-stone-800">
        <input
          type="checkbox"
          checked={media.captionsNotNeeded}
          disabled={pending}
          onChange={(e) =>
            startTransition(async () => {
              const result = await setCaptionsNotNeeded(media.id, e.target.checked);
              if (!result.ok) setMessage({ ok: false, text: result.error });
              router.refresh();
            })
          }
        />
        This video has no speech
      </label>

      {media.captionTrackId && !cues ? (
        <button
          type="button"
          className={buttonSecondary}
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await loadCaptions(media.id);
              if (result.ok) setCues(result.cues);
              else setMessage({ ok: false, text: result.error });
            })
          }
        >
          {pending ? "Loading…" : "Edit captions"}
        </button>
      ) : null}

      {cues ? (
        <div className="space-y-3">
          <ol className="max-h-96 space-y-2 overflow-y-auto pr-1">
            {cues.map((cue, i) => (
              <li key={`${cue.timing}-${i}`} className="space-y-1">
                <p className="font-mono text-xs text-stone-500">{cue.timing.split(" ").slice(0, 3).join(" ")}</p>
                <textarea
                  aria-label={`Caption ${i + 1}`}
                  rows={2}
                  value={cue.text}
                  onChange={(e) =>
                    setCues((list) => list!.map((c, j) => (j === i ? { ...c, text: e.target.value } : c)))
                  }
                  className={`${inputClass} text-sm`}
                />
              </li>
            ))}
          </ol>
          <div className="flex gap-2">
            <button
              type="button"
              className={buttonPrimary}
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await saveCaptions(
                    media.id,
                    cues.map((c) => c.text),
                  );
                  setMessage(result.ok ? { ok: true, text: result.message ?? "Saved." } : { ok: false, text: result.error });
                  if (result.ok) {
                    setCues(null);
                    router.refresh();
                  }
                })
              }
            >
              {pending ? "Saving…" : "Save captions"}
            </button>
            <button type="button" className={buttonSecondary} disabled={pending} onClick={() => setCues(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {message ? (
        <p role="status" className={`text-sm ${message.ok ? "text-green-700" : "text-red-700"}`}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
