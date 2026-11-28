import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NewPostForm } from "./new-post-form";

export default async function NewPostPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const staff = await requireStaff();
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data: channels } = await supabase
    .from("channels")
    .select("id, name, handle, kind, status")
    .in("workspace_id", staff.memberships.map((m) => m.workspaceId))
    .order("name");

  return (
    <div className="max-w-3xl">
      <Link href="/studio/queue" className="text-sm text-stone-500 hover:text-stone-900">
        ← Queue
      </Link>
      <h1 className="mb-2 mt-2 text-2xl font-semibold text-stone-900">New post</h1>
      <p className="mb-6 text-sm text-stone-500">
        Photos, carousels, cards and Reels go on Original channels. Clips go on curated channels.
      </p>
      {error ? (
        <p role="alert" className="mb-6 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error === "choose" ? "Choose a format and a channel." : `Could not create the post: ${error}`}
        </p>
      ) : null}
      <NewPostForm channels={channels ?? []} />
    </div>
  );
}
