"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { APP_NAME } from "@/lib/brand";
import { CloseIcon, InstallIcon, ShareIcon } from "./icons";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    notify();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
}

const VISITS_KEY = "fs-visits";
const IOS_SEEN_KEY = "fs-ios-install-shown";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // private mode: the sheet may show again, which is harmless
  }
}

/** Install button where the browser offers one (Android, desktop Chrome). */
export function InstallButton({ className }: { className?: string }) {
  const available = useSyncExternalStore(
    subscribe,
    () => Boolean(deferred) && !isStandalone(),
    () => false,
  );
  if (!available) return null;
  return (
    <button
      type="button"
      onClick={async () => {
        const event = deferred;
        if (!event) return;
        await event.prompt();
        await event.userChoice.catch(() => undefined);
        deferred = null;
        notify();
      }}
      className={
        className ??
        "inline-flex items-center gap-1.5 rounded-full border border-accent/60 px-3 py-1 text-xs font-semibold text-accent-ink"
      }
    >
      <InstallIcon width={16} height={16} />
      Install app
    </button>
  );
}

/** One-time "Add to Home Screen" sheet for iPhone, shown on the second visit. */
export function IosInstallSheet() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!isIos() || isStandalone() || read(IOS_SEEN_KEY)) return;
    // Count visits once per browser session.
    let visits = Number(read(VISITS_KEY) ?? "0");
    try {
      if (!sessionStorage.getItem("fs-visit-counted")) {
        visits += 1;
        write(VISITS_KEY, String(visits));
        sessionStorage.setItem("fs-visit-counted", "1");
      }
    } catch {
      // ignore
    }
    if (visits >= 2) {
      write(IOS_SEEN_KEY, "1");
      const timer = setTimeout(() => setShow(true), 1500);
      return () => clearTimeout(timer);
    }
  }, []);

  if (!show) return null;
  return (
    <div role="dialog" aria-label={`Install ${APP_NAME}`} className="fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 pb-20">
      <div className="w-full max-w-[460px] rounded-2xl border border-line bg-night-2 p-4 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <p className="font-display text-lg text-ink">Add {APP_NAME} to your Home Screen</p>
            <ol className="mt-2 space-y-1.5 text-sm text-ink-2">
              <li className="flex items-center gap-2">
                1. Tap <ShareIcon width={18} height={18} className="inline text-accent-ink" /> Share in Safari
              </li>
              <li>2. Choose “Add to Home Screen”</li>
            </ol>
          </div>
          <button type="button" onClick={() => setShow(false)} aria-label="Close" className="text-ink-3">
            <CloseIcon />
          </button>
        </div>
      </div>
    </div>
  );
}
