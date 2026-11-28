"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LocalTime } from "@/components/studio/local-time";
import { buttonPrimary, card, inputClass } from "@/components/studio/ui";
import { changeRole, inviteStaff, removeAccess, type StaffResult } from "./actions";

type Member = {
  userId: string;
  email: string;
  role: "admin" | "editor";
  invitePending: boolean;
  lastSignInAt: string | null;
};

export function StaffManager({
  workspace,
  currentUserId,
  showName,
}: {
  workspace: { id: string; name: string; members: Member[] };
  currentUserId: string;
  showName: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "editor">("editor");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<StaffResult>, after?: () => void) {
    startTransition(async () => {
      const result = await action();
      setMessage(result.ok ? { ok: true, text: result.message ?? "Done." } : { ok: false, text: result.error });
      if (result.ok) {
        after?.();
        router.refresh();
      }
    });
  }

  return (
    <div className="mt-6 space-y-6">
      {showName ? <h2 className="text-lg font-semibold text-stone-900">{workspace.name}</h2> : null}

      <form
        className={`${card} space-y-3`}
        onSubmit={(e) => {
          e.preventDefault();
          run(() => inviteStaff(workspace.id, email, role), () => setEmail(""));
        }}
      >
        <h3 className="text-sm font-semibold text-stone-900">Invite someone</h3>
        <div className="flex flex-wrap gap-2">
          <input
            type="email"
            required
            aria-label="Email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={`${inputClass} min-w-56 flex-1`}
          />
          <select
            aria-label="Role"
            value={role}
            onChange={(e) => setRole(e.target.value as "admin" | "editor")}
            className="rounded-lg border border-stone-300 bg-white px-3 py-2"
          >
            <option value="editor">Editor</option>
            <option value="admin">Admin</option>
          </select>
          <button type="submit" className={buttonPrimary} disabled={pending}>
            {pending ? "Sending…" : "Send invitation"}
          </button>
        </div>
        <p className="text-xs text-stone-500">They get an email with a link to set their password.</p>
      </form>

      {message ? (
        <p role="status" className={`text-sm ${message.ok ? "text-green-700" : "text-red-700"}`}>
          {message.text}
        </p>
      ) : null}

      <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {workspace.members.map((m) => (
          <li key={m.userId} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-stone-900">
                {m.email}
                {m.userId === currentUserId ? <span className="ml-2 text-xs font-normal text-stone-500">you</span> : null}
              </p>
              <p className="text-xs text-stone-500">
                {m.invitePending ? (
                  "Invitation not accepted yet"
                ) : (
                  <>
                    Last signed in <LocalTime iso={m.lastSignInAt} />
                  </>
                )}
              </p>
            </div>
            <select
              aria-label={`Role for ${m.email}`}
              value={m.role}
              disabled={pending}
              onChange={(e) => run(() => changeRole(workspace.id, m.userId, e.target.value))}
              className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-sm"
            >
              <option value="editor">Editor</option>
              <option value="admin">Admin</option>
            </select>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (window.confirm(`Remove ${m.email}'s access to the Studio?`)) {
                  run(() => removeAccess(workspace.id, m.userId));
                }
              }}
              className="rounded-lg border border-red-200 px-2 py-1 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
