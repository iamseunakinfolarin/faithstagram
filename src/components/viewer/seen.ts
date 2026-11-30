"use client";

import { useEffect, type RefObject } from "react";
import { shortId } from "@/lib/viewer/order";

/**
 * Which posts this device has already shown, so each visit starts with posts
 * the person has not seen. Kept only on the device (no account needed), as
 * short IDs, oldest first, at most 1,000. Sent along with feed requests.
 */
const KEY = "fs-seen-v1";
const MAX = 1000;
const SHORT = /^[0-9a-f]{12}$/;

let cache: string[] | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function load(): string[] {
  if (cache) return cache;
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string" && SHORT.test(v)).slice(-MAX) : [];
  } catch {
    cache = [];
  }
  return cache;
}

/** A copy of the seen list, oldest first. Empty on the server or without storage. */
export function readSeen(): string[] {
  if (typeof window === "undefined") return [];
  return [...load()];
}

export function markSeen(postId: string): void {
  if (typeof window === "undefined") return;
  const id = shortId(postId);
  const list = load();
  const at = list.indexOf(id);
  if (at >= 0) list.splice(at, 1);
  list.push(id);
  if (list.length > MAX) list.splice(0, list.length - MAX);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      // Storage full or blocked: the feed still works, just without memory.
    }
  }, 500);
}

/** Marks the post as seen once it has been mostly on screen for about a second. */
export function useMarkSeen(postId: string, ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.intersectionRatio >= 0.6) {
          timer ??= setTimeout(() => {
            markSeen(postId);
            observer.disconnect();
          }, 1000);
        } else if (timer) {
          clearTimeout(timer);
          timer = null;
        }
      },
      { threshold: [0, 0.6, 1] },
    );
    observer.observe(node);
    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [postId, ref]);
}
