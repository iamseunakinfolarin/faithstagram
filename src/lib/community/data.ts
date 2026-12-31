import "server-only";
import { communityPhotoUrl } from "@/lib/media";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";
import type { Category } from "./categories";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Reaction = Database["public"]["Enums"]["reaction_kind"];
type Status = Database["public"]["Enums"]["moderation_status"];

export type CommunityAuthor = { userId: string; handle: string; displayName: string };

export type CommunityPost = {
  id: string;
  category: Category;
  body: string;
  photo: { url: string; width: number; height: number; alt: string } | null;
  audience: "everyone" | "followers";
  createdAt: string;
  status: Status;
  note: string | null;
  featured: boolean;
  author: CommunityAuthor;
  mine: boolean;
  myReactions: Reaction[];
  /** Only for the author's own posts: reactions are never shown publicly. */
  reactionCounts: Partial<Record<Reaction, number>> | null;
};

const SELECT =
  "id, category, body, photo_path, photo_width, photo_height, photo_alt, audience, created_at, moderation_status, moderation_note, featured_at, author_id, " +
  "profiles!community_posts_author_id_fkey ( user_id, handle, display_name )";

type Row = {
  id: string;
  category: Category;
  body: string;
  photo_path: string | null;
  photo_width: number | null;
  photo_height: number | null;
  photo_alt: string | null;
  audience: "everyone" | "followers";
  created_at: string;
  moderation_status: Status;
  moderation_note: string | null;
  featured_at: string | null;
  author_id: string;
  profiles: { user_id: string; handle: string; display_name: string } | null;
};

export const COMMUNITY_PAGE_SIZE = 20;

async function viewer(): Promise<{ supabase: Supabase; userId: string | null }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, userId: data?.claims?.sub ?? null };
}

async function hydrate(supabase: Supabase, userId: string | null, rows: Row[]): Promise<CommunityPost[]> {
  const ids = rows.map((r) => r.id);
  const reactions =
    userId && ids.length
      ? ((await supabase.from("community_reactions").select("post_id, user_id, kind").in("post_id", ids)).data ?? [])
      : [];
  return rows
    .filter((r) => r.profiles)
    .map((r) => {
      const mine = r.author_id === userId;
      const forPost = reactions.filter((x) => x.post_id === r.id);
      const counts: Partial<Record<Reaction, number>> = {};
      if (mine) for (const x of forPost) counts[x.kind] = (counts[x.kind] ?? 0) + 1;
      return {
        id: r.id,
        category: r.category,
        body: r.body,
        photo:
          r.photo_path && r.photo_width && r.photo_height
            ? { url: communityPhotoUrl(r.photo_path)!, width: r.photo_width, height: r.photo_height, alt: r.photo_alt ?? "" }
            : null,
        audience: r.audience,
        createdAt: r.created_at,
        status: r.moderation_status,
        note: mine ? r.moderation_note : null,
        featured: Boolean(r.featured_at),
        author: { userId: r.profiles!.user_id, handle: r.profiles!.handle, displayName: r.profiles!.display_name },
        mine,
        myReactions: forPost.filter((x) => x.user_id === userId).map((x) => x.kind),
        reactionCounts: mine ? counts : null,
      };
    });
}

/** Cleared posts, newest first; optionally one category or featured only. */
export async function listCommunityPosts(opts: {
  category?: Category | null;
  featured?: boolean;
  before?: string | null;
  limit?: number;
}): Promise<{ posts: CommunityPost[]; nextBefore: string | null }> {
  const { supabase, userId } = await viewer();
  const limit = opts.limit ?? COMMUNITY_PAGE_SIZE;
  let query = supabase.from("community_posts").select(SELECT).eq("moderation_status", "clear");
  if (opts.category) query = query.eq("category", opts.category);
  if (opts.featured) query = query.not("featured_at", "is", null).order("featured_at", { ascending: false });
  if (opts.before) query = query.lt("created_at", opts.before);
  const { data } = await query.order("created_at", { ascending: false }).limit(limit + 1);
  const rows = (data ?? []) as unknown as Row[];
  const page = rows.slice(0, limit);
  return {
    posts: await hydrate(supabase, userId, page),
    nextBefore: rows.length > limit ? page[page.length - 1].created_at : null,
  };
}

/** One post as this person may see it (their own held posts included). */
export async function getCommunityPost(id: string): Promise<CommunityPost | null> {
  const { supabase, userId } = await viewer();
  const { data } = await supabase.from("community_posts").select(SELECT).eq("id", id).maybeSingle();
  if (!data) return null;
  return (await hydrate(supabase, userId, [data as unknown as Row]))[0] ?? null;
}

export type PersonProfile = {
  userId: string;
  handle: string;
  displayName: string;
  bio: string | null;
  isMe: boolean;
  following: boolean;
  blocked: boolean;
  signedIn: boolean;
  posts: CommunityPost[];
};

export async function getPersonProfile(handle: string): Promise<PersonProfile | null> {
  const { supabase, userId } = await viewer();
  const { data: profile } = await supabase
    .from("profiles")
    .select("user_id, handle, display_name, bio")
    .eq("handle", handle.toLowerCase())
    .maybeSingle();
  if (!profile) return null;
  const isMe = profile.user_id === userId;

  const [{ data: rows }, follow, block] = await Promise.all([
    supabase
      .from("community_posts")
      .select(SELECT)
      .eq("author_id", profile.user_id)
      .order("created_at", { ascending: false })
      .limit(60),
    userId && !isMe
      ? supabase.from("person_follows").select("followee_id").eq("follower_id", userId).eq("followee_id", profile.user_id).maybeSingle()
      : Promise.resolve({ data: null }),
    userId && !isMe
      ? supabase.from("user_blocks").select("blocked_id").eq("blocker_id", userId).eq("blocked_id", profile.user_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return {
    userId: profile.user_id,
    handle: profile.handle,
    displayName: profile.display_name,
    bio: profile.bio,
    isMe,
    following: Boolean(follow.data),
    blocked: Boolean(block.data),
    signedIn: Boolean(userId),
    posts: await hydrate(supabase, userId, (rows ?? []) as unknown as Row[]),
  };
}
