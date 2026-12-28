"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { normalizeHandle, suggestHandle } from "@/lib/accounts";
import { errorClass, fieldClass, hintClass, labelClass, noteClass, primaryButton } from "@/components/viewer/form-ui";
import { sendChannelRequest, sendNewMinistryRequest, type RequestState } from "./actions";

const initial: RequestState = { error: null };

function AboutYou() {
  return (
    <>
      <div className="space-y-1.5">
        <label htmlFor="contact_name" className={labelClass}>
          Your full name
        </label>
        <input id="contact_name" name="contact_name" required maxLength={80} autoComplete="name" className={fieldClass} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="contact_role" className={labelClass}>
          Your role at the ministry
        </label>
        <input
          id="contact_role"
          name="contact_role"
          required
          maxLength={80}
          placeholder="Senior pastor, media lead, administrator…"
          className={fieldClass}
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="website" className={labelClass}>
          Ministry website
        </label>
        <input id="website" name="website" inputMode="url" placeholder="gracechurch.org" className={fieldClass} />
        <p className={hintClass}>If your account email is at this website&apos;s domain, we can confirm you faster.</p>
      </div>
    </>
  );
}

function Done({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <h2 className="font-display text-2xl text-ink">{title}</h2>
      <div className={`${noteClass} space-y-2`}>{children}</div>
      <Link href="/account" className="text-sm font-semibold text-accent-ink underline">
        See your requests
      </Link>
    </div>
  );
}

export function ClaimForm({ channelId, ministryName }: { channelId: string; ministryName: string }) {
  const [state, action, pending] = useActionState(sendChannelRequest, initial);
  const [kind, setKind] = useState<"claim" | "removal">("claim");

  if (state.kind === "claim" && state.code) {
    return (
      <Done title="Claim sent">
        <p>Thank you. Our team reviews claims within a few days.</p>
        <p>
          To speed it up, post this code on {ministryName}&apos;s website or an official social account, then tell us where:
        </p>
        <p className="text-center font-mono text-2xl font-semibold tracking-widest text-ink">{state.code}</p>
      </Done>
    );
  }
  if (state.kind === "removal") {
    return (
      <Done title="Request sent">
        <p>Thank you. Our team will review it and remove {ministryName}&apos;s page if the request is confirmed.</p>
      </Done>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="channel_id" value={channelId} />
      <input type="hidden" name="ministry_name" value={ministryName} />
      <fieldset className="space-y-2">
        <legend className={labelClass}>What would you like to do?</legend>
        {(
          [
            ["claim", "Claim this page", "Run it yourself: post, manage Stories and get the Unclaimed tag removed."],
            ["removal", "Remove this page", "Take this ministry's content off Faithstagram."],
          ] as const
        ).map(([value, title, text]) => (
          <label
            key={value}
            className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${kind === value ? "border-ink" : "border-line"}`}
          >
            <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="mt-1" />
            <span>
              <span className="block text-sm font-semibold text-ink">{title}</span>
              <span className="block text-xs text-ink-2">{text}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <AboutYou />
      <div className="space-y-1.5">
        <label htmlFor="evidence" className={labelClass}>
          How can we confirm you&apos;re with {ministryName}?
        </label>
        <textarea
          id="evidence"
          name="evidence"
          rows={4}
          maxLength={2000}
          placeholder="Links to the ministry's official accounts, a staff page listing you, or anything else that helps."
          className={fieldClass}
        />
      </div>
      {state.error ? (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className={primaryButton}>
        {pending ? "Sending…" : kind === "claim" ? "Send claim" : "Send removal request"}
      </button>
    </form>
  );
}

export function NewMinistryForm() {
  const [state, action, pending] = useActionState(sendNewMinistryRequest, initial);
  const [handle, setHandle] = useState("");
  const [touched, setTouched] = useState(false);

  if (state.kind === "new_ministry") {
    return (
      <Done title="Application sent">
        <p>Thank you. Our team reviews new ministries within a few days. Once approved, you&apos;ll manage the page in Studio.</p>
      </Done>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="ministry_name" className={labelClass}>
          Ministry name
        </label>
        <input
          id="ministry_name"
          name="ministry_name"
          required
          maxLength={60}
          onChange={(e) => {
            if (!touched) setHandle(suggestHandle(e.target.value));
          }}
          className={fieldClass}
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="proposed_handle" className={labelClass}>
          Handle
        </label>
        <div className="flex items-center gap-1">
          <span className="text-ink-3">@</span>
          <input
            id="proposed_handle"
            name="proposed_handle"
            required
            minLength={3}
            maxLength={30}
            autoCapitalize="none"
            value={handle}
            onChange={(e) => {
              setTouched(true);
              setHandle(normalizeHandle(e.target.value));
            }}
            className={fieldClass}
          />
        </div>
      </div>
      <AboutYou />
      <div className="space-y-1.5">
        <label htmlFor="evidence" className={labelClass}>
          Tell us about the ministry
        </label>
        <textarea
          id="evidence"
          name="evidence"
          rows={4}
          maxLength={2000}
          placeholder="Where it is, what it does, and links to its official accounts."
          className={fieldClass}
        />
      </div>
      {state.error ? (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className={primaryButton}>
        {pending ? "Sending…" : "Send application"}
      </button>
    </form>
  );
}
