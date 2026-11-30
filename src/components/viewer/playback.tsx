"use client";

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";

type Playback = {
  /** False until the guest's first tap anywhere; then sound stays on until they mute. */
  soundOn: boolean;
  toggleSound: () => void;
  /** The phone refused to start a video with sound: show sound as off until the next tap on a sound button. */
  soundBlocked: () => void;
  /** Only one video or embed plays at a time: the most recently activated. */
  activeId: string | null;
  activate: (id: string) => void;
  release: (id: string) => void;
  /** Story viewer takes over playback while open. */
  paused: boolean;
  setPaused: (paused: boolean) => void;
};

const Context = createContext<Playback | null>(null);

export function PlaybackProvider({ children }: { children: ReactNode }) {
  const [soundOn, setSoundOn] = useState(false);
  // Sound turns on with the guest's first tap. After that only the mute
  // buttons change it, so muting is never undone by the next tap.
  const [touched, setTouched] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (touched) return;
    const unlock = (e: Event) => {
      setTouched(true);
      // A first tap on a mute button is handled by that button.
      if (e.target instanceof Element && e.target.closest("[data-sound-toggle]")) return;
      setSoundOn(true);
    };
    window.addEventListener("pointerdown", unlock, { once: true, capture: true });
    window.addEventListener("keydown", unlock, { once: true, capture: true });
    return () => {
      window.removeEventListener("pointerdown", unlock, { capture: true });
      window.removeEventListener("keydown", unlock, { capture: true });
    };
  }, [touched]);

  const toggleSound = useCallback(() => setSoundOn((on) => !on), []);
  const soundBlocked = useCallback(() => setSoundOn(false), []);
  const activate = useCallback((id: string) => setActiveId(id), []);
  const release = useCallback((id: string) => setActiveId((current) => (current === id ? null : current)), []);

  const value = useMemo(
    () => ({ soundOn, toggleSound, soundBlocked, activeId, activate, release, paused, setPaused }),
    [soundOn, toggleSound, soundBlocked, activeId, activate, release, paused],
  );
  return <Context value={value}>{children}</Context>;
}

export function usePlayback(): Playback {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("usePlayback must be used inside PlaybackProvider");
  return ctx;
}

/**
 * Tracks whether an element is near the screen (to mount heavy players) and
 * mostly on screen (to play). Registers as the active player when visible.
 */
export function useOnScreen<T extends HTMLElement>(name: string, options: { playThreshold?: number } = {}) {
  // Unique per mounted player: the same post can appear more than once in an
  // endless feed, and each copy must play (and stop) on its own.
  const id = `${name}:${useId()}`;
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  const { activeId, activate, release, paused } = usePlayback();
  const threshold = options.playThreshold ?? 0.6;

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const nearObserver = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      rootMargin: "100% 0px",
    });
    const playObserver = new IntersectionObserver(
      ([entry]) => {
        if (entry.intersectionRatio >= threshold) activate(id);
        else release(id);
      },
      { threshold: [0, threshold, 1] },
    );
    nearObserver.observe(node);
    playObserver.observe(node);
    return () => {
      nearObserver.disconnect();
      playObserver.disconnect();
      release(id);
    };
  }, [id, threshold, activate, release]);

  return { ref, near, playing: activeId === id && !paused };
}
