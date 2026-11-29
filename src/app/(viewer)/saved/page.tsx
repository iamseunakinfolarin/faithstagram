import type { Metadata } from "next";
import { getSavedPage } from "@/lib/viewer/data";
import { SavedList } from "@/components/viewer/saved-list";

export const metadata: Metadata = { title: "Saved" };
export const dynamic = "force-dynamic";

export default async function SavedPage() {
  const page = await getSavedPage(0);
  return (
    <>
      <header className="sticky top-[env(safe-area-inset-top)] z-30 border-b border-line/60 bg-night/95 px-4 py-3 backdrop-blur">
        <h1 className="font-display text-2xl text-ink">Saved</h1>
      </header>
      <SavedList initialItems={page.items} initialOffset={page.nextOffset} />
    </>
  );
}
