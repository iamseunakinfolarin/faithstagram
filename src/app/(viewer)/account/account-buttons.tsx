"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { errorClass } from "@/components/viewer/form-ui";
import { withdrawRequest } from "./actions";

/** Permanently deletes the account (App Store requirement), after a typed confirmation. */
export function DeleteAccountButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setPending(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.rpc("delete_my_account");
    if (error) {
      setError(error.message);
      setPending(false);
      return;
    }
    await supabase.auth.signOut({ scope: "local" });
    router.replace("/");
    router.refresh();
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm font-semibold text-red-700 underline">
        Delete my account
      </button>
    );
  }
  return (
    <div className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-3">
      <p className="text-sm text-red-800">
        This permanently deletes your profile, requests, likes, saves and follows. It cannot be undone. Type{" "}
        <strong>DELETE</strong> to confirm.
      </p>
      <input
        aria-label="Type DELETE to confirm"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        className="block w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-sm"
      />
      {error ? <p className={errorClass}>{error}</p> : null}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={typed !== "DELETE" || pending}
          onClick={remove}
          className="rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Deleting…" : "Delete forever"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-line px-3 py-2 text-sm">
          Cancel
        </button>
      </div>
    </div>
  );
}

export function WithdrawRequestButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await withdrawRequest(id);
            setError(result.error);
          })
        }
        className="text-xs font-semibold text-ink-2 underline disabled:opacity-50"
      >
        {pending ? "Withdrawing…" : "Withdraw"}
      </button>
      {error ? <span className="text-xs text-red-700">{error}</span> : null}
    </>
  );
}
