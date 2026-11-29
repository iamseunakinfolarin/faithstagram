"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonSecondary } from "@/components/studio/ui";
import { deleteEmptyDrafts } from "./actions";

export function EmptyDraftsButton({ count, channelId }: { count: number; channelId: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  if (!count && !message) return null;

  return (
    <div className="flex items-center gap-3">
      {count ? (
        <button
          type="button"
          className={buttonSecondary}
          disabled={pending}
          onClick={() => {
            if (!window.confirm(`Delete ${count} empty draft${count === 1 ? "" : "s"}? These have no video, photo, card, clip or caption.`)) return;
            startTransition(async () => {
              const result = await deleteEmptyDrafts(channelId);
              setMessage(result.ok ? `Deleted ${result.deleted} empty draft${result.deleted === 1 ? "" : "s"}.` : result.error);
              router.refresh();
            });
          }}
        >
          {pending ? "Deleting…" : `Delete ${count} empty draft${count === 1 ? "" : "s"}`}
        </button>
      ) : null}
      {message ? <p role="status" className="text-sm text-stone-600">{message}</p> : null}
    </div>
  );
}
