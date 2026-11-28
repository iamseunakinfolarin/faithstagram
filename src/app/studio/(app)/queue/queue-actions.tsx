"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { fromLocalInput, toLocalInput } from "@/components/studio/local-time";
import { deleteDraft, setStatus, type ActionResult } from "../posts/actions";

type Status = "draft" | "scheduled" | "published" | "archived";

const small =
  "rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-50";

export function QueueActions({ postId, status, publishAt }: { postId: string; status: Status; publishAt: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState<string | null>(null);

  function run(action: () => Promise<ActionResult>) {
    startTransition(async () => {
      const result = await action();
      setError(result.ok ? null : result.error);
      if (result.ok) {
        setScheduling(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-1">
        <Link href={`/studio/posts/${postId}`} className={small}>
          Edit
        </Link>
        {status === "draft" || status === "scheduled" ? (
          <button type="button" className={small} disabled={pending} onClick={() => run(() => setStatus(postId, "publish"))}>
            Publish now
          </button>
        ) : null}
        {status === "draft" || status === "scheduled" ? (
          <button
            type="button"
            className={small}
            disabled={pending}
            onClick={() => setScheduling((s) => (s === null ? toLocalInput(status === "scheduled" ? publishAt : null) : null))}
          >
            {status === "scheduled" ? "Reschedule" : "Schedule"}
          </button>
        ) : null}
        {status === "published" || status === "scheduled" ? (
          <button type="button" className={small} disabled={pending} onClick={() => run(() => setStatus(postId, "unpublish"))}>
            Unpublish
          </button>
        ) : null}
        {status === "archived" ? (
          <button type="button" className={small} disabled={pending} onClick={() => run(() => setStatus(postId, "draft"))}>
            Move to drafts
          </button>
        ) : null}
        {status === "draft" ? (
          <button
            type="button"
            className={`${small} text-red-700`}
            disabled={pending}
            onClick={() => {
              if (window.confirm("Delete this draft and its media? This cannot be undone.")) run(() => deleteDraft(postId));
            }}
          >
            Delete
          </button>
        ) : null}
      </div>
      {scheduling !== null ? (
        <div className="flex items-center gap-1">
          <input
            type="datetime-local"
            aria-label="Publish time in your time zone"
            value={scheduling}
            onChange={(e) => setScheduling(e.target.value)}
            className="rounded-lg border border-stone-300 px-2 py-1 text-xs"
          />
          <button
            type="button"
            className={small}
            disabled={pending}
            onClick={() => run(() => setStatus(postId, "schedule", fromLocalInput(scheduling) ?? undefined))}
          >
            Save
          </button>
        </div>
      ) : null}
      {error ? <p className="max-w-xs text-right text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
