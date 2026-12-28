import { APP_NAME } from "@/lib/brand";
import { HomeFeed, HomeSnap } from "@/components/viewer/home-feed";
import Link from "next/link";
import { AppMark, PersonIcon } from "@/components/viewer/icons";
import { InstallButton } from "@/components/viewer/install-prompt";
import { StoriesRow } from "@/components/viewer/stories";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <>
      <HomeSnap />
      <header data-home-header className="sticky top-[env(safe-area-inset-top)] z-30 flex items-center gap-2 border-b border-line/60 bg-night/95 px-3 py-2.5 backdrop-blur">
        <AppMark />
        <h1 className="font-display text-2xl tracking-tight text-ink">{APP_NAME}</h1>
        <div className="ml-auto flex items-center gap-1">
          <InstallButton />
          <Link href="/account" aria-label="Your account" className="grid h-10 w-10 place-items-center rounded-full text-ink">
            <PersonIcon width={26} height={26} />
          </Link>
        </div>
      </header>
      {/* The top of the page is a snap point too, so scrolling back up rests on the Stories row. */}
      <div className="snap-start">
        <StoriesRow />
      </div>
      {/* The feed loads on the device, which knows what it has already seen. */}
      <HomeFeed />
    </>
  );
}
