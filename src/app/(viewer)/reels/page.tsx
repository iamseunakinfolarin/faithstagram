import type { Metadata } from "next";
import { getFeedPage } from "@/lib/viewer/data";
import { ReelsFeed } from "@/components/viewer/reels-feed";

export const metadata: Metadata = { title: "Reels" };
export const dynamic = "force-dynamic";

export default async function ReelsPage() {
  const page = await getFeedPage("reels");
  return (
    <>
      <h1 className="sr-only">Reels</h1>
      <ReelsFeed initialItems={page.items} initialCursor={page.nextCursor} />
    </>
  );
}
