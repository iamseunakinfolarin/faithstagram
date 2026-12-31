import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";
import { BODY_MAX, isCategory } from "@/lib/community/categories";
import { moderatePost } from "@/lib/community/moderation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const MAX_SIDE = 1350;

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Share a personal post: text, an optional photo (resized, location data
 * removed), then the AI check. The post is saved as the person, so row rules
 * apply; only the moderation result is written with the server key.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId || claims?.claims?.is_anonymous === true) return fail("Create an account to share posts.", 401);

  const { data: profile } = await supabase.from("profiles").select("user_id").eq("user_id", userId).maybeSingle();
  if (!profile) return fail("Finish setting up your profile first.", 403);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("The post could not be read. Please try again.");
  }
  const category = form.get("category");
  const body = String(form.get("body") ?? "").trim();
  const audience = form.get("audience") === "followers" ? "followers" : "everyone";
  const alt = String(form.get("photo_alt") ?? "").trim().slice(0, 300);
  const photo = form.get("photo");

  if (!isCategory(category)) return fail("Choose what kind of post this is.");
  if (!body) return fail("Write something to share.");
  if (body.length > BODY_MAX) return fail(`Keep posts under ${BODY_MAX.toLocaleString()} characters.`);

  let image: { buffer: Buffer; width: number; height: number } | null = null;
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > MAX_UPLOAD_BYTES) return fail("That photo is too large. Choose one under 12 MB.");
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(photo.type)) return fail("Choose a JPEG, PNG, WebP or HEIC photo.");
    try {
      // rotate() applies the camera orientation; sharp drops EXIF (including
      // location) unless asked to keep it.
      const { data, info } = await sharp(Buffer.from(await photo.arrayBuffer()), { failOn: "error" })
        .rotate()
        .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true });
      image = { buffer: data, width: info.width, height: info.height };
    } catch {
      return fail("That photo could not be opened. Try a different one.");
    }
  }

  let photoPath: string | null = null;
  if (image) {
    photoPath = `${userId}/${crypto.randomUUID()}.webp`;
    const { error } = await supabase.storage
      .from("community")
      .upload(photoPath, image.buffer, { contentType: "image/webp", upsert: false });
    if (error) return fail("The photo could not be uploaded. Please try again.", 500);
  }

  const { data: post, error: insertError } = await supabase
    .from("community_posts")
    .insert({
      category,
      body,
      audience,
      photo_path: photoPath,
      photo_width: image?.width ?? null,
      photo_height: image?.height ?? null,
      photo_alt: image ? alt || null : null,
    })
    .select("id, audience")
    .single();
  if (insertError || !post) {
    if (photoPath) await supabase.storage.from("community").remove([photoPath]);
    const message = insertError?.message?.includes("20 posts") ? insertError.message : "Your post could not be saved. Please try again.";
    return fail(message, insertError?.code === "22023" ? 429 : 500);
  }

  const verdict = await moderatePost({
    category,
    body,
    photo: image ? { base64: image.buffer.toString("base64"), mediaType: "image/webp" } : null,
  });

  const admin = createAdminClient();
  const { error: updateError } = await admin
    .from("community_posts")
    .update({
      moderation_status: verdict.status,
      moderation_note: verdict.note,
      moderation_labels: verdict.labels,
      moderated_at: new Date().toISOString(),
    })
    .eq("id", post.id)
    .eq("moderation_status", "pending");
  if (updateError) {
    console.error("Saving the moderation result failed", updateError.message);
    return NextResponse.json({ id: post.id, status: "pending", note: null, audience: post.audience });
  }

  return NextResponse.json({ id: post.id, status: verdict.status, note: verdict.note, audience: post.audience });
}
