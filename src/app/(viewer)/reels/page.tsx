import type { Metadata } from "next";
import { z } from "zod";
import { getPost } from "@/lib/viewer/data";
import { ReelsFeed } from "@/components/viewer/reels-feed";

export const metadata: Metadata = { title: "Reels" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ start?: string }> };

/**
 * `?start=<post id>` opens Reels at that video (a tap on a Reel in Home). The
 * rest of the feed loads on the device, which knows what it has already seen.
 */
export default async function ReelsPage({ searchParams }: Props) {
  const { start } = await searchParams;
  const first = start && z.uuid().safeParse(start).success ? await getPost(start) : null;
  const opening = first && (first.format === "video" || first.format === "clip") ? first : null;
  return (
    <>
      <h1 className="sr-only">Reels</h1>
      <ReelsFeed key={opening?.id ?? "feed"} initialItems={opening ? [opening] : []} />
    </>
  );
}
