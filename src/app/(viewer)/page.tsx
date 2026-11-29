import { APP_NAME } from "@/lib/brand";
import { getFeedPage } from "@/lib/viewer/data";
import { HomeFeed, HomeSnap } from "@/components/viewer/home-feed";
import { AppMark } from "@/components/viewer/icons";
import { InstallButton } from "@/components/viewer/install-prompt";
import { StoriesRow } from "@/components/viewer/stories";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const page = await getFeedPage("home");
  return (
    <>
      <HomeSnap />
      <header data-home-header className="sticky top-[env(safe-area-inset-top)] z-30 flex items-center gap-2 border-b border-line/60 bg-night/95 px-3 py-2.5 backdrop-blur">
        <AppMark />
        <h1 className="font-display text-2xl text-ink">{APP_NAME}</h1>
        <div className="ml-auto">
          <InstallButton />
        </div>
      </header>
      {/* The top of the page is a snap point too, so scrolling back up rests on the Stories row. */}
      <div className="snap-start">
        <StoriesRow />
      </div>
      <HomeFeed initialItems={page.items} initialCursor={page.nextCursor} />
    </>
  );
}
