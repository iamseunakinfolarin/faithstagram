"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { birthDateProblem, handleProblem, normalizeHandle, safeNext } from "@/lib/accounts";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error: string | null; done?: boolean };

/** Turns database errors into plain sentences. */
function friendly(message: string | undefined, code: string | undefined): string {
  if (code === "23505" || message?.includes("taken") || message?.includes("duplicate")) {
    return message?.includes("profile") ? "You already have a profile." : "That handle is taken. Try another.";
  }
  if (message && !message.includes("violates") && message.length < 160) return message;
  return "Something went wrong. Please try again.";
}

export async function createProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const handle = normalizeHandle(String(formData.get("handle") ?? ""));
  const displayName = String(formData.get("display_name") ?? "").trim();
  const bornOn = String(formData.get("born_on") ?? "");
  const next = safeNext(String(formData.get("next") ?? ""));

  if (!displayName) return { error: "Enter your name." };
  if (displayName.length > 50) return { error: "Keep your name under 50 characters." };
  const problem = handleProblem(handle) ?? birthDateProblem(bornOn);
  if (problem) return { error: problem };

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_profile", {
    p_handle: handle,
    p_display_name: displayName,
    p_born_on: bornOn,
  });
  if (error) return { error: friendly(error.message, error.code) };
  revalidatePath("/account");
  redirect(next);
}

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const displayName = String(formData.get("display_name") ?? "").trim();
  const bio = String(formData.get("bio") ?? "").trim();
  if (!displayName) return { error: "Enter your name." };
  if (displayName.length > 50) return { error: "Keep your name under 50 characters." };
  if (bio.length > 160) return { error: "Keep your bio under 160 characters." };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return { error: "Sign in again to make changes." };
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName, bio: bio || null })
    .eq("user_id", userId);
  if (error) return { error: friendly(error.message, error.code) };
  revalidatePath("/account");
  return { error: null, done: true };
}

export async function signOutOfAccount() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/account");
}

export async function withdrawRequest(id: string): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.from("ministry_requests").delete().eq("id", id).eq("status", "pending");
  if (error) return { error: friendly(error.message, error.code) };
  revalidatePath("/account");
  return { error: null, done: true };
}
