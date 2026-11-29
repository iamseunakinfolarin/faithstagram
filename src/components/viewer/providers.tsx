"use client";

import type { ReactNode } from "react";
import { GuestProvider } from "./guest";
import { PlaybackProvider } from "./playback";
import { StoriesProvider } from "./stories";

export function ViewerProviders({ children }: { children: ReactNode }) {
  return (
    <GuestProvider>
      <PlaybackProvider>
        <StoriesProvider>{children}</StoriesProvider>
      </PlaybackProvider>
    </GuestProvider>
  );
}
