"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** Shows a UTC timestamp in the viewer's own time zone. */
export function LocalTime({ iso, fallback = "—" }: { iso: string | null | undefined; fallback?: string }) {
  const text = useSyncExternalStore(
    subscribe,
    () =>
      iso
        ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso))
        : fallback,
    () => (iso ? new Date(iso).toISOString().slice(0, 16).replace("T", " ") + " UTC" : fallback),
  );
  return <time dateTime={iso ?? undefined}>{text}</time>;
}

/** "YYYY-MM-DDTHH:mm" in local time, for datetime-local inputs. */
export function toLocalInput(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Converts a datetime-local value (viewer's time zone) to UTC ISO. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** True only in the browser, after hydration. */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
