"use client";

import Image from "next/image";
import { useActionState, useState } from "react";
import type { Tables } from "@/lib/database.types";
import type { ChannelFormState } from "./actions";

type Action = (state: ChannelFormState, formData: FormData) => Promise<ChannelFormState>;

const initialState: ChannelFormState = { error: null, fieldErrors: {} };

const inputClass =
  "block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-stone-900 shadow-sm focus:border-stone-900 focus:outline-none focus:ring-1 focus:ring-stone-900";

function Field({
  label,
  name,
  error,
  hint,
  children,
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={name} className="block text-sm font-medium text-stone-700">
        {label}
      </label>
      {children}
      {hint && !error ? <p className="text-xs text-stone-500">{hint}</p> : null}
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
    </div>
  );
}

export function ChannelForm({
  action,
  channel,
  workspaces,
  avatarSrc,
  submitLabel,
}: {
  action: Action;
  channel?: Tables<"channels">;
  workspaces: { id: string; name: string }[];
  avatarSrc?: string | null;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialState);
  const [kind, setKind] = useState(channel?.kind ?? "original");
  const [preview, setPreview] = useState<string | null>(null);
  const errors = state.fieldErrors;
  const shownAvatar = preview ?? avatarSrc ?? null;

  return (
    <form action={formAction} className="max-w-2xl space-y-6">
      {state.error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}
      {state.saved ? (
        <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
          Saved.
        </p>
      ) : null}

      <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6">
        <div className="flex items-center gap-4">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full bg-stone-200">
            {shownAvatar ? (
              <Image src={shownAvatar} alt="" fill sizes="80px" className="object-cover" unoptimized={Boolean(preview)} />
            ) : null}
          </div>
          <div className="space-y-1">
            <label htmlFor="avatar" className="block text-sm font-medium text-stone-700">
              Photo
            </label>
            <input
              id="avatar"
              name="avatar"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0];
                setPreview(file ? URL.createObjectURL(file) : null);
              }}
              className="block text-sm text-stone-700 file:mr-3 file:rounded-lg file:border-0 file:bg-stone-100 file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-stone-200"
            />
            <p className="text-xs text-stone-500">JPEG, PNG or WebP, up to 5 MB. Square works best.</p>
            {errors.avatar ? <p className="text-xs text-red-700">{errors.avatar}</p> : null}
            {channel?.avatar_path ? (
              <label className="flex items-center gap-2 text-xs text-stone-600">
                <input type="checkbox" name="remove_avatar" /> Remove current photo
              </label>
            ) : null}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" name="name" error={errors.name}>
            <input id="name" name="name" required maxLength={60} defaultValue={channel?.name} className={inputClass} />
          </Field>
          <Field label="Handle" name="handle" error={errors.handle} hint="Lowercase letters, numbers and underscores.">
            <div className="flex items-center">
              <span className="mr-1 text-stone-500">@</span>
              <input
                id="handle"
                name="handle"
                required
                pattern="[a-z0-9_]{2,30}"
                defaultValue={channel?.handle}
                className={inputClass}
              />
            </div>
          </Field>
        </div>

        <Field label="Bio" name="bio" error={errors.bio}>
          <textarea id="bio" name="bio" rows={3} maxLength={300} defaultValue={channel?.bio ?? ""} className={inputClass} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          {workspaces.length > 1 ? (
            <Field label="Workspace" name="workspace_id" error={errors.workspace_id}>
              <select id="workspace_id" name="workspace_id" defaultValue={channel?.workspace_id} className={inputClass}>
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <input type="hidden" name="workspace_id" value={channel?.workspace_id ?? workspaces[0]?.id ?? ""} />
          )}
          <Field label="Kind" name="kind" error={errors.kind}>
            <select
              id="kind"
              name="kind"
              value={kind}
              onChange={(event) => setKind(event.target.value as typeof kind)}
              className={inputClass}
            >
              <option value="original">Original</option>
              <option value="curated">Curated</option>
            </select>
          </Field>
          <Field label="Status" name="status" error={errors.status}>
            <select id="status" name="status" defaultValue={channel?.status ?? "active"} className={inputClass}>
              <option value="active">Active</option>
              <option value="hidden">Hidden</option>
            </select>
          </Field>
          <Field
            label="Stories per day"
            name="stories_per_day"
            error={errors.stories_per_day}
            hint={kind === "curated" ? "Curated channels do not run Stories." : undefined}
          >
            <select
              id="stories_per_day"
              name="stories_per_day"
              key={kind}
              defaultValue={kind === "curated" ? 0 : (channel?.stories_per_day ?? 10)}
              disabled={kind === "curated"}
              className={inputClass}
            >
              {Array.from({ length: 21 }, (_, n) => n).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6">
        <h2 className="text-sm font-semibold text-stone-900">Links and contact</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="YouTube channel ID" name="youtube_channel_id" error={errors.youtube_channel_id}>
            <input id="youtube_channel_id" name="youtube_channel_id" defaultValue={channel?.youtube_channel_id ?? ""} className={inputClass} />
          </Field>
          <Field label="TikTok handle" name="tiktok_handle" error={errors.tiktok_handle}>
            <input id="tiktok_handle" name="tiktok_handle" defaultValue={channel?.tiktok_handle ?? ""} className={inputClass} />
          </Field>
          <Field label="Instagram handle" name="instagram_handle" error={errors.instagram_handle}>
            <input id="instagram_handle" name="instagram_handle" defaultValue={channel?.instagram_handle ?? ""} className={inputClass} />
          </Field>
          <Field label="Contact email" name="contact_email" error={errors.contact_email}>
            <input id="contact_email" name="contact_email" type="email" defaultValue={channel?.contact_email ?? ""} className={inputClass} />
          </Field>
        </div>
      </section>

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-stone-900 px-5 py-2 font-medium text-white hover:bg-stone-700 disabled:opacity-60"
      >
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
