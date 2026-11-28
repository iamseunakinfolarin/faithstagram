"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { fromLocalInput, LocalTime, toLocalInput, useIsClient } from "@/components/studio/local-time";
import { buttonDanger, buttonPrimary, buttonSecondary, card, inputClass } from "@/components/studio/ui";
import { deleteDraft, setStatus, type ActionResult } from "../actions";

type Status = "draft" | "scheduled" | "published" | "archived";

export function PublishPanel({
  postId,
  status,
  publishAt,
  problems,
}: {
  postId: string;
  status: Status;
  publishAt: string | null;
  problems: string[];
}) {
  const router = useRouter();
  const isClient = useIsClient();
  const [whenInput, setWhen] = useState<string | null>(null);
  const when = whenInput ?? (isClient ? toLocalInput(status === "scheduled" ? publishAt : null) : "");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const ready = problems.length === 0;

  function run(action: () => Promise<ActionResult>, after?: () => void) {
    startTransition(async () => {
      const result = await action();
      setMessage(result.ok ? { ok: true, text: result.message ?? "Done." } : { ok: false, text: result.error });
      if (result.ok) {
        after?.();
        router.refresh();
      }
    });
  }

  const zone = isClient ? Intl.DateTimeFormat().resolvedOptions().timeZone : "your time zone";

  return (
    <aside className={`${card} h-fit space-y-5 lg:sticky lg:top-8`}>
      <h2 className="text-sm font-semibold text-stone-900">Publishing</h2>

      {ready ? (
        <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">Ready to publish.</p>
      ) : (
        <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p className="font-medium">Before this can go live:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}

      {status === "scheduled" ? (
        <p className="text-sm text-stone-600">
          Scheduled for <LocalTime iso={publishAt} />.
        </p>
      ) : null}

      <div className="space-y-2">
        <button
          type="button"
          className={`${buttonPrimary} w-full`}
          disabled={pending || !ready || status === "published"}
          onClick={() => run(() => setStatus(postId, "publish"))}
        >
          Publish now
        </button>

        <div className="space-y-1 rounded-xl border border-stone-200 p-3">
          <label htmlFor="when" className="block text-xs font-medium text-stone-600">
            Schedule ({zone})
          </label>
          <input
            id="when"
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
            className={inputClass}
          />
          <button
            type="button"
            className={`${buttonSecondary} mt-2 w-full`}
            disabled={pending || !ready || status === "published"}
            onClick={() => run(() => setStatus(postId, "schedule", fromLocalInput(when) ?? undefined))}
          >
            {status === "scheduled" ? "Reschedule" : "Schedule"}
          </button>
        </div>

        {status !== "draft" ? (
          <button
            type="button"
            className={`${buttonSecondary} w-full`}
            disabled={pending}
            onClick={() => run(() => setStatus(postId, "draft"))}
          >
            Move to drafts
          </button>
        ) : null}

        {status === "published" || status === "scheduled" ? (
          <button
            type="button"
            className={`${buttonDanger} w-full`}
            disabled={pending}
            onClick={() => run(() => setStatus(postId, "unpublish"))}
          >
            Unpublish
          </button>
        ) : null}

        {status === "draft" ? (
          <button
            type="button"
            className={`${buttonDanger} w-full`}
            disabled={pending}
            onClick={() => {
              if (window.confirm("Delete this draft and its media? This cannot be undone.")) {
                run(() => deleteDraft(postId), () => router.push("/studio/queue"));
              }
            }}
          >
            Delete draft
          </button>
        ) : null}
      </div>

      {message ? (
        <p role="status" className={`text-sm ${message.ok ? "text-green-700" : "text-red-700"}`}>
          {message.text}
        </p>
      ) : null}
    </aside>
  );
}
