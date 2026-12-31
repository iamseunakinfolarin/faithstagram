"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type ModerationActionResult = { ok: true; message: string } | { ok: false; error: string };

const Input = z.object({
  id: z.uuid(),
  action: z.enum(["approve", "hold", "remove", "feature", "unfeature"]),
  note: z.string().trim().max(500),
});

const NOTES = {
  hold: "This doesn't quite fit Faithstagram's purpose, so it stays on your profile only.",
  remove: "This post can't be shared on Faithstagram.",
} as const;

/** Faithstagram staff act on a personal post. Open reports about it are closed at the same time. */
export async function moderate(id: string, action: string, note: string): Promise<ModerationActionResult> {
  const staff = await requireStaff();
  if (!staff.isPlatform) return { ok: false, error: "Only the Faithstagram team moderates posts." };
  const parsed = Input.safeParse({ id, action, note });
  if (!parsed.success) return { ok: false, error: "Check the note (500 characters at most)." };
  const { action: act } = parsed.data;
  const supabase = await createClient();

  const update =
    act === "approve"
      ? { moderation_status: "clear" as const, moderation_note: null }
      : act === "hold"
        ? { moderation_status: "held" as const, moderation_note: parsed.data.note || NOTES.hold }
        : act === "remove"
          ? { moderation_status: "removed" as const, moderation_note: parsed.data.note || NOTES.remove, featured_at: null }
          : act === "feature"
            ? { featured_at: new Date().toISOString() }
            : { featured_at: null };

  const { data: post, error } = await supabase
    .from("community_posts")
    .update(update)
    .eq("id", parsed.data.id)
    .select("id, photo_path, moderation_status")
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!post) return { ok: false, error: "That post no longer exists." };
  if (act === "feature" && post.moderation_status !== "clear") {
    await supabase.from("community_posts").update({ featured_at: null }).eq("id", post.id);
    return { ok: false, error: "Only cleared posts can be featured." };
  }

  if (act === "approve" || act === "hold" || act === "remove") {
    await supabase
      .from("community_reports")
      .update({ status: act === "approve" ? "dismissed" : "resolved", resolved_by: staff.userId, resolved_at: new Date().toISOString() })
      .eq("post_id", post.id)
      .eq("status", "open");
  }

  // A removed photo should not stay reachable by its link.
  if (act === "remove" && post.photo_path) {
    try {
      await createAdminClient().storage.from("community").remove([post.photo_path]);
      await createAdminClient().from("community_posts").update({ photo_path: null, photo_width: null, photo_height: null }).eq("id", post.id);
    } catch (e) {
      console.error("Removing the photo failed", e);
    }
  }

  revalidatePath("/studio/moderation");
  const messages = {
    approve: "Approved. It's visible to others.",
    hold: "Kept on the author's profile only.",
    remove: "Removed.",
    feature: "Featured at the top of Community.",
    unfeature: "No longer featured.",
  } as const;
  return { ok: true, message: messages[act] };
}
