"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CompassIcon, HomeIcon, PlusIcon, ReelIcon, SaveIcon } from "./icons";

const TABS = [
  { href: "/", label: "Home", Icon: HomeIcon },
  { href: "/explore", label: "Explore", Icon: CompassIcon },
  { href: "/suggest", label: "Suggest", Icon: PlusIcon, center: true },
  { href: "/reels", label: "Reels", Icon: ReelIcon },
  { href: "/saved", label: "Saved", Icon: SaveIcon },
] as const;

export function BottomBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-night/95 backdrop-blur"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto flex h-14 max-w-[480px] items-center justify-around">
        {TABS.map(({ href, label, Icon, ...rest }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          const center = "center" in rest;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-label={label}
                aria-current={active ? "page" : undefined}
                className={`flex h-11 w-12 items-center justify-center ${active ? "text-ink" : "text-ink-3"}`}
              >
                {center ? (
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-on-accent">
                    <Icon width={22} height={22} strokeWidth={2.2} />
                  </span>
                ) : (
                  <Icon filled={active} width={26} height={26} />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
