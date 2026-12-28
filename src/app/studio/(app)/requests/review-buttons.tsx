"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonDanger, buttonPrimary, buttonSecondary } from "@/components/studio/ui";
import { reviewRequest, setVerified } from "./actions";

export function ReviewButtons({ id, canReview }: { id: string; canReview: boolean }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  if (!canReview) return <p className="text-xs text-stone-500">Only Faithstagram admins can approve or reject.</p>;

  function run(approve: boolean) {
    if (!approve && !note.trim() && !window.confirm("Reject without a note? The requester will see no reason.")) return;
    start(async () => {
      const r = await reviewRequest(id, approve, note);
      setResult(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <textarea
        aria-label="Note to the requester (optional)"
        placeholder="Note to the requester (optional, they will see it)"
        rows={2}
        maxLength={1000}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="block w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => run(true)} className={buttonPrimary}>
          Approve
        </button>
        <button type="button" disabled={pending} onClick={() => run(false)} className={buttonDanger}>
          Reject
        </button>
      </div>
      {result ? (
        <p role="status" className={`text-sm ${result.ok ? "text-green-700" : "text-red-700"}`}>
          {result.text}
        </p>
      ) : null}
    </div>
  );
}

export function VerifiedToggle({ channelId, verified }: { channelId: string; verified: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-1">
      <button
        type="button"
        disabled={pending}
        className={verified ? buttonSecondary : buttonPrimary}
        onClick={() =>
          start(async () => {
            const r = await setVerified(channelId, !verified);
            setError(r.ok ? null : r.error);
            if (r.ok) router.refresh();
          })
        }
      >
        {verified ? "Remove verified badge" : "Give verified badge"}
      </button>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
