"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonDanger, buttonPrimary, buttonSecondary } from "@/components/studio/ui";
import { moderate } from "./actions";

export function ModerationButtons({ id, status, featured }: { id: string; status: string; featured: boolean }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  function run(action: string) {
    start(async () => {
      const r = await moderate(id, action, note);
      setResult(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      {status !== "clear" ? (
        <textarea
          aria-label="Note to the author (optional)"
          placeholder="Note to the author if you hold or remove it (optional, they will see it)"
          rows={2}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="block w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
      ) : null}
      <div className="flex flex-wrap gap-2">
        {status !== "clear" ? (
          <button type="button" disabled={pending} onClick={() => run("approve")} className={buttonPrimary}>
            Approve
          </button>
        ) : (
          <button type="button" disabled={pending} onClick={() => run(featured ? "unfeature" : "feature")} className={buttonSecondary}>
            {featured ? "Unfeature" : "Feature"}
          </button>
        )}
        {status !== "held" ? (
          <button type="button" disabled={pending} onClick={() => run("hold")} className={buttonSecondary}>
            Hold (author only)
          </button>
        ) : null}
        {status !== "removed" ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (window.confirm("Remove this post? Its photo is deleted.")) run("remove");
            }}
            className={buttonDanger}
          >
            Remove
          </button>
        ) : null}
      </div>
      {result ? <p className={`text-sm ${result.ok ? "text-green-700" : "text-red-700"}`}>{result.text}</p> : null}
    </div>
  );
}
