"use client";

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";

type Playback = {
  /** False until the guest's first tap anywhere; then sound stays on until they mute. */
  soundOn: boolean;
  toggleSound: () => void;
  /**
   * The playing video was refused sound by the phone and runs muted for now.
   * The sound setting itself stays on; the next tap anywhere brings sound back.
   */
  blockedActive: boolean;
  setBlockedActive: (blocked: boolean) => void;
  /** Runs `fn` inside the guest's next tap or key press (when phones allow sound). Returns a cancel function. */
  onNextGesture: (fn: () => void) => () => void;
  /**
   * Registers a video player to be unlocked by the guest's taps: iPhone lets a
   * player play with sound only after it was started inside a tap, and then
   * keeps allowing it. Returns an unregister function.
   */
  registerUnlock: (el: HTMLMediaElement | { play: () => Promise<void> | void; pause: () => void; paused: boolean }) => () => void;
  /** False until the guest's first tap: sound cannot start before it. */
  touched: boolean;
  /**
   * Shared play setting: on by default, so videos play as they scroll into
   * view. Pausing any video turns it off for every following video; playing
   * one turns it back on.
   */
  autoplay: boolean;
  setAutoplay: (on: boolean) => void;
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
  const [blockedActive, setBlockedActive] = useState(false);
  const [autoplay, setAutoplay] = useState(true);
  const gestureQueue = useRef(new Set<() => void>());
  type Unlockable = { play: () => Promise<void> | void; pause: () => void; paused: boolean };
  const toUnlock = useRef(new Set<Unlockable>());
  const unlocked = useRef(new WeakSet<Unlockable>());

  // Phones allow a video's sound to start only inside a tap or key press, so
  // pending "turn sound back on" jobs run there, before the tap's own handler.
  useEffect(() => {
    const run = () => {
      const jobs = [...gestureQueue.current];
      gestureQueue.current.clear();
      for (const job of jobs) job();
      // Unlock waiting players: start each inside this tap, and stop the ones
      // that were not playing straight away (nothing is heard or shown).
      for (const el of [...toUnlock.current]) {
        if (unlocked.current.has(el)) continue;
        unlocked.current.add(el);
        toUnlock.current.delete(el);
        if (!el.paused) continue;
        try {
          const attempt = el.play();
          if (attempt && typeof attempt.catch === "function") attempt.catch(() => undefined);
          el.pause();
        } catch {
          // A player that cannot start yet is tried again on the next tap.
          unlocked.current.delete(el);
          toUnlock.current.add(el);
        }
      }
    };
    const opts = { capture: true } as const;
    window.addEventListener("pointerup", run, opts);
    window.addEventListener("touchend", run, opts);
    window.addEventListener("keydown", run, opts);
    return () => {
      window.removeEventListener("pointerup", run, opts);
      window.removeEventListener("touchend", run, opts);
      window.removeEventListener("keydown", run, opts);
    };
  }, []);
  const registerUnlock = useCallback((el: Unlockable) => {
    if (!unlocked.current.has(el)) toUnlock.current.add(el);
    return () => {
      toUnlock.current.delete(el);
    };
  }, []);
  const onNextGesture = useCallback((fn: () => void) => {
    gestureQueue.current.add(fn);
    return () => {
      gestureQueue.current.delete(fn);
    };
  }, []);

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
  const activate = useCallback((id: string) => setActiveId(id), []);
  const release = useCallback((id: string) => setActiveId((current) => (current === id ? null : current)), []);

  const value = useMemo(
    () => ({
      soundOn,
      toggleSound,
      blockedActive,
      setBlockedActive,
      onNextGesture,
      registerUnlock,
      touched,
      autoplay,
      setAutoplay,
      activeId,
      activate,
      release,
      paused,
      setPaused,
    }),
    [soundOn, toggleSound, blockedActive, onNextGesture, registerUnlock, touched, autoplay, activeId, activate, release, paused],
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
