"use client";

/* eslint-disable @next/next/no-img-element -- Mux thumbnails */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { buttonDanger, buttonPrimary, buttonSecondary, card, inputClass } from "@/components/studio/ui";
import { readVideoMetadata } from "@/lib/images/process";
import { muxThumbnailUrl } from "@/lib/media";
import {
  BULK_CONCURRENCY,
  BULK_MAX_FILES,
  formatDuration,
  isVideoFile,
  reelProblem,
  runLimited,
  sortByName,
  takeFiles,
} from "@/lib/studio/bulk";
import { deleteDraft, setStatus } from "../posts/actions";
import { createReelDrafts, reelStatuses, saveReelCaption, type ReelStatus } from "./actions";

type Channel = { id: string; name: string; handle: string };

type Row = {
  key: string;
  file: File;
  duration: number | null;
  problem: string | null;
  phase: "checking" | "rejected" | "waiting" | "queued" | "uploading" | "uploaded" | "failed";
  progress: number;
  postId: string | null;
  error: string | null;
};

let counter = 0;

/** Reads every file inside dropped folders (and their subfolders), plus any loose files. */
async function filesFromDrop(items: DataTransferItemList): Promise<File[]> {
  const entries = Array.from(items)
    .map((item) => item.webkitGetAsEntry?.())
    .filter((e): e is FileSystemEntry => !!e);
  if (!entries.length) return [];
  const files: File[] = [];
  const walk = async (entry: FileSystemEntry): Promise<void> => {
    if (entry.isFile) {
      files.push(await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject)));
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      // readEntries returns the folder in chunks; keep reading until it is empty.
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
        if (!batch.length) break;
        for (const child of batch) await walk(child);
      }
    }
  };
  for (const entry of entries) await walk(entry);
  return files;
}

/** Uploads one file straight to Mux with a single PUT, reporting progress. */
function putToMux(url: string, file: File, onProgress: (fraction: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Mux said ${xhr.status}.`)));
    xhr.onerror = () => reject(new Error("The connection dropped during the upload."));
    xhr.send(file);
  });
}

function serverLabel(reel: ReelStatus | undefined): { text: string; tone: "wait" | "ok" | "bad" } | null {
  if (!reel) return null;
  if (reel.status === "published") return { text: "Live on Faithstagram", tone: "ok" };
  if (reel.status === "scheduled") return { text: "Scheduled", tone: "ok" };
  const m = reel.media;
  if (!m || m.status === "pending" || m.status === "processing") return { text: "Mux is processing", tone: "wait" };
  if (m.status === "failed") return { text: "Mux could not process this video", tone: "bad" };
  if (!m.hasCaptions && !m.captionsNotNeeded) return { text: "Making captions", tone: "wait" };
  return { text: "Ready to publish", tone: "ok" };
}

export function BulkUploader({ channels }: { channels: Channel[] }) {
  const [channelId, setChannelId] = useState(channels.length === 1 ? channels[0].id : "");
  const [rows, setRows] = useState<Row[]>([]);
  const [reels, setReels] = useState<Record<string, ReelStatus>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  // Result of Publish / Delete selected, shown next to those buttons.
  const [outcome, setOutcome] = useState<{ ok: string | null; failures: string[] } | null>(null);
  const [progress, setProgress] = useState<{ verb: "Publishing" | "Deleting"; done: number; total: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);

  const patch = useCallback((key: string, change: Partial<Row>) => {
    setRows((list) => list.map((r) => (r.key === key ? { ...r, ...change } : r)));
  }, []);

  const uploading = rows.some((r) => r.phase === "queued" || r.phase === "uploading");

  // Warn before leaving while files are still going up.
  useEffect(() => {
    if (!uploading) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [uploading]);

  // Poll Mux progress (reported through the webhook) until every Reel is settled.
  const postIds = rows.map((r) => r.postId).filter((id): id is string => !!id);
  const unsettled = postIds.some((id) => {
    const label = serverLabel(reels[id]);
    return !label || label.tone === "wait";
  });
  const idsKey = postIds.join(",");
  useEffect(() => {
    if (!idsKey) return;
    let stopped = false;
    const load = async () => {
      const result = await reelStatuses(idsKey.split(","));
      if (!stopped && result.ok) setReels(Object.fromEntries(result.reels.map((r) => [r.postId, r])));
    };
    void load();
    if (!unsettled) return () => void (stopped = true);
    const timer = setInterval(load, 5000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [idsKey, unsettled]);

  async function addFiles(list: FileList | File[]) {
    setNotice(null);
    // Hidden system files (e.g. .DS_Store) are ignored silently.
    const all = Array.from(list).filter((f) => !f.name.startsWith("."));
    const videos = sortByName(all.filter(isVideoFile));
    const ignored = all.length - videos.length;
    const room = BULK_MAX_FILES - rows.length;
    const { kept, skipped } = takeFiles(videos, Math.max(0, room));
    const messages: string[] = [];
    if (ignored) messages.push(`${ignored} file${ignored === 1 ? " is" : "s are"} not video and ${ignored === 1 ? "was" : "were"} left out.`);
    if (skipped) messages.push(`Only ${BULK_MAX_FILES} videos per batch, so ${skipped} ${skipped === 1 ? "was" : "were"} left out.`);
    if (messages.length) setNotice(messages.join(" "));

    const fresh: Row[] = kept.map((file) => ({
      key: `f${++counter}`,
      file,
      duration: null,
      problem: null,
      phase: "checking",
      progress: 0,
      postId: null,
      error: null,
    }));
    setRows((r) => [...r, ...fresh]);
    for (const row of fresh) {
      try {
        const meta = await readVideoMetadata(row.file);
        const problem = reelProblem(meta);
        patch(row.key, { duration: meta.duration, problem, phase: problem ? "rejected" : "waiting" });
      } catch {
        patch(row.key, { problem: "This file could not be read as a video.", phase: "rejected" });
      }
    }
  }

  /**
   * Creates this file's draft just before uploading it. If the upload cannot
   * start (for example Mux refuses it), the draft is removed again so no empty
   * drafts are left in the Queue; Retry then starts from scratch.
   */
  async function uploadOne(row: Row) {
    patch(row.key, { phase: "uploading", progress: 0, error: null });
    let postId = row.postId;
    try {
      if (!postId) {
        const created = await createReelDrafts(channelId, 1);
        if (!created.ok) throw new Error(created.error);
        postId = created.postIds[0];
        patch(row.key, { postId });
      }
      const res = await fetch("/api/studio/mux/upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ postId }),
      });
      const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !body.url) {
        await deleteDraft(postId).catch(() => undefined);
        patch(row.key, { postId: null });
        throw new Error(body.error ?? "Could not start the upload.");
      }
      await putToMux(body.url, row.file, (progress) => patch(row.key, { progress }));
      patch(row.key, { phase: "uploaded", progress: 1 });
    } catch (e) {
      patch(row.key, { phase: "failed", error: e instanceof Error ? e.message : "The upload failed." });
      throw e;
    }
  }

  async function startUpload() {
    const waiting = rows.filter((r) => r.phase === "waiting");
    if (!channelId) return setNotice("Choose a channel first.");
    if (!waiting.length) return;
    setBusy(true);
    setNotice(null);
    setRows((list) => list.map((r) => (r.phase === "waiting" ? { ...r, phase: "queued" } : r)));
    await runLimited(waiting, BULK_CONCURRENCY, uploadOne);
    setBusy(false);
  }

  async function retry(row: Row) {
    await uploadOne(row).catch(() => undefined);
  }

  function removeRow(row: Row) {
    setRows((list) => list.filter((r) => r.key !== row.key));
  }

  const nameOf = (id: string) => rows.find((r) => r.postId === id)?.file.name ?? "A Reel";
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

  function publishSelected() {
    const ids = [...selected];
    setOutcome(null);
    startTransition(async () => {
      const failures: string[] = [];
      let published = 0;
      setProgress({ verb: "Publishing", done: 0, total: ids.length });
      for (const [i, id] of ids.entries()) {
        const result = await setStatus(id, "publish");
        if (result.ok) published++;
        else failures.push(`${nameOf(id)}: ${result.error}`);
        setProgress({ verb: "Publishing", done: i + 1, total: ids.length });
      }
      setProgress(null);
      setSelected(new Set());
      setOutcome({
        ok: published ? `${plural(published, "Reel")} ${published === 1 ? "is" : "are"} now live on Faithstagram.` : null,
        failures,
      });
      const result = await reelStatuses(postIds);
      if (result.ok) setReels(Object.fromEntries(result.reels.map((r) => [r.postId, r])));
    });
  }

  function deleteSelected() {
    const ids = [...selected];
    if (!window.confirm(`Delete ${plural(ids.length, "draft Reel")}? This cannot be undone.`)) return;
    setOutcome(null);
    startTransition(async () => {
      const failures: string[] = [];
      let deleted = 0;
      setProgress({ verb: "Deleting", done: 0, total: ids.length });
      for (const [i, id] of ids.entries()) {
        const result = await deleteDraft(id);
        if (result.ok) {
          deleted++;
          setRows((list) => list.filter((r) => r.postId !== id));
        } else failures.push(`${nameOf(id)}: ${result.error}`);
        setProgress({ verb: "Deleting", done: i + 1, total: ids.length });
      }
      setProgress(null);
      setSelected(new Set());
      setOutcome({ ok: deleted ? `Deleted ${plural(deleted, "draft")}.` : null, failures });
    });
  }

  const channel = channels.find((c) => c.id === channelId) ?? null;
  const waitingCount = rows.filter((r) => r.phase === "waiting").length;
  const ready = postIds.filter((id) => serverLabel(reels[id])?.text === "Ready to publish");

  if (!channels.length) {
    return <p className={card}>There are no Original channels you can post to yet. Create one under Channels first.</p>;
  }

  return (
    <div className="space-y-6">
      <section className={`${card} space-y-4`}>
        <div className="space-y-1">
          <label htmlFor="bulk-channel" className="block text-sm font-medium text-stone-700">
            Channel
          </label>
          <select
            id="bulk-channel"
            value={channelId}
            onChange={(e) => setChannelId(e.target.value)}
            disabled={busy || postIds.length > 0}
            className={inputClass}
          >
            <option value="">Choose a channel</option>
            {channels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} (@{c.handle})
              </option>
            ))}
          </select>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const loose = Array.from(e.dataTransfer.files);
            // Folders arrive as entries; read their contents.
            void filesFromDrop(e.dataTransfer.items)
              .then((files) => addFiles(files.length ? files : loose))
              .catch(() => addFiles(loose));
          }}
          className={`flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center ${
            dragging ? "border-stone-900 bg-stone-50" : "border-stone-300"
          }`}
        >
          <p className="text-sm text-stone-700">Drag videos or a folder here</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              className={buttonSecondary}
              onClick={() => input.current?.click()}
              disabled={rows.length >= BULK_MAX_FILES}
            >
              Choose videos
            </button>
            <button
              type="button"
              className={buttonSecondary}
              onClick={() => folderInput.current?.click()}
              disabled={rows.length >= BULK_MAX_FILES}
            >
              Choose folder
            </button>
          </div>
          <input
            ref={folderInput}
            type="file"
            multiple
            hidden
            data-testid="bulk-folder-input"
            {...{ webkitdirectory: "" }}
            onChange={(e) => {
              if (e.target.files) void addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={input}
            type="file"
            accept="video/*"
            multiple
            hidden
            data-testid="bulk-input"
            onChange={(e) => {
              if (e.target.files) void addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <p className="text-xs text-stone-500">
            {rows.length} of {BULK_MAX_FILES} · vertical · 3:00 or shorter
          </p>
        </div>

        {notice ? (
          <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {notice}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={buttonPrimary}
            onClick={() => void startUpload()}
            disabled={busy || !waitingCount || !channelId}
          >
            {busy ? "Uploading…" : `Upload ${waitingCount || ""} video${waitingCount === 1 ? "" : "s"}`.replace("  ", " ")}
          </button>
          {uploading ? <p className="self-center text-xs text-stone-500">Keep this tab open until uploads finish.</p> : null}
        </div>
      </section>

      {rows.length ? (
        <section className={`${card} space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-stone-900">Videos</h2>
            {postIds.length ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={buttonSecondary}
                  disabled={!ready.length || pending}
                  onClick={() => setSelected(new Set(ready))}
                >
                  Select all ready ({ready.length})
                </button>
                <button
                  type="button"
                  className={buttonPrimary}
                  disabled={!selected.size || pending}
                  onClick={publishSelected}
                >
                  {progress?.verb === "Publishing"
                    ? `Publishing ${progress.done + 1 > progress.total ? progress.total : progress.done + 1} of ${progress.total}…`
                    : `Publish selected${selected.size ? ` (${selected.size})` : ""}`}
                </button>
                <button type="button" className={buttonDanger} disabled={!selected.size || pending} onClick={deleteSelected}>
                  {progress?.verb === "Deleting" ? `Deleting ${progress.done} of ${progress.total}…` : "Delete selected"}
                </button>
              </div>
            ) : null}
          </div>

          {outcome?.ok ? (
            <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
              <span className="font-medium">✓ {outcome.ok}</span>
              {channel && outcome.ok.includes("live") ? (
                <a href={`/c/${channel.handle}`} target="_blank" rel="noreferrer" className="underline">
                  See them on @{channel.handle}
                </a>
              ) : null}
            </div>
          ) : null}
          {outcome?.failures.length ? (
            <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              <p className="font-medium">{plural(outcome.failures.length, "Reel")} could not be changed:</p>
              <ul className="mt-1 list-disc pl-5">
                {outcome.failures.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <ul className="divide-y divide-stone-200">
            {rows.map((row) => (
              <ReelRow
                key={row.key}
                row={row}
                reel={row.postId ? reels[row.postId] : undefined}
                selected={!!row.postId && selected.has(row.postId)}
                onSelect={(on) =>
                  setSelected((s) => {
                    const next = new Set(s);
                    if (row.postId) {
                      if (on) next.add(row.postId);
                      else next.delete(row.postId);
                    }
                    return next;
                  })
                }
                onRetry={() => void retry(row)}
                onRemove={() => removeRow(row)}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function ReelRow({
  row,
  reel,
  selected,
  onSelect,
  onRetry,
  onRemove,
}: {
  row: Row;
  reel: ReelStatus | undefined;
  selected: boolean;
  onSelect: (on: boolean) => void;
  onRetry: () => void;
  onRemove: () => void;
}) {
  const label = row.phase === "uploaded" ? serverLabel(reel) : null;
  const playbackId = reel?.media?.playbackId;
  const draft = reel?.status === "draft";

  return (
    <li className="flex gap-3 py-3">
      <div className="flex w-6 items-start pt-1">
        {row.postId && draft ? (
          <input
            type="checkbox"
            aria-label={`Select ${row.file.name}`}
            checked={selected}
            onChange={(e) => onSelect(e.target.checked)}
          />
        ) : null}
      </div>
      <div className="h-24 w-14 shrink-0 overflow-hidden rounded-md bg-stone-200">
        {playbackId ? <img src={muxThumbnailUrl(playbackId, 120)} alt="" className="h-full w-full object-cover" /> : null}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <p className="truncate text-sm font-medium text-stone-900">{row.file.name}</p>
          {row.duration ? <span className="text-xs text-stone-500">{formatDuration(row.duration)}</span> : null}
        </div>

        {row.phase === "checking" ? <p className="text-xs text-stone-500">Checking…</p> : null}
        {row.phase === "rejected" ? (
          <p className="text-xs text-red-700">
            Skipped: {row.problem}{" "}
            <button type="button" className="underline" onClick={onRemove}>
              Remove
            </button>
          </p>
        ) : null}
        {row.phase === "waiting" ? (
          <p className="text-xs text-stone-500">
            Ready to upload ·{" "}
            <button type="button" className="underline" onClick={onRemove}>
              Remove
            </button>
          </p>
        ) : null}
        {row.phase === "queued" ? <p className="text-xs text-stone-500">Waiting to upload…</p> : null}
        {row.phase === "uploading" ? (
          <div className="space-y-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
              <div className="h-full bg-stone-900 transition-all" style={{ width: `${Math.round(row.progress * 100)}%` }} />
            </div>
            <p className="text-xs text-stone-500">Uploading {Math.round(row.progress * 100)}%</p>
          </div>
        ) : null}
        {row.phase === "failed" ? (
          <p className="text-xs text-red-700">
            {row.error}{" "}
            <button type="button" className="underline" onClick={onRetry}>
              Retry
            </button>
          </p>
        ) : null}
        {label ? (
          <p
            className={`text-xs ${
              label.tone === "ok" ? "text-green-700" : label.tone === "bad" ? "text-red-700" : "text-sky-800"
            }`}
          >
            {label.text}
            {row.postId ? (
              <>
                {" · "}
                <Link href={`/studio/posts/${row.postId}`} target="_blank" className="underline">
                  Edit
                </Link>
                {reel?.status === "published" ? (
                  <>
                    {" · "}
                    <a href={`/p/${row.postId}`} target="_blank" rel="noreferrer" className="underline">
                      View
                    </a>
                  </>
                ) : null}
              </>
            ) : null}
          </p>
        ) : null}

        {row.postId && reel && draft ? <CaptionField postId={row.postId} initial={reel.caption ?? ""} /> : null}
        {row.postId && reel && !draft && reel.caption ? (
          <p className="line-clamp-2 text-xs text-stone-600">{reel.caption}</p>
        ) : null}
      </div>
    </li>
  );
}

function CaptionField({ postId, initial }: { postId: string; initial: string }) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () => {
    if (value === saved) return;
    startTransition(async () => {
      const result = await saveReelCaption(postId, value);
      if (result.ok) {
        setSaved(value);
        setMessage("Saved");
      } else setMessage(result.error);
      setTimeout(() => setMessage(null), 2000);
    });
  };

  return (
    <div className="space-y-1">
      <textarea
        aria-label="Caption"
        rows={2}
        maxLength={2200}
        placeholder="Caption shown under the Reel"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        className={`${inputClass} text-sm`}
      />
      <p className="h-4 text-xs text-stone-500">{pending ? "Saving…" : message}</p>
    </div>
  );
}
