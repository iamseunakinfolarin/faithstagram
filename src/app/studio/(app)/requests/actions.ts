"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ReviewResult = { ok: true; message: string } | { ok: false; error: string };

/** Approve or reject a ministry request. The database checks the reviewer is a Faithstagram admin. */
export async function reviewRequest(id: string, approve: boolean, note: string): Promise<ReviewResult> {
  const staff = await requireStaff();
  if (!staff.isPlatformAdmin) return { ok: false, error: "Only Faithstagram admins review ministry requests." };
  const parsed = z.object({ id: z.uuid(), note: z.string().trim().max(1000) }).safeParse({ id, note });
  if (!parsed.success) return { ok: false, error: "Check the note (1,000 characters at most)." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("review_ministry_request", {
    p_id: parsed.data.id,
    p_approve: approve,
    p_note: parsed.data.note || undefined,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/studio/requests");
  revalidatePath("/studio/channels");
  const messages = {
    claim: "Approved. The ministry is claimed and the claimant is its admin.",
    new_ministry: "Approved. The new ministry's page and workspace are ready.",
    removal: "Approved. The page is now hidden.",
  } as const;
  return { ok: true, message: approve ? messages[data.kind] : "Rejected." };
}

/** Set or clear the gold verified badge on a channel. */
export async function setVerified(channelId: string, verified: boolean): Promise<ReviewResult> {
  const staff = await requireStaff();
  if (!staff.isPlatformAdmin) return { ok: false, error: "Only Faithstagram admins verify ministries." };
  if (!z.uuid().safeParse(channelId).success) return { ok: false, error: "Unknown channel." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_channel_verified", { p_channel: channelId, p_verified: verified });
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/studio/channels/${channelId}`);
  return { ok: true, message: verified ? "Verified badge added." : "Verified badge removed." };
}
