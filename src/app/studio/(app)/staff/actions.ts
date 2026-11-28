"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type StaffResult = { ok: true; message?: string } | { ok: false; error: string };

const roleSchema = z.enum(["admin", "editor"]);

async function requireAdmin(workspaceId: string) {
  const staff = await requireStaff();
  const membership = staff.memberships.find((m) => m.workspaceId === workspaceId);
  if (!membership || membership.role !== "admin") throw new Error("Only admins can manage staff.");
  return staff;
}

/** Finds an existing account by email (used when the person was invited before). */
async function findUserIdByEmail(email: string): Promise<string | null> {
  const admin = createAdminClient();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data.users.length) return null;
    const match = data.users.find((u) => u.email?.toLowerCase() === email);
    if (match) return match.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

export async function inviteStaff(workspaceId: string, emailInput: string, roleInput: string): Promise<StaffResult> {
  try {
    await requireAdmin(workspaceId);
    const email = z.email().safeParse(emailInput.trim().toLowerCase());
    const role = roleSchema.safeParse(roleInput);
    if (!email.success) return { ok: false, error: "Enter a valid email address." };
    if (!role.success) return { ok: false, error: "Choose admin or editor." };

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    if (!siteUrl) return { ok: false, error: "NEXT_PUBLIC_SITE_URL is not set." };

    // The secret key is used only to send the invitation; the membership row
    // is added with the admin's own session so the audit log records them.
    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email.data, {
      redirectTo: `${siteUrl.replace(/\/$/, "")}/studio/set-password`,
    });

    let userId = data?.user?.id ?? null;
    let message = `Invitation sent to ${email.data}.`;
    if (error) {
      // Someone who already has an account (for example, removed earlier) is
      // simply given access again.
      userId = await findUserIdByEmail(email.data);
      if (!userId) return { ok: false, error: error.message };
      message = `${email.data} already has an account, so they now have access again.`;
    }

    const supabase = await createClient();
    const { error: memberError } = await supabase
      .from("workspace_members")
      .upsert({ workspace_id: workspaceId, user_id: userId!, role: role.data }, { onConflict: "workspace_id,user_id" });
    if (memberError) return { ok: false, error: memberError.message };

    revalidatePath("/studio/staff");
    return { ok: true, message };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not invite." };
  }
}

export async function changeRole(workspaceId: string, userId: string, roleInput: string): Promise<StaffResult> {
  try {
    await requireAdmin(workspaceId);
    const role = roleSchema.safeParse(roleInput);
    if (!role.success || !z.uuid().safeParse(userId).success) return { ok: false, error: "Choose admin or editor." };
    const supabase = await createClient();
    const { error } = await supabase
      .from("workspace_members")
      .update({ role: role.data })
      .eq("workspace_id", workspaceId)
      .eq("user_id", userId);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/studio/staff");
    return { ok: true, message: "Role updated." };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not change the role." };
  }
}

export async function removeAccess(workspaceId: string, userId: string): Promise<StaffResult> {
  try {
    await requireAdmin(workspaceId);
    if (!z.uuid().safeParse(userId).success) return { ok: false, error: "Unknown person." };
    const supabase = await createClient();
    const { error } = await supabase
      .from("workspace_members")
      .delete()
      .eq("workspace_id", workspaceId)
      .eq("user_id", userId);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/studio/staff");
    return { ok: true, message: "Access removed." };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not remove access." };
  }
}
