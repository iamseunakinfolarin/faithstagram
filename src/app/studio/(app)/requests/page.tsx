import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { emailMatchesWebsite } from "@/lib/accounts";
import { createClient } from "@/lib/supabase/server";
import { LocalTime } from "@/components/studio/local-time";
import { card } from "@/components/studio/ui";
import { ReviewButtons } from "./review-buttons";

export const metadata: Metadata = { title: "Ministry requests · Faithstagram Studio" };

const KIND = {
  claim: { label: "Claim", style: "bg-sky-100 text-sky-800" },
  new_ministry: { label: "New ministry", style: "bg-violet-100 text-violet-800" },
  removal: { label: "Removal", style: "bg-amber-100 text-amber-800" },
} as const;

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const staff = await requireStaff();
  if (!staff.isPlatform) {
    return <p className="text-sm text-stone-600">Ministry requests are reviewed by the Faithstagram team.</p>;
  }
  const showReviewed = (await searchParams).show === "reviewed";

  const supabase = await createClient();
  let query = supabase
    .from("ministry_requests")
    .select(
      "id, kind, status, requester_id, requester_email, ministry_name, proposed_handle, website, contact_name, contact_role, evidence, verification_code, review_note, created_at, reviewed_at, " +
        "channels!ministry_requests_channel_id_fkey ( handle, name ), " +
        "result:channels!ministry_requests_result_channel_id_fkey ( handle )",
    )
    .order("created_at", { ascending: showReviewed ? false : true })
    .limit(100);
  query = showReviewed ? query.neq("status", "pending") : query.eq("status", "pending");
  const { data, error } = await query;
  const rows = (data ?? []) as unknown as Array<{
    id: string;
    kind: keyof typeof KIND;
    status: "pending" | "approved" | "rejected";
    requester_id: string;
    requester_email: string | null;
    ministry_name: string;
    proposed_handle: string | null;
    website: string | null;
    contact_name: string;
    contact_role: string;
    evidence: string | null;
    verification_code: string;
    review_note: string | null;
    created_at: string;
    reviewed_at: string | null;
    channels: { handle: string; name: string } | null;
    result: { handle: string } | null;
  }>;

  const requesterIds = [...new Set(rows.map((r) => r.requester_id))];
  const { data: profiles } = requesterIds.length
    ? await supabase.from("profiles").select("user_id, handle, display_name").in("user_id", requesterIds)
    : { data: [] };
  const profileOf = new Map((profiles ?? []).map((p) => [p.user_id, p]));

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-stone-900">Ministry requests</h1>
        <nav className="flex gap-1 rounded-xl bg-stone-100 p-1 text-sm">
          <Link
            href="/studio/requests"
            className={`rounded-lg px-3 py-1.5 ${!showReviewed ? "bg-white font-medium shadow-sm" : "text-stone-600"}`}
          >
            Waiting
          </Link>
          <Link
            href="/studio/requests?show=reviewed"
            className={`rounded-lg px-3 py-1.5 ${showReviewed ? "bg-white font-medium shadow-sm" : "text-stone-600"}`}
          >
            Reviewed
          </Link>
        </nav>
      </div>
      <p className="text-sm text-stone-600">
        Claims, new ministries and removal requests from people with Faithstagram accounts. Approving a claim gives the
        ministry its own workspace with the requester as admin and removes the Unclaimed tag.
      </p>
      {error ? <p className="text-sm text-red-700">Could not load requests: {error.message}</p> : null}
      {!error && rows.length === 0 ? (
        <p className="text-sm text-stone-500">{showReviewed ? "Nothing reviewed yet." : "No requests waiting. 🙌"}</p>
      ) : null}

      {rows.map((r) => {
        const person = profileOf.get(r.requester_id);
        const domainMatch = emailMatchesWebsite(r.requester_email, r.website);
        return (
          <article key={r.id} className={`${card} space-y-4`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${KIND[r.kind].style}`}>{KIND[r.kind].label}</span>
              <h2 className="text-lg font-semibold text-stone-900">{r.ministry_name}</h2>
              {r.channels ? (
                <Link href={`/c/${r.channels.handle}`} className="text-sm text-stone-500 underline" target="_blank">
                  @{r.channels.handle}
                </Link>
              ) : r.proposed_handle ? (
                <span className="text-sm text-stone-500">wants @{r.proposed_handle}</span>
              ) : null}
              <span className="ml-auto text-xs text-stone-500">
                <LocalTime iso={r.created_at} />
              </span>
            </div>

            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-stone-500">Requester</dt>
                <dd className="text-stone-900">
                  {r.contact_name}, {r.contact_role}
                  {person ? <span className="text-stone-500"> (@{person.handle})</span> : null}
                </dd>
              </div>
              <div>
                <dt className="text-stone-500">Account email (checked by Faithstagram)</dt>
                <dd className="text-stone-900">
                  {r.requester_email ?? "Unknown"}{" "}
                  {domainMatch ? (
                    <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                      Matches website
                    </span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-stone-500">Website</dt>
                <dd>
                  {r.website ? (
                    <a href={r.website} target="_blank" rel="noopener noreferrer" className="text-stone-900 underline">
                      {r.website}
                    </a>
                  ) : (
                    <span className="text-stone-500">None given</span>
                  )}
                </dd>
              </div>
              {r.kind === "claim" ? (
                <div>
                  <dt className="text-stone-500">Verification code</dt>
                  <dd className="font-mono text-stone-900">{r.verification_code}</dd>
                </div>
              ) : null}
            </dl>
            {r.evidence ? (
              <div className="rounded-lg bg-stone-50 p-3 text-sm whitespace-pre-line text-stone-800">{r.evidence}</div>
            ) : null}

            {r.status === "pending" ? (
              <ReviewButtons id={r.id} canReview={staff.isPlatformAdmin} />
            ) : (
              <p className="text-sm text-stone-600">
                <span className="font-medium capitalize">{r.status}</span>
                {r.reviewed_at ? (
                  <>
                    {" "}
                    on <LocalTime iso={r.reviewed_at} />
                  </>
                ) : null}
                {r.result && r.status === "approved" && r.kind !== "removal" ? (
                  <>
                    {" · "}
                    <Link href={`/c/${r.result.handle}`} className="underline">
                      @{r.result.handle}
                    </Link>
                  </>
                ) : null}
                {r.review_note ? <span className="block text-stone-500">Note: {r.review_note}</span> : null}
              </p>
            )}
          </article>
        );
      })}
    </div>
  );
}
