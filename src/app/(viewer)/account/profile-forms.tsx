"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { MIN_AGE, normalizeHandle, suggestHandle } from "@/lib/accounts";
import { errorClass, fieldClass, hintClass, labelClass, noteClass, primaryButton } from "@/components/viewer/form-ui";
import { createProfile, updateProfile, type FormState } from "./actions";

const initial: FormState = { error: null };

/** The latest date of birth allowed today, as YYYY-MM-DD (13 years ago). */
function latestBirthDate(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - MIN_AGE);
  return d.toISOString().slice(0, 10);
}

export function ProfileSetupForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(createProfile, initial);
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [handleTouched, setHandleTouched] = useState(false);
  const [maxDate] = useState(latestBirthDate);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <div className="space-y-1.5">
        <label htmlFor="display_name" className={labelClass}>
          Your name
        </label>
        <input
          id="display_name"
          name="display_name"
          required
          maxLength={50}
          autoComplete="name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!handleTouched) setHandle(suggestHandle(e.target.value));
          }}
          className={fieldClass}
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="handle" className={labelClass}>
          Handle
        </label>
        <div className="flex items-center gap-1">
          <span className="text-ink-3">@</span>
          <input
            id="handle"
            name="handle"
            required
            minLength={3}
            maxLength={30}
            autoCapitalize="none"
            autoCorrect="off"
            value={handle}
            onChange={(e) => {
              setHandleTouched(true);
              setHandle(normalizeHandle(e.target.value));
            }}
            className={fieldClass}
          />
        </div>
        <p className={hintClass}>Letters, numbers and underscores. People will see this.</p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="born_on" className={labelClass}>
          Date of birth
        </label>
        <input id="born_on" name="born_on" type="date" required max={maxDate} min="1900-01-01" className={fieldClass} />
        <p className={hintClass}>
          Kept private. You need to be {MIN_AGE} or older; under-18s get extra privacy by default.
        </p>
      </div>
      {state.error ? (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className={primaryButton}>
        {pending ? "Saving…" : "Continue"}
      </button>
    </form>
  );
}

export function EditProfileForm({ displayName, bio }: { displayName: string; bio: string | null }) {
  const [state, action, pending] = useActionState(updateProfile, initial);
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="edit_name" className={labelClass}>
          Name
        </label>
        <input id="edit_name" name="display_name" required maxLength={50} defaultValue={displayName} className={fieldClass} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="edit_bio" className={labelClass}>
          Bio
        </label>
        <textarea id="edit_bio" name="bio" rows={3} maxLength={160} defaultValue={bio ?? ""} className={fieldClass} />
      </div>
      {state.error ? (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      ) : null}
      {state.done ? (
        <p role="status" className={noteClass}>
          Saved.{" "}
          <Link href="/" className="font-semibold text-accent-ink underline">
            Back to the feed
          </Link>
        </p>
      ) : null}
      <button type="submit" disabled={pending} className={primaryButton}>
        {pending ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}
