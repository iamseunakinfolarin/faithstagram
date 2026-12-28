import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { avatarUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { updateChannel } from "../actions";
import { ChannelForm } from "../channel-form";
import { VerifiedToggle } from "../../requests/review-buttons";

export default async function EditChannelPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const staff = await requireStaff();
  const { id } = await params;
  const { created } = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: channel } = await supabase.from("channels").select("*").eq("id", id).maybeSingle();
  if (!channel) notFound();

  const workspaces = staff.memberships.map((m) => ({ id: m.workspaceId, name: m.workspaceName }));

  return (
    <div>
      <Link href="/studio/channels" className="text-sm text-stone-500 hover:text-stone-900">
        ← Channels
      </Link>
      <h1 className="mb-6 mt-2 text-2xl font-semibold text-stone-900">{channel.name}</h1>
      {created ? (
        <p role="status" className="mb-6 max-w-2xl rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
          Channel created.
        </p>
      ) : null}
      <section className="mb-6 flex max-w-2xl flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4">
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            channel.ministry_status === "unclaimed" ? "bg-stone-100 text-stone-700" : "bg-green-100 text-green-800"
          }`}
        >
          {channel.ministry_status === "unclaimed" ? "Unclaimed" : "Claimed"}
        </span>
        <span className="text-sm text-stone-600">
          {channel.verified ? "Verified: shows the gold badge." : "Not verified: no gold badge."}
        </span>
        {staff.isPlatformAdmin ? (
          <div className="ml-auto">
            <VerifiedToggle channelId={channel.id} verified={channel.verified} />
          </div>
        ) : null}
      </section>
      <ChannelForm
        key={channel.updated_at}
        action={updateChannel.bind(null, channel.id)}
        channel={channel}
        workspaces={workspaces}
        avatarSrc={avatarUrl(channel.avatar_path)}
        submitLabel="Save changes"
      />
    </div>
  );
}
