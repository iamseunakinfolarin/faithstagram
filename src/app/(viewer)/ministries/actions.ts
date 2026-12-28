"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { handleProblem, normalizeHandle, normalizeWebsite } from "@/lib/accounts";
import { createClient } from "@/lib/supabase/server";

export type RequestState = { error: string | null; code?: string; kind?: "claim" | "removal" | "new_ministry" };

const Common = z.object({
  contact_name: z.string().trim().min(1, "Enter your name.").max(80),
  contact_role: z.string().trim().min(1, "Tell us your role at the ministry.").max(80),
  evidence: z.string().trim().max(2000, "Keep the details under 2,000 characters.").optional(),
  website: z.string().trim().max(300).optional(),
});

function parseWebsite(raw: string | undefined): { website: string | null } | { error: string } {
  try {
    return { website: normalizeWebsite(raw ?? "") };
  } catch (e) {
    return { error: e instanceof Error && e.message.startsWith("Enter") ? e.message : "Enter a valid website address." };
  }
}

function friendly(code: string | undefined, message: string): string {
  if (code === "23505") return "You already have a pending request for this. You can see it on your account page.";
  if (code === "42501") return "This ministry can no longer be claimed, or your account isn't set up yet.";
  return message.length < 160 ? message : "Something went wrong. Please try again.";
}

/** Claim an unclaimed ministry, or ask for its content to be removed. */
export async function sendChannelRequest(_prev: RequestState, formData: FormData): Promise<RequestState> {
  const parsed = Common.extend({
    channel_id: z.uuid(),
    ministry_name: z.string().trim().min(1).max(80),
    kind: z.enum(["claim", "removal"]),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const site = parseWebsite(parsed.data.website);
  if ("error" in site) return { error: site.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ministry_requests")
    .insert({
      kind: parsed.data.kind,
      channel_id: parsed.data.channel_id,
      ministry_name: parsed.data.ministry_name,
      contact_name: parsed.data.contact_name,
      contact_role: parsed.data.contact_role,
      evidence: parsed.data.evidence || null,
      website: site.website,
    })
    .select("verification_code")
    .single();
  if (error) return { error: friendly(error.code, error.message) };
  revalidatePath("/account");
  return { error: null, code: data.verification_code, kind: parsed.data.kind };
}

/** Apply to bring a ministry that is not on Faithstagram yet. */
export async function sendNewMinistryRequest(_prev: RequestState, formData: FormData): Promise<RequestState> {
  const parsed = Common.extend({
    ministry_name: z.string().trim().min(1, "Enter the ministry's name.").max(60, "Keep the name under 60 characters."),
    proposed_handle: z.string(),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const handle = normalizeHandle(parsed.data.proposed_handle);
  const handleError = handleProblem(handle);
  if (handleError) return { error: handleError };
  const site = parseWebsite(parsed.data.website);
  if ("error" in site) return { error: site.error };

  const supabase = await createClient();
  const [{ data: channel }, { data: person }] = await Promise.all([
    supabase.from("channels").select("id").eq("handle", handle).maybeSingle(),
    supabase.from("profiles").select("user_id").eq("handle", handle).maybeSingle(),
  ]);
  if (channel || person) return { error: "That handle is taken. Try another." };

  const { error } = await supabase.from("ministry_requests").insert({
    kind: "new_ministry",
    proposed_handle: handle,
    ministry_name: parsed.data.ministry_name,
    contact_name: parsed.data.contact_name,
    contact_role: parsed.data.contact_role,
    evidence: parsed.data.evidence || null,
    website: site.website,
  });
  if (error) return { error: friendly(error.code, error.message) };
  revalidatePath("/account");
  return { error: null, kind: "new_ministry" };
}
