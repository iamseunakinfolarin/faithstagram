"use client";

/* eslint-disable @next/next/no-img-element -- media is already sized WebP from our bucket */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { MuxPlayerCSSProperties, MuxPlayerRefAttributes } from "@mux/mux-player-react";
import { muxThumbnailUrl } from "@/lib/media";
import type { ViewerMedia, ViewerPost } from "@/lib/viewer/data";
import { HeartIcon, PlayIcon, SoundOffIcon, SoundOnIcon } from "./icons";
import { usePlayback } from "./playback";

const MuxPlayer = dynamic(() => import("@mux/mux-player-react"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-black" />,
});

// ---------------------------------------------------------------------------
// Double tap to like (our own photos, cards and Reels only)
// ---------------------------------------------------------------------------
export function DoubleTap({
  onDoubleTap,
  onSingleTap,
  children,
  className,
}: {
  onDoubleTap: () => void;
  onSingleTap?: () => void;
  children: ReactNode;
  className?: string;
}) {
  const last = useRef(0);
  const single = useRef<ReturnType<typeof setTimeout> | null>(null);
  const down = useRef<{ x: number; y: number; t: number } | null>(null);
  const [burst, setBurst] = useState(0);

  return (
    <div
      // Callers may position it themselves (e.g. absolute inset-0 to fill a Reel);
      // otherwise it is relative so the heart can sit on top.
      className={`${/\b(absolute|fixed|sticky)\b/.test(className ?? "") ? "" : "relative"} select-none ${className ?? ""}`}
      onPointerDown={(e) => {
        down.current = { x: e.clientX, y: e.clientY, t: Date.now() };
      }}
      onPointerCancel={() => {
        down.current = null;
      }}
      onPointerUp={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        // Only a quick touch that barely moved is a tap; a swipe to scroll is not.
        const start = down.current;
        down.current = null;
        if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10 || Date.now() - start.t > 500) return;
        const now = Date.now();
        if (now - last.current < 300) {
          if (single.current) clearTimeout(single.current);
          single.current = null;
          last.current = 0;
          setBurst((b) => b + 1);
          onDoubleTap();
        } else {
          last.current = now;
          if (onSingleTap) {
            single.current = setTimeout(() => {
              single.current = null;
              onSingleTap();
            }, 300);
          }
        }
      }}
    >
      {children}
      {burst ? (
        <span
          key={burst}
          className="pointer-events-none absolute inset-0 flex items-center justify-center text-accent"
          style={{ animation: "heart-burst 700ms ease-out forwards" }}
        >
          <HeartIcon filled width={96} height={96} strokeWidth={1.2} />
        </span>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Photos, cards and carousels
// ---------------------------------------------------------------------------
function ratioOf(media: ViewerMedia | undefined): number {
  if (!media?.width || !media.height) return 4 / 5;
  return media.width / media.height;
}

export function PostImage({ media, priority }: { media: ViewerMedia; priority?: boolean }) {
  if (!media.url) return null;
  return (
    <img
      src={media.url}
      srcSet={media.thumbUrl ? `${media.thumbUrl} 360w, ${media.url} 1080w` : undefined}
      sizes="(max-width: 480px) 100vw, 480px"
      width={media.width ?? 1080}
      height={media.height ?? 1350}
      alt={media.alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      className="h-full w-full object-cover"
      draggable={false}
    />
  );
}

export function ImageCarousel({ media, priority }: { media: ViewerMedia[]; priority?: boolean }) {
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const ratio = ratioOf(media[0]);

  return (
    <div className="relative">
      <div
        ref={track}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
        style={{ aspectRatio: `${ratio}` }}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / el.clientWidth));
        }}
        aria-roledescription="carousel"
      >
        {media.map((m, i) => (
          <div
            key={m.id}
            className="h-full w-full shrink-0 snap-center"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${media.length}`}
          >
            <PostImage media={m} priority={priority && i === 0} />
          </div>
        ))}
      </div>
      {media.length > 1 ? (
        <div className="pointer-events-none absolute bottom-2 left-0 right-0 flex justify-center gap-1.5">
          {media.map((m, i) => (
            <span
              key={m.id}
              className={`h-1.5 w-1.5 rounded-full ${i === index ? "bg-accent" : "bg-ink/50"}`}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pause and sound controls for our own videos
// ---------------------------------------------------------------------------

/**
 * Tap to pause or play. The play setting is shared: pause one video and the
 * following ones stay paused too; play one and the following ones play.
 */
export function useTapToPause(playing: boolean) {
  const { autoplay, setAutoplay } = usePlayback();
  return {
    playing: playing && autoplay,
    userPaused: !autoplay,
    toggle: () => setAutoplay(!autoplay),
  };
}

/** Shown in the middle of a video the guest paused. */
export function PausedMark({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <span className="rounded-full bg-black/50 p-4 text-white">
        <PlayIcon width={36} height={36} />
      </span>
    </span>
  );
}

export function SoundButton({ className }: { className?: string }) {
  const { soundOn, toggleSound, blockedActive, touched } = usePlayback();
  // A video the phone started muted shows as muted, though the setting is on.
  const audible = soundOn && !blockedActive;
  // Before the first tap, or while the phone holds sound back, say so plainly.
  const askForTap = !touched || (soundOn && blockedActive);
  return (
    <button
      type="button"
      data-sound-toggle
      onPointerUp={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        // If the phone had muted this video, this same tap has just turned its
        // sound back on (see onNextGesture), so leave the setting as it is.
        if (soundOn && blockedActive) return;
        toggleSound();
      }}
      aria-label={askForTap ? "Tap for sound" : audible ? "Mute" : "Turn sound on"}
      aria-pressed={!audible}
      className={`flex items-center gap-1.5 rounded-full bg-black/60 text-white ${askForTap ? "py-1.5 pl-2.5 pr-3" : "p-2"} ${className ?? ""}`}
    >
      {audible ? <SoundOnIcon width={20} height={20} /> : <SoundOffIcon width={20} height={20} />}
      {askForTap ? <span className="text-xs font-semibold">Tap for sound</span> : null}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Reels (our own videos)
// ---------------------------------------------------------------------------
/** Wider than tall: shown whole on black instead of cropped to fill. */
export function isLandscape(media: { width?: number | null; height?: number | null } | undefined): boolean {
  return Boolean(media?.width && media?.height && media.width > media.height);
}

export function ReelVideo({
  playbackId,
  playing,
  title,
  fit = "cover",
  loop = true,
  onEnded,
  onProgress,
}: {
  playbackId: string;
  playing: boolean;
  title: string;
  fit?: "cover" | "contain";
  loop?: boolean;
  onEnded?: () => void;
  onProgress?: (fraction: number) => void;
}) {
  const player = useRef<MuxPlayerRefAttributes | null>(null);
  const playingRef = useRef(playing);
  const { soundOn, setBlockedActive, onNextGesture, registerUnlock } = usePlayback();
  // The phone refused this video's sound: it plays muted until the next tap.
  const [blocked, setBlocked] = useState(false);
  // A reused player moving to another video tries sound again.
  const [blockedFor, setBlockedFor] = useState(playbackId);
  if (blockedFor !== playbackId) {
    setBlockedFor(playbackId);
    if (blocked) setBlocked(false);
  }
  const cancelGesture = useRef<(() => void) | null>(null);

  /**
   * Phones only let a video start by itself with sound in some cases (iPhone
   * refuses for a video that was not started by a tap). If playing with sound
   * is refused, play muted instead and show sound as off.
   */
  const playMuted = useCallback(
    (el: MuxPlayerRefAttributes | HTMLVideoElement) => {
      if (!el.muted) {
        el.muted = true;
        setBlocked(true);
        cancelGesture.current?.();
        cancelGesture.current = onNextGesture(() => {
          cancelGesture.current = null;
          el.muted = false;
          setBlocked(false);
        });
      }
      el.play()?.catch(() => undefined);
    },
    [onNextGesture],
  );

  // Let the sound button show this video as muted while it plays blocked.
  useEffect(() => {
    if (!playing) return;
    setBlockedActive(blocked);
    return () => setBlockedActive(false);
  }, [playing, blocked, setBlockedActive]);

  // A video that goes away no longer waits for a tap.
  useEffect(() => () => cancelGesture.current?.(), []);

  // A video that cannot load (weak connection, a hiccup at Mux) never shows
  // the player's raw error: it shows the thumbnail and a short note, tries
  // again twice by itself, and again whenever it becomes the video to play.
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [autoRetries, setAutoRetries] = useState(0);
  const [failedFor, setFailedFor] = useState(playbackId);
  if (failedFor !== playbackId) {
    setFailedFor(playbackId);
    setFailed(false);
    setAutoRetries(0);
  }
  useEffect(() => {
    if (!failed || autoRetries >= 2) return;
    const timer = setTimeout(() => {
      setAutoRetries((r) => r + 1);
      setFailed(false);
      setAttempt((a) => a + 1);
    }, 4000);
    return () => clearTimeout(timer);
  }, [failed, autoRetries]);
  const [wasPlaying, setWasPlaying] = useState(playing);
  if (wasPlaying !== playing) {
    setWasPlaying(playing);
    if (playing && failed) {
      setAutoRetries(0);
      setFailed(false);
      setAttempt((a) => a + 1);
    }
  }

  // Let the guest's taps unlock this player for sound (see PlaybackProvider).
  const [playerEl, setPlayerEl] = useState<MuxPlayerRefAttributes | null>(null);
  useEffect(() => (playerEl ? registerUnlock(playerEl) : undefined), [playerEl, registerUnlock]);

  const start = useCallback(
    (el: MuxPlayerRefAttributes | HTMLVideoElement) => {
      el.play()?.catch((err: unknown) => {
        // Refused (not allowed to play with sound): play muted. Other errors,
        // such as a play interrupted while loading, are retried when ready.
        const name = typeof err === "object" && err && "name" in err ? String(err.name) : "";
        if (name === "NotAllowedError") playMuted(el);
      });
    },
    [playMuted],
  );

  useEffect(() => {
    playingRef.current = playing;
    const el = player.current;
    if (!el) return;
    if (!playing) {
      el.pause();
      return;
    }
    start(el);
    // Backstop: if it has loaded enough to play but is still paused, the phone
    // most likely refused sound without saying so: start it muted. (Still
    // loading on a slow connection is left alone; canplay starts it.)
    const backstop = setTimeout(() => {
      const current = player.current;
      const ready = (current as unknown as HTMLMediaElement | null)?.readyState ?? 0;
      if (playingRef.current && current?.paused && ready >= 2) playMuted(current);
    }, 1500);
    return () => clearTimeout(backstop);
  }, [playing, start, playMuted]);

  return (
    <div className="relative h-full w-full">
    <MuxPlayer
      key={attempt}
      onError={() => setFailed(true)}
      ref={(el) => {
        player.current = el as MuxPlayerRefAttributes | null;
        if (el && el !== playerEl) setPlayerEl(el as MuxPlayerRefAttributes);
      }}
      playbackId={playbackId}
      streamType="on-demand"
      metadata={{ video_title: title }}
      muted={!soundOn || blocked}
      loop={loop}
      playsInline
      preload="metadata"
      maxResolution="720p"
      disableCookies
      nohotkeys
      accentColor="#E8B04B"
      onEnded={onEnded}
      // The player can finish loading after it was told to play.
      onLoadedMetadata={(e) => {
        if (playingRef.current) start(e.target as HTMLVideoElement);
      }}
      // ...or became ready after an earlier attempt was dropped.
      onCanPlay={(e) => {
        const el = e.target as HTMLVideoElement;
        if (playingRef.current && el.paused) start(el);
      }}
      onTimeUpdate={(e) => {
        const el = e.target as HTMLVideoElement;
        if (onProgress && el.duration) onProgress(el.currentTime / el.duration);
      }}
      style={
        {
          width: "100%",
          height: "100%",
          "--controls": "none",
          "--media-object-fit": fit,
          "--media-background-color": "#000",
        } as MuxPlayerCSSProperties
      }
    />
      {failed ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black text-center">
          <img
            src={muxThumbnailUrl(playbackId, 640)}
            alt=""
            className={`absolute inset-0 h-full w-full opacity-40 ${fit === "contain" ? "object-contain" : "object-cover"}`}
          />
          <p className="relative rounded-full bg-black/70 px-4 py-2 text-sm text-white">Couldn&apos;t load this video</p>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Curated clips, in each platform's own player. Nothing is drawn on top.
// ---------------------------------------------------------------------------
declare global {
  interface Window {
    instgrm?: { Embeds: { process: () => void } };
  }
}

let instagramScript: Promise<void> | null = null;
function loadInstagram(): Promise<void> {
  instagramScript ??= new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://www.instagram.com/embed.js";
    script.async = true;
    script.onload = () => resolve();
    document.body.appendChild(script);
  });
  return instagramScript;
}

const PLATFORM = { youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram" } as const;

function ClipPlaceholder({ platform, label }: { platform: keyof typeof PLATFORM; label: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-night-2 text-ink-3">
      <span className="text-sm">{label}</span>
      <span className="text-xs">Plays in the {PLATFORM[platform]} player</span>
    </div>
  );
}

export function ClipEmbed({ clip, playing, near }: { clip: NonNullable<ViewerPost["clip"]>; playing: boolean; near: boolean }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (clip.platform !== "instagram" || !near) return;
    void loadInstagram().then(() => window.instgrm?.Embeds.process());
  }, [clip.platform, near]);

  if (clip.platform === "instagram") {
    return (
      <div ref={box} className="flex min-h-[480px] w-full justify-center bg-night-2">
        {near ? (
          <blockquote
            className="instagram-media"
            data-instgrm-permalink={clip.url}
            data-instgrm-version="14"
            style={{ margin: 0, width: "100%", maxWidth: 540, minWidth: 280, background: "#fff", border: 0 }}
          >
            <a href={clip.url} target="_blank" rel="noreferrer">
              View this Reel on Instagram
            </a>
          </blockquote>
        ) : (
          <ClipPlaceholder platform="instagram" label="Instagram Reel" />
        )}
      </div>
    );
  }

  // YouTube and TikTok autoplay only while on screen: the player is mounted
  // when it comes into view and removed when it leaves.
  const src =
    clip.platform === "youtube"
      ? `https://www.youtube-nocookie.com/embed/${clip.externalId}?autoplay=1&mute=1&playsinline=1&loop=1&playlist=${clip.externalId}&rel=0`
      : `https://www.tiktok.com/player/v1/${clip.externalId}?autoplay=1&muted=1&loop=1&rel=0&description=0`;

  return (
    <div className="aspect-[9/16] w-full bg-black">
      {playing ? (
        <iframe
          src={src}
          title={`${PLATFORM[clip.platform]} video`}
          className="h-full w-full border-0"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      ) : (
        <ClipPlaceholder platform={clip.platform} label={`${PLATFORM[clip.platform]} clip`} />
      )}
    </div>
  );
}
