"use client";

/* eslint-disable @next/next/no-img-element -- community photos come straight from storage */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CATEGORY_BY_ID, REACTIONS } from "@/lib/community/categories";
import type { CommunityPost } from "@/lib/community/data";
import { timeAgo } from "@/lib/viewer/order";
import { createClient } from "@/lib/supabase/client";
import { useGuest } from "./guest";

type Reaction = (typeof REACTIONS)[number]["id"];

const REPORT_REASONS = [
  ["harmful", "Harmful or unsafe"],
  ["not_edifying", "Not edifying (off-topic, promotion, attack)"],
  ["spam", "Spam or a scam"],
  ["impersonation", "Pretending to be someone"],
  ["other", "Something else"],
] as const;

function Initial({ name }: { name: string }) {
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-night-3 text-sm font-semibold text-accent-ink">
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

function Reactions({ post }: { post: CommunityPost }) {
  const { ensureGuestSession } = useGuest();
  const [mine, setMine] = useState<Set<Reaction>>(new Set(post.myReactions));
  const [error, setError] = useState<string | null>(null);

  async function toggle(kind: Reaction) {
    const on = !mine.has(kind);
    const next = new Set(mine);
    if (on) next.add(kind);
    else next.delete(kind);
    setMine(next);
    setError(null);
    try {
      const userId = await ensureGuestSession();
      const supabase = createClient();
      const { error } = on
        ? await supabase
            .from("community_reactions")
            .upsert({ post_id: post.id, user_id: userId, kind }, { onConflict: "post_id,user_id,kind", ignoreDuplicates: true })
        : await supabase.from("community_reactions").delete().eq("post_id", post.id).eq("user_id", userId).eq("kind", kind);
      if (error) throw new Error(error.message);
    } catch {
      setMine(mine);
      setError("That didn't save. Try again.");
    }
  }

  if (post.status !== "clear") return null;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-1.5">
        {REACTIONS.map((r) => {
          const on = mine.has(r.id);
          const count = post.reactionCounts?.[r.id];
          return (
            <button
              key={r.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(r.id)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                on ? "border-accent bg-accent/15 text-ink" : "border-line text-ink-2"
              }`}
            >
              <span aria-hidden="true">{r.emoji}</span>
              {r.label}
              {post.mine && count ? <span className="text-ink-3">{count}</span> : null}
            </button>
          );
        })}
      </div>
      {post.mine ? <p className="text-[11px] text-ink-3">Only you see how many people reacted.</p> : null}
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
    </div>
  );
}

function Menu({ post }: { post: CommunityPost }) {
  const router = useRouter();
  const { ensureGuestSession } = useGuest();
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<string>("not_edifying");
  const [details, setDetails] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run(task: () => Promise<string>) {
    start(async () => {
      try {
        setMessage(await task());
      } catch (e) {
        setMessage(e instanceof Error ? e.message : "That didn't work. Try again.");
      }
    });
  }

  const report = () =>
    run(async () => {
      const userId = await ensureGuestSession();
      const { error } = await createClient()
        .from("community_reports")
        .insert({ post_id: post.id, reporter_id: userId, reason, details: details.trim() || null });
      if (error && error.code !== "23505") throw new Error("The report didn't send. Try again.");
      setReporting(false);
      return "Thank you. Our team reviews reports within 24 hours.";
    });

  const block = () =>
    run(async () => {
      if (!window.confirm(`Block ${post.author.displayName}? You won't see each other's posts.`)) return "";
      const userId = await ensureGuestSession();
      const { error } = await createClient()
        .from("user_blocks")
        .upsert({ blocker_id: userId, blocked_id: post.author.userId }, { ignoreDuplicates: true });
      if (error) throw new Error("Blocking didn't work. Try again.");
      router.refresh();
      return `You blocked ${post.author.displayName}.`;
    });

  const remove = () =>
    run(async () => {
      if (!window.confirm("Delete this post? This can't be undone.")) return "";
      const supabase = createClient();
      const { error } = await supabase.from("community_posts").delete().eq("id", post.id);
      if (error) throw new Error("The post wasn't deleted. Try again.");
      if (post.photo) {
        const path = post.photo.url.split("/object/public/community/")[1];
        if (path) await supabase.storage.from("community").remove([path]);
      }
      router.refresh();
      return "Deleted.";
    });

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="More options"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="grid h-8 w-8 place-items-center rounded-full text-ink-2"
      >
        <span aria-hidden="true" className="text-lg leading-none">
          ⋯
        </span>
      </button>
      {open ? (
        <div className="absolute right-0 top-9 z-20 w-56 overflow-hidden rounded-xl border border-line bg-night shadow-lg">
          {post.mine ? (
            <>
              {post.status !== "removed" ? (
                <Link href={`/share?edit=${post.id}`} className="block w-full px-3 py-2.5 text-left text-sm text-ink">
                  Edit post
                </Link>
              ) : null}
              <button type="button" disabled={pending} onClick={remove} className="block w-full px-3 py-2.5 text-left text-sm text-red-700">
                Delete post
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setReporting(true);
                  setOpen(false);
                }}
                className="block w-full px-3 py-2.5 text-left text-sm text-ink"
              >
                Report post
              </button>
              <button type="button" disabled={pending} onClick={block} className="block w-full px-3 py-2.5 text-left text-sm text-red-700">
                Block {post.author.displayName}
              </button>
            </>
          )}
        </div>
      ) : null}
      {reporting ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3" role="dialog" aria-label="Report post">
          <div className="w-full max-w-[460px] space-y-3 rounded-2xl bg-night p-4">
            <p className="font-semibold text-ink">Why are you reporting this post?</p>
            <div className="space-y-1.5">
              {REPORT_REASONS.map(([value, label]) => (
                <label key={value} className="flex items-center gap-2 text-sm text-ink">
                  <input type="radio" name={`reason-${post.id}`} checked={reason === value} onChange={() => setReason(value)} />
                  {label}
                </label>
              ))}
            </div>
            <textarea
              aria-label="More details (optional)"
              placeholder="More details (optional)"
              rows={2}
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className="block w-full rounded-xl border border-line bg-night px-3 py-2 text-sm text-ink"
            />
            <div className="flex gap-2">
              <button type="button" disabled={pending} onClick={report} className="flex-1 rounded-xl bg-accent py-2 text-sm font-semibold text-on-accent">
                {pending ? "Sending…" : "Send report"}
              </button>
              <button type="button" onClick={() => setReporting(false)} className="flex-1 rounded-xl border border-line py-2 text-sm text-ink">
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {message ? (
        <p role="status" className="absolute right-0 top-9 z-10 w-60 rounded-lg bg-ink px-3 py-2 text-xs text-night">
          {message}
        </p>
      ) : null}
    </div>
  );
}

/** A personal post in the Community feed, on profiles and on its own page. */
export function CommunityCard({ post, link = true }: { post: CommunityPost; link?: boolean }) {
  const info = CATEGORY_BY_ID.get(post.category);
  const [now] = useState(() => new Date());
  return (
    <article className="space-y-3 border-b border-line/70 px-4 py-4">
      <header className="flex items-start gap-3">
        <Link href={`/u/${post.author.handle}`} className="flex min-w-0 flex-1 items-center gap-2.5">
          <Initial name={post.author.displayName} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-ink">{post.author.displayName}</span>
            <span className="block truncate text-xs text-ink-3">
              @{post.author.handle} · {timeAgo(post.createdAt, now)}
              {post.audience === "followers" ? " · Followers" : ""}
            </span>
          </span>
        </Link>
        <Menu post={post} />
      </header>

      {post.mine && post.status !== "clear" ? (
        <p className="rounded-xl border border-line bg-night-2 px-3 py-2 text-xs text-ink-2">
          <span className="font-semibold text-ink">
            {post.status === "pending" ? "Being checked. " : post.status === "held" ? "Only you can see this. " : "Not shared. "}
          </span>
          {post.note ?? (post.status === "pending" ? "This usually takes a few seconds." : "")}
          {post.status === "held" ? (
            <>
              {" "}
              <Link href={`/share?edit=${post.id}`} className="font-semibold text-accent-ink underline">
                Edit and resubmit
              </Link>
            </>
          ) : null}
        </p>
      ) : null}

      {info ? (
        <Link
          href={`/community/${info.slug}`}
          className="inline-block rounded-full bg-night-2 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-accent-ink"
        >
          {info.label}
          {post.featured ? " · Featured" : ""}
        </Link>
      ) : null}

      {link ? (
        <Link href={`/community/post/${post.id}`} className="block whitespace-pre-line text-[15px] leading-relaxed text-ink">
          {post.body}
        </Link>
      ) : (
        <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink">{post.body}</p>
      )}

      {post.photo ? (
        <img
          src={post.photo.url}
          alt={post.photo.alt}
          width={post.photo.width}
          height={post.photo.height}
          loading="lazy"
          className="max-h-[560px] w-full rounded-xl border border-line object-cover"
        />
      ) : null}

      <Reactions post={post} />
    </article>
  );
}
