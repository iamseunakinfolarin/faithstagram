"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { ReelVideo } from "./media";

/**
 * A small set of video players, created once per screen and reused as the
 * guest scrolls, instead of a new player for every post.
 *
 * Why: iPhone only lets a video play with sound if that player was started by
 * a tap. A scroll is not a tap, so brand-new players had to start muted. These
 * players are unlocked by the guest's taps (see PlaybackProvider) and keep
 * that permission while they move from one video to the next.
 *
 * The players sit in a layer behind the posts, positioned over each post's
 * video area; the posts keep their buttons and overlays on top.
 */
const POOL_SIZE = 3;

export type SlotRequest = {
  playbackId: string;
  playing: boolean;
  title: string;
  fit: "cover" | "contain";
  loop?: boolean;
};

type Slot = { owner: string | null; request: SlotRequest | null; target: HTMLElement | null; claimedAt: number };
type Box = { top: number; left: number; width: number; height: number };

type PoolContext = {
  claim: (id: string, request: SlotRequest, target: HTMLElement) => void;
  release: (id: string) => void;
  owners: (string | null)[];
};

const Context = createContext<PoolContext | null>(null);

export function VideoPool({ children }: { children: ReactNode }) {
  const container = useRef<HTMLDivElement>(null);
  const [slots, setSlots] = useState<Slot[]>(() =>
    Array.from({ length: POOL_SIZE }, () => ({ owner: null, request: null, target: null, claimedAt: 0 })),
  );
  const [boxes, setBoxes] = useState<(Box | null)[]>(() => Array(POOL_SIZE).fill(null));

  const claim = useCallback((id: string, request: SlotRequest, target: HTMLElement) => {
    setSlots((current) => {
      let index = current.findIndex((s) => s.owner === id);
      if (index < 0) index = current.findIndex((s) => s.owner === null);
      if (index < 0) {
        // Take the slot used longest ago that is not playing.
        let best = -1;
        current.forEach((s, i) => {
          if (s.request?.playing) return;
          if (best < 0 || s.claimedAt < current[best].claimedAt) best = i;
        });
        index = best;
      }
      if (index < 0) return current; // all busy playing: the post shows its thumbnail
      const prev = current[index];
      const same =
        prev.owner === id &&
        prev.target === target &&
        prev.request?.playbackId === request.playbackId &&
        prev.request?.playing === request.playing &&
        prev.request?.fit === request.fit &&
        prev.request?.title === request.title &&
        prev.request?.loop === request.loop;
      if (same) return current;
      const next = [...current];
      next[index] = { owner: id, request, target, claimedAt: prev.owner === id ? prev.claimedAt : Date.now() };
      return next;
    });
  }, []);

  const release = useCallback((id: string) => {
    setSlots((current) => {
      const index = current.findIndex((s) => s.owner === id);
      if (index < 0) return current;
      const next = [...current];
      // Keep the player (and its unlocked state); just stop and free it.
      next[index] = { ...current[index], owner: null, target: null, request: current[index].request && { ...current[index].request!, playing: false } };
      return next;
    });
  }, []);

  // Place each player over its post's video area.
  const measure = useCallback(() => {
    const root = container.current?.getBoundingClientRect();
    if (!root) return;
    setBoxes(
      slots.map((s) => {
        if (!s.target || !s.target.isConnected) return null;
        const r = s.target.getBoundingClientRect();
        return { top: r.top - root.top, left: r.left - root.left, width: r.width, height: r.height };
      }),
    );
  }, [slots]);

  useLayoutEffect(() => {
    measure();
    const observer = new ResizeObserver(() => measure());
    if (container.current) observer.observe(container.current);
    for (const s of slots) if (s.target) observer.observe(s.target);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [slots, measure]);

  const owners = useMemo(() => slots.map((s) => s.owner), [slots]);
  const value = useMemo(() => ({ claim, release, owners }), [claim, release, owners]);

  return (
    <Context value={value}>
      <div ref={container} className="relative isolate">
        {/* Behind the posts; taps go to the posts above. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          {slots.map((s, i) => {
            const box = boxes[i];
            return (
              <div
                key={i}
                className="absolute overflow-hidden bg-black"
                style={
                  box && s.owner
                    ? { top: box.top, left: box.left, width: box.width, height: box.height }
                    : { top: 0, left: 0, width: 1, height: 1, opacity: 0 }
                }
              >
                {s.request ? (
                  <ReelVideo
                    playbackId={s.request.playbackId}
                    playing={Boolean(s.owner) && s.request.playing}
                    title={s.request.title}
                    fit={s.request.fit}
                    loop={s.request.loop ?? true}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
        {children}
      </div>
    </Context>
  );
}

/**
 * For a post with a video: borrows a pooled player while the post is near the
 * screen. Returns whether a pool exists (if not, the post renders its own
 * player) and whether this post currently has a player.
 */
export function useVideoSlot(
  id: string,
  near: boolean,
  request: SlotRequest | null,
  target: RefObject<HTMLElement | null>,
) {
  const pool = useContext(Context);
  const claim = pool?.claim;
  const release = pool?.release;
  const playbackId = request?.playbackId;
  const playing = request?.playing;
  const title = request?.title;
  const fit = request?.fit;
  const loop = request?.loop;

  useEffect(() => {
    if (!claim || !release) return;
    const el = target.current;
    if (!near || !el || !playbackId) {
      release(id);
      return;
    }
    claim(id, { playbackId, playing: Boolean(playing), title: title ?? "", fit: fit ?? "cover", loop }, el);
  }, [claim, release, id, near, playbackId, playing, title, fit, loop, target]);

  useEffect(() => () => release?.(id), [release, id]);

  return { pooled: Boolean(pool), hasPlayer: Boolean(pool?.owners.includes(id)) };
}
