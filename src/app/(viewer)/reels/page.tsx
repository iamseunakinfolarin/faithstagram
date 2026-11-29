import type { Metadata } from "next";
import { z } from "zod";
import { getFeedPage, getPost } from "@/lib/viewer/data";
import { ReelsFeed } from "@/components/viewer/reels-feed";

export const metadata: Metadata = { title: "Reels" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ start?: string }> };

/** `?start=<post id>` opens Reels at that video (a tap on a Reel in Home). */
export default async function ReelsPage({ searchParams }: Props) {
  const { start } = await searchParams;
  const [page, first] = await Promise.all([
    getFeedPage("reels"),
    start && z.uuid().safeParse(start).success ? getPost(start) : Promise.resolve(null),
  ]);
  const opening = first && (first.format === "video" || first.format === "clip") ? first : null;
  const items = opening
    ? [opening, ...page.items.filter((item) => !("id" in item) || item.id !== opening.id)]
    : page.items;
  return (
    <>
      <h1 className="sr-only">Reels</h1>
      <ReelsFeed key={opening?.id ?? "feed"} initialItems={items} initialCursor={page.nextCursor} />
    </>
  );
}
