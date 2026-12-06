"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonPrimary } from "@/components/studio/ui";
import { publishReadyReels, type PublishAllResult } from "./actions";

export function PublishReadyButton({ count, channelId }: { count: number; channelId: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<PublishAllResult | null>(null);
  if (!count && !result) return null;

  return (
    <div className="space-y-2">
      {count ? (
        <button
          type="button"
          className={buttonPrimary}
          disabled={pending}
          onClick={() => {
            if (!window.confirm(`Publish ${count} Reel${count === 1 ? "" : "s"} now? They go live straight away.`)) return;
            startTransition(async () => {
              setResult(await publishReadyReels(channelId));
              router.refresh();
            });
          }}
        >
          {pending ? "Publishing…" : `Publish all ${count} ready Reel${count === 1 ? "" : "s"}`}
        </button>
      ) : null}
      {result ? (
        <div role="status" className="text-sm text-stone-600">
          {result.ok ? (
            <>
              <p>
                Published {result.published} Reel{result.published === 1 ? "" : "s"}.
                {result.failed.length ? ` ${result.failed.length} could not be published:` : ""}
              </p>
              {result.failed.length ? (
                <ul className="mt-1 list-disc pl-5 text-red-700">
                  {result.failed.slice(0, 10).map((f, i) => (
                    <li key={i}>
                      {f.caption}: {f.error}
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : (
            <p className="text-red-700">{result.error}</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
