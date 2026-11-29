"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { error: string | null; email: string };

const LoginSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
  next: z.string().optional(),
});

/** Only allow redirects back into the Studio. */
function safeNext(next: string | undefined): string {
  if (next && next.startsWith("/studio") && !next.startsWith("//") && next !== "/studio/login") {
    return next;
  }
  return "/studio";
}

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = LoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });
  const email = String(formData.get("email") ?? "");
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check your details.", email };
  }

  // Cloudflare Turnstile adds this field to the form; Supabase checks it.
  const captchaToken = String(formData.get("cf-turnstile-response") ?? "") || undefined;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
    options: captchaToken ? { captchaToken } : undefined,
  });
  if (error?.code === "captcha_failed") {
    return { error: "The security check failed. Wait a moment and try again.", email };
  }
  if (error || !data.user) {
    return { error: "That email and password do not match a staff account.", email };
  }

  const { count } = await supabase
    .from("workspace_members")
    .select("workspace_id", { count: "exact", head: true })
    .eq("user_id", data.user.id);
  if (!count) {
    await supabase.auth.signOut();
    return { error: "This account is not a member of any workspace yet. Ask an admin to add you.", email };
  }

  redirect(safeNext(parsed.data.next));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/studio/login");
}
