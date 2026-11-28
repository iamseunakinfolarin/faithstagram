import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

export type StaffMembership = {
  workspaceId: string;
  workspaceName: string;
  role: Database["public"]["Enums"]["member_role"];
};

export type Staff = {
  userId: string;
  email: string | null;
  memberships: StaffMembership[];
};

/**
 * The signed-in staff member, or null. Verifies the JWT (getClaims), rejects
 * anonymous guest sessions, and requires at least one workspace membership.
 * Cached per request.
 */
export const getStaff = cache(async (): Promise<Staff | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub || claims.is_anonymous === true) return null;

  const { data: rows, error: membersError } = await supabase
    .from("workspace_members")
    .select("workspace_id, role, workspaces ( name )")
    .eq("user_id", claims.sub);
  if (membersError || !rows || rows.length === 0) return null;

  return {
    userId: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    memberships: rows.map((row) => ({
      workspaceId: row.workspace_id,
      workspaceName: row.workspaces?.name ?? "Workspace",
      role: row.role,
    })),
  };
});

/** Use at the top of every Studio page, layout and Server Action. */
export async function requireStaff(): Promise<Staff> {
  const staff = await getStaff();
  if (!staff) redirect("/studio/login");
  return staff;
}
