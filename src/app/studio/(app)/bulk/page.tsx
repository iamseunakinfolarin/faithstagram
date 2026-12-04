import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BulkUploader } from "./bulk-uploader";

export const metadata = { title: "Bulk upload" };

export default async function BulkUploadPage() {
  const staff = await requireStaff();
  const supabase = await createClient();
  const { data: channels } = await supabase
    .from("channels")
    .select("id, name, handle")
    .in("workspace_id", staff.memberships.map((m) => m.workspaceId))
    .eq("kind", "original")
    .order("name");

  return (
    <div className="max-w-4xl">
      <Link href="/studio/queue" className="text-sm text-stone-500 hover:text-stone-900">
        ← Queue
      </Link>
      <h1 className="mb-2 mt-2 text-2xl font-semibold text-stone-900">Bulk upload Reels</h1>
      <p className="mb-6 text-sm text-stone-500">
        Drop up to 100 videos, or a whole folder, each 5 minutes or shorter (vertical works best; videos over 3 minutes are not used in Stories). Each one becomes a draft Reel with automatic
        English captions. Add a caption, then publish from here or from the Queue.
      </p>
      <BulkUploader channels={channels ?? []} />
    </div>
  );
}
