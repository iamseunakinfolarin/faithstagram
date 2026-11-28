import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createChannel } from "../actions";
import { ChannelForm } from "../channel-form";

export default async function NewChannelPage() {
  const staff = await requireStaff();
  const workspaces = staff.memberships.map((m) => ({ id: m.workspaceId, name: m.workspaceName }));

  return (
    <div>
      <Link href="/studio/channels" className="text-sm text-stone-500 hover:text-stone-900">
        ← Channels
      </Link>
      <h1 className="mb-6 mt-2 text-2xl font-semibold text-stone-900">New channel</h1>
      <ChannelForm action={createChannel} workspaces={workspaces} submitLabel="Create channel" />
    </div>
  );
}
