/**
 * Faithstagram's own line icons (24 px grid, 1.8 px stroke). Drawn for this
 * app; not taken from any other product's icon set.
 */
import Image from "next/image";
import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { filled?: boolean };

function Svg({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export function HomeIcon({ filled, ...p }: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 11.2 12 4.5l8 6.7V19a1.5 1.5 0 0 1-1.5 1.5H15v-5.5H9v5.5H5.5A1.5 1.5 0 0 1 4 19z" fill={filled ? "currentColor" : "none"} />
    </Svg>
  );
}

export function CompassIcon({ filled, ...p }: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8z" fill={filled ? "currentColor" : "none"} />
    </Svg>
  );
}

export function PlusIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  );
}

/** Reels: a tall frame with a play mark. */
export function ReelIcon({ filled, ...p }: IconProps) {
  return (
    <Svg {...p}>
      <rect x="6" y="3.5" width="12" height="17" rx="3" fill={filled ? "currentColor" : "none"} />
      <path d="m10.5 9.5 4 2.5-4 2.5z" fill={filled ? "var(--v-night)" : "currentColor"} stroke={filled ? "var(--v-night)" : "currentColor"} />
    </Svg>
  );
}

/** Save: a bookmark ribbon with a notch. */
export function SaveIcon({ filled, ...p }: IconProps) {
  return (
    <Svg {...p}>
      <path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z" fill={filled ? "currentColor" : "none"} />
    </Svg>
  );
}

export function HeartIcon({ filled, ...p }: IconProps) {
  return (
    <Svg {...p}>
      <path
        d="M12 19.5s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.6-7.5 10-7.5 10z"
        fill={filled ? "currentColor" : "none"}
      />
    </Svg>
  );
}

/** Share: an arrow leaving a tray. */
export function ShareIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 14V4m0 0-3.5 3.5M12 4l3.5 3.5" />
      <path d="M8 10.5H6.5A1.5 1.5 0 0 0 5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12a1.5 1.5 0 0 0-1.5-1.5H16" />
    </Svg>
  );
}

export function CloseIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Svg>
  );
}

export function SoundOffIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 9.5h3l4.5-4v13l-4.5-4H4z" />
      <path d="m16 10 4 4m0-4-4 4" />
    </Svg>
  );
}

export function SoundOnIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 9.5h3l4.5-4v13l-4.5-4H4z" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </Svg>
  );
}

export function PlayIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
    </Svg>
  );
}

/** Account: a head and shoulders. */
export function PersonIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19.5c1.2-3.3 3.8-5 7-5s5.8 1.7 7 5" />
    </Svg>
  );
}

export function InstallIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 4v10m0 0-3.5-3.5M12 14l3.5-3.5" />
      <path d="M5 16v2.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V16" />
    </Svg>
  );
}

/** Official (Original) channel badge: a gold seal with a check. */
export function OfficialBadge({ size = 14, ...p }: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} role="img" aria-label="Official channel" {...p}>
      <path
        d="M12 1.5l2.6 1.9 3.2-.2 1 3.1 2.6 1.9-1 3.1 1 3.1-2.6 1.9-1 3.1-3.2-.2L12 22.5l-2.6-1.9-3.2.2-1-3.1-2.6-1.9 1-3.1-1-3.1 2.6-1.9 1-3.1 3.2.2z"
        fill="#E8B04B"
      />
      <path d="M7.8 12.3l2.8 2.8 5.6-5.6" fill="none" stroke="#0E0C0A" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function GridIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="4" y="4" width="7" height="7" rx="1" />
      <rect x="13" y="4" width="7" height="7" rx="1" />
      <rect x="4" y="13" width="7" height="7" rx="1" />
      <rect x="13" y="13" width="7" height="7" rx="1" />
    </Svg>
  );
}

/** The app mark: a small flame over an open page, in the accent color. */
/** The round Faithstagram logo (public/brand/logo.png, built by scripts/make-icons.mjs). */
export function AppMark({ size = 30, className }: { size?: number; className?: string }) {
  return <Image src="/brand/logo.png" width={size} height={size} alt="" priority className={className} />;
}
