import type { Viewport } from "next";
import { BACKGROUND } from "@/lib/brand";
import { BottomBar } from "@/components/viewer/bottom-bar";
import { IosInstallSheet } from "@/components/viewer/install-prompt";
import { ViewerProviders } from "@/components/viewer/providers";

export const viewport: Viewport = {
  themeColor: BACKGROUND,
  colorScheme: "light",
  viewportFit: "cover",
};

/**
 * The guest app: a 480 px column on any screen, dark, with the bottom bar.
 * The page draws edge to edge (viewportFit cover, translucent iPhone status
 * bar), so the top is padded by the phone's safe area, with a solid strip
 * behind the clock that scrolling posts pass under. The safe area is zero
 * in a normal browser tab and on most Android phones.
 */
export default function ViewerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-night text-ink">
      <div aria-hidden="true" className="fixed inset-x-0 top-0 z-40 h-[env(safe-area-inset-top)] bg-night" />
      <ViewerProviders>
        <main className="mx-auto min-h-dvh w-full max-w-[480px] pt-[env(safe-area-inset-top)] pb-[calc(56px+env(safe-area-inset-bottom))]">
          {children}
        </main>
        <BottomBar />
        <IosInstallSheet />
      </ViewerProviders>
    </div>
  );
}
