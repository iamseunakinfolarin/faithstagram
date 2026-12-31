/* eslint-disable @next/next/no-img-element -- community photos come straight from storage */
import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { CATEGORY_BY_ID, type Category } from "@/lib/community/categories";
import { communityPhotoUrl } from "@/lib/media";
import { createClient } from "@/lib/supabase/server";
import { LocalTime } from "@/components/studio/local-time";
import { card } from "@/components/studio/ui";
import { ModerationButtons } from "./moderation-buttons";

export const metadata: Metadata = { title: "Moderation · Faithstagram Studio" };

const TABS = [
  { key: "waiting", label: "Waiting" },
  { key: "reports", label: "Reported" },
  { key: "featured", label: "Featured" },
  { key: "recent", label: "Recently cleared" },
] as const;

const STATUS = {
  pending: "bg-stone-100 text-stone-700",
  clear: "bg-green-100 text-green-800",
  held: "bg-amber-100 text-amber-800",
  removed: "bg-red-100 text-red-800",
} as const;

type Row = {
  id: string;
  category: Category;
  body: string;
  photo_path: string | null;
  photo_alt: string | null;
  audience: string;
  moderation_status: keyof typeof STATUS;
  moderation_note: string | null;
  moderation_labels: string[];
  featured_at: string | null;
  created_at: string;
  profiles: { handle: string; display_name: string } | null;
  community_reports: { id: string; reason: string; details: string | null; status: string; created_at: string }[];
};

/** Request time, read once per render (kept out of the component body for the purity lint). */
function requestTime(): number {
  return Date.now();
}

const SELECT =
  "id, category, body, photo_path, photo_alt, audience, moderation_status, moderation_note, moderation_labels, featured_at, created_at, " +
  "profiles!community_posts_author_id_fkey ( handle, display_name ), community_reports ( id, reason, details, status, created_at )";

export default async function ModerationPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const staff = await requireStaff();
  if (!staff.isPlatform) return <p className="text-sm text-stone-600">Personal posts are moderated by the Faithstagram team.</p>;
  const requested = (await searchParams).tab;
  const tab = TABS.find((t) => t.key === requested) ?? TABS[0];

  const now = requestTime();
  const supabase = await createClient();
  let query = supabase.from("community_posts").select(SELECT).limit(100);
  if (tab.key === "waiting") {
    // Held and removed posts, plus any still pending after two minutes (the AI check failed or is off).
    query = query
      .or(`moderation_status.in.(held,removed),and(moderation_status.eq.pending,created_at.lt.${new Date(now - 120_000).toISOString()})`)
      .is("moderated_by", null)
      .order("created_at", { ascending: true });
  } else if (tab.key === "featured") {
    query = query.not("featured_at", "is", null).order("featured_at", { ascending: false });
  } else if (tab.key === "recent") {
    query = query.eq("moderation_status", "clear").order("created_at", { ascending: false }).limit(50);
  } else {
    query = query.order("created_at", { ascending: true });
  }
  const { data, error } = await query;
  let rows = (data ?? []) as unknown as Row[];
  if (tab.key === "reports") rows = rows.filter((r) => r.community_reports.some((x) => x.status === "open"));

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-stone-900">Moderation</h1>
        <nav className="flex gap-1 rounded-xl bg-stone-100 p-1 text-sm">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={`/studio/moderation?tab=${t.key}`}
              className={`rounded-lg px-3 py-1.5 ${t.key === tab.key ? "bg-white font-medium shadow-sm" : "text-stone-600"}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </div>
      <p className="text-sm text-stone-600">
        Personal posts the AI held or removed, and posts people reported. Aim to review each within 24 hours. The AI judges tone
        and safety, never doctrine.
      </p>
      {error ? <p className="text-sm text-red-700">Could not load posts: {error.message}</p> : null}
      {!error && rows.length === 0 ? <p className="text-sm text-stone-500">Nothing here. 🙌</p> : null}

      {rows.map((r) => {
        const ageHours = (now - Date.parse(r.created_at)) / 3_600_000;
        const openReports = r.community_reports.filter((x) => x.status === "open");
        return (
          <article key={r.id} className={`${card} space-y-3`}>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS[r.moderation_status]}`}>
                {r.moderation_status}
              </span>
              <span className="font-medium text-stone-900">{CATEGORY_BY_ID.get(r.category)?.label}</span>
              {r.profiles ? (
                <Link href={`/u/${r.profiles.handle}`} target="_blank" className="text-stone-600 underline">
                  {r.profiles.display_name} (@{r.profiles.handle})
                </Link>
              ) : null}
              {r.audience === "followers" ? <span className="text-xs text-stone-500">Followers only</span> : null}
              <span className={`ml-auto text-xs ${ageHours > 24 && tab.key === "waiting" ? "font-semibold text-red-700" : "text-stone-500"}`}>
                <LocalTime iso={r.created_at} />
                {ageHours > 24 && tab.key === "waiting" ? " · over 24 hours" : ""}
              </span>
            </div>
            <p className="whitespace-pre-line text-sm text-stone-900">{r.body}</p>
            {r.photo_path ? (
              <img src={communityPhotoUrl(r.photo_path)!} alt={r.photo_alt ?? ""} className="max-h-72 rounded-lg border border-stone-200" />
            ) : null}
            {r.moderation_labels.length || r.moderation_note ? (
              <p className="text-xs text-stone-600">
                {r.moderation_labels.length ? <span className="font-medium">AI: {r.moderation_labels.join(", ")}. </span> : null}
                {r.moderation_note ? <>Note shown to the author: “{r.moderation_note}”</> : null}
              </p>
            ) : null}
            {openReports.length ? (
              <ul className="space-y-1 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                {openReports.map((x) => (
                  <li key={x.id}>
                    Report: <span className="font-medium">{x.reason.replace("_", " ")}</span>
                    {x.details ? ` · “${x.details}”` : ""}
                  </li>
                ))}
              </ul>
            ) : null}
            <ModerationButtons id={r.id} status={r.moderation_status} featured={Boolean(r.featured_at)} />
          </article>
        );
      })}
    </div>
  );
}
