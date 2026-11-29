import { NextResponse } from "next/server";
import { z } from "zod";
import { getStaff } from "@/lib/auth";
import { muxClient } from "@/lib/mux";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/**
 * Creates a Mux direct upload for a Reel. The browser checks the file first
 * (vertical, 3 minutes or less); Mux reports progress back via the webhook,
 * matched on the post_media ID in passthrough.
 */
export async function POST(request: Request) {
  const staff = await getStaff();
  if (!staff) return NextResponse.json({ error: "Sign in as staff." }, { status: 401 });

  const body = z.object({ postId: z.uuid() }).safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Unknown post." }, { status: 400 });

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) return NextResponse.json({ error: "NEXT_PUBLIC_SITE_URL is not set." }, { status: 500 });

  const supabase = await createClient();
  const { data: post } = await supabase
    .from("posts")
    .select("id, format, status")
    .eq("id", body.data.postId)
    .maybeSingle();
  if (!post) return NextResponse.json({ error: "That post does not exist or you cannot edit it." }, { status: 404 });
  if (post.format !== "video") return NextResponse.json({ error: "This post is not a Reel." }, { status: 400 });
  if (post.status !== "draft") {
    return NextResponse.json({ error: "Move the post back to drafts before replacing its video." }, { status: 409 });
  }

  let mux: ReturnType<typeof muxClient>;
  try {
    mux = muxClient();
  } catch {
    return NextResponse.json(
      {
        error:
          "Video uploads are not set up: MUX_TOKEN_ID and MUX_TOKEN_SECRET are missing from this deployment. Add them in Vercel and redeploy.",
      },
      { status: 500 },
    );
  }

  // Replacing a video: remove the old row and its Mux asset.
  const { data: old } = await supabase
    .from("post_media")
    .select("id, provider_asset_id")
    .eq("post_id", post.id);
  for (const media of old ?? []) {
    await supabase.from("post_media").delete().eq("id", media.id);
    if (media.provider_asset_id) await mux.video.assets.delete(media.provider_asset_id).catch(() => undefined);
  }

  const { data: media, error } = await supabase
    .from("post_media")
    .insert({ post_id: post.id, position: 0, kind: "video", provider: "mux", status: "pending" })
    .select("id")
    .single();
  if (error || !media) {
    return NextResponse.json({ error: error?.message ?? "Could not prepare the upload." }, { status: 500 });
  }

  try {
    const upload = await mux.video.uploads.create({
      cors_origin: siteUrl,
      new_asset_settings: {
        playback_policies: ["public"],
        video_quality: "basic",
        max_resolution_tier: "1080p",
        passthrough: media.id,
        inputs: [{ generated_subtitles: [{ language_code: "en", name: "English" }] }],
      },
    });
    return NextResponse.json({ url: upload.url, mediaId: media.id });
  } catch (err) {
    await supabase.from("post_media").delete().eq("id", media.id);
    const status = typeof err === "object" && err && "status" in err ? Number(err.status) : 0;
    const text = err instanceof Error ? err.message : "";
    const reason = /limited to \d+ assets/i.test(text)
      ? "Your Mux plan's video limit is reached (the free plan holds 10 videos). Add a payment method in Mux (Settings, Billing) or delete old videos, then press Retry."
      : status === 401 || status === 403
        ? "Mux rejected the access token. Check MUX_TOKEN_ID and MUX_TOKEN_SECRET in Vercel (Mux Video read and write), then redeploy."
        : `Mux could not create the upload${status ? ` (status ${status})` : ""}: ${
            err instanceof Error ? err.message : "unknown error"
          }`;
    console.error("Mux upload create failed", status, err);
    return NextResponse.json({ error: reason }, { status: 502 });
  }
}
