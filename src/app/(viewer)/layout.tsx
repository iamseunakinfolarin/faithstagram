import type { Viewport } from "next";
import { BACKGROUND } from "@/lib/brand";
import { BottomBar } from "@/components/viewer/bottom-bar";
import { IosInstallSheet } from "@/components/viewer/install-prompt";
import { ViewerProviders } from "@/components/viewer/providers";

export const viewport: Viewport = {
  themeColor: BACKGROUND,
  colorScheme: "dark",
  viewportFit: "cover",
};

/** The guest app: a 480 px column on any screen, dark, with the bottom bar. */
export default function ViewerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-night text-ink">
      <ViewerProviders>
        <main className="mx-auto min-h-dvh w-full max-w-[480px] pb-[calc(56px+env(safe-area-inset-bottom))]">
          {children}
        </main>
        <BottomBar />
        <IosInstallSheet />
      </ViewerProviders>
    </div>
  );
}
