import Image from "next/image";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { avatarUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export default async function ChannelsPage() {
  await requireStaff();
  const supabase = await createClient();
  const { data: channels, error } = await supabase
    .from("channels")
    .select("id, name, handle, kind, status, stories_per_day, avatar_path")
    .order("kind")
    .order("name");

  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-stone-900">Channels</h1>
        <Link href="/studio/channels/new" className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700">
          New channel
        </Link>
      </div>

      {error ? (
        <p className="mt-6 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Could not load channels: {error.message}</p>
      ) : null}

      <ul className="mt-6 divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {(channels ?? []).map((channel) => {
          const src = avatarUrl(channel.avatar_path);
          return (
            <li key={channel.id}>
              <Link href={`/studio/channels/${channel.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-stone-50">
                <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full bg-stone-200">
                  {src ? <Image src={src} alt="" fill sizes="44px" className="object-cover" /> : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-stone-900">{channel.name}</p>
                  <p className="truncate text-sm text-stone-500">@{channel.handle}</p>
                </div>
                <div className="hidden gap-2 text-xs sm:flex">
                  <span className="rounded-full bg-stone-100 px-2 py-1 capitalize text-stone-700">{channel.kind}</span>
                  {channel.status === "hidden" ? (
                    <span className="rounded-full bg-amber-100 px-2 py-1 text-amber-800">Hidden</span>
                  ) : null}
                  <span className="rounded-full bg-stone-100 px-2 py-1 text-stone-700">{channel.stories_per_day} stories/day</span>
                </div>
              </Link>
            </li>
          );
        })}
        {channels && channels.length === 0 ? <li className="px-4 py-6 text-stone-500">No channels yet.</li> : null}
      </ul>
    </div>
  );
}
