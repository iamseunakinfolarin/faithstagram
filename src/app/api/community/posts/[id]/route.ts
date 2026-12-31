import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { BODY_MAX, isCategory } from "@/lib/community/categories";
import { moderatePost } from "@/lib/community/moderation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Edit your own post: words, category, audience, or remove the photo. The
 * database sends an edited post back for checking (a removed post stays
 * removed), then the AI checks it again.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return fail("Post not found.", 404);

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId || claims?.claims?.is_anonymous === true) return fail("Sign in to edit your posts.", 401);

  const json = (await request.json().catch(() => null)) as {
    category?: unknown;
    body?: unknown;
    audience?: unknown;
    removePhoto?: unknown;
  } | null;
  const body = typeof json?.body === "string" ? json.body.trim() : "";
  if (!isCategory(json?.category)) return fail("Choose what kind of post this is.");
  if (!body) return fail("Write something to share.");
  if (body.length > BODY_MAX) return fail(`Keep posts under ${BODY_MAX.toLocaleString()} characters.`);
  const category = json.category;
  const audience = json?.audience === "followers" ? "followers" : "everyone";
  const removePhoto = json?.removePhoto === true;

  const { data: existing } = await supabase
    .from("community_posts")
    .select("id, author_id, photo_path, moderation_status")
    .eq("id", id)
    .maybeSingle();
  if (!existing || existing.author_id !== userId) return fail("Post not found.", 404);
  if (existing.moderation_status === "removed") {
    return fail("This post was removed and can't be edited. You're welcome to share a new one.", 409);
  }

  const dropPhoto = removePhoto && existing.photo_path;
  const { data: updated, error } = await supabase
    .from("community_posts")
    .update({
      category,
      body,
      audience,
      ...(dropPhoto ? { photo_path: null, photo_width: null, photo_height: null, photo_alt: null } : {}),
    })
    .eq("id", id)
    .select("id, audience, photo_path, moderation_status")
    .single();
  if (error || !updated) return fail("Your changes could not be saved. Please try again.", 500);
  if (dropPhoto && existing.photo_path) await supabase.storage.from("community").remove([existing.photo_path]);

  // Nothing that needs checking changed (same words and photo): keep the current result.
  if (updated.moderation_status !== "pending") {
    return NextResponse.json({ id, status: updated.moderation_status, note: null, audience: updated.audience });
  }

  const admin = createAdminClient();
  let photo: { base64: string; mediaType: "image/webp" } | null = null;
  if (updated.photo_path) {
    const { data: file } = await admin.storage.from("community").download(updated.photo_path);
    if (file) photo = { base64: Buffer.from(await file.arrayBuffer()).toString("base64"), mediaType: "image/webp" };
  }
  const verdict = await moderatePost({ category, body, photo });
  const { error: updateError } = await admin
    .from("community_posts")
    .update({
      moderation_status: verdict.status,
      moderation_note: verdict.note,
      moderation_labels: verdict.labels,
      moderated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("moderation_status", "pending");
  if (updateError) {
    console.error("Saving the moderation result failed", updateError.message);
    return NextResponse.json({ id, status: "pending", note: null, audience: updated.audience });
  }
  return NextResponse.json({ id, status: verdict.status, note: verdict.note, audience: updated.audience });
}
