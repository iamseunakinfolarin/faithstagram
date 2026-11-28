import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StaffManager } from "./staff-manager";

export default async function StaffPage() {
  const staff = await requireStaff();
  const adminOf = staff.memberships.filter((m) => m.role === "admin");

  if (adminOf.length === 0) {
    return (
      <div className="max-w-xl">
        <h1 className="text-2xl font-semibold text-stone-900">Staff</h1>
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-8 text-stone-600">
          <p className="font-medium text-stone-900">Only admins can manage staff.</p>
          <p className="mt-1 text-sm">Ask an admin if someone needs access to the Studio.</p>
        </div>
      </div>
    );
  }

  const supabase = await createClient();
  const workspaces = await Promise.all(
    adminOf.map(async (m) => {
      const { data } = await supabase.rpc("workspace_staff", { p_workspace_id: m.workspaceId });
      return {
        id: m.workspaceId,
        name: m.workspaceName,
        members: (data ?? []).map((row) => ({
          userId: row.user_id,
          email: row.email,
          role: row.role,
          invitePending: row.invite_pending,
          lastSignInAt: row.last_sign_in_at,
        })),
      };
    }),
  );

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-semibold text-stone-900">Staff</h1>
      <p className="mt-1 text-sm text-stone-500">
        Editors can publish and manage Stories. Admins can also manage staff.
      </p>
      {workspaces.map((w) => (
        <StaffManager key={w.id} workspace={w} currentUserId={staff.userId} showName={workspaces.length > 1} />
      ))}
    </div>
  );
}
