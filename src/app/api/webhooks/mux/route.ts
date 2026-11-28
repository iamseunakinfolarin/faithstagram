import { NextResponse } from "next/server";
import { muxClient } from "@/lib/mux";
import { createAdminClient } from "@/lib/supabase/admin";
import type { TablesUpdate } from "@/lib/database.types";

export const runtime = "nodejs";

type TrackLike = {
  id?: string;
  type?: string;
  text_source?: string;
  status?: string;
  max_width?: number;
  max_height?: number;
};

/**
 * Mux webhook. Every event is verified against MUX_WEBHOOK_SECRET using the raw
 * body. Updates use the secret key because no staff member is signed in; these
 * audit entries therefore have no actor.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  const mux = muxClient();

  let event: Awaited<ReturnType<typeof mux.webhooks.unwrap>>;
  try {
    event = await mux.webhooks.unwrap(raw, request.headers, process.env.MUX_WEBHOOK_SECRET);
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }

  const db = createAdminClient();
  const data = event.data as unknown as {
    id?: string;
    asset_id?: string;
    passthrough?: string;
    playback_ids?: { id: string; policy: string }[];
    duration?: number;
    tracks?: TrackLike[];
  } & TrackLike;

  switch (event.type) {
    case "video.asset.created": {
      if (data.passthrough && data.id) {
        await db
          .from("post_media")
          .update({ provider_asset_id: data.id, status: "processing" })
          .eq("id", data.passthrough)
          .in("status", ["pending", "processing"]);
      }
      break;
    }
    case "video.asset.ready": {
      if (!data.passthrough || !data.id) break;
      const video = data.tracks?.find((t) => t.type === "video");
      const captions = data.tracks?.find(
        (t) => t.type === "text" && t.text_source === "generated_vod" && t.status === "ready",
      );
      const playback = data.playback_ids?.find((p) => p.policy === "public") ?? data.playback_ids?.[0];
      const update: TablesUpdate<"post_media"> = {
        provider_asset_id: data.id,
        provider_playback_id: playback?.id ?? null,
        duration_seconds: typeof data.duration === "number" ? Math.round(data.duration * 100) / 100 : null,
        width: video?.max_width ?? null,
        height: video?.max_height ?? null,
        status: "ready",
      };
      const { data: current } = await db
        .from("post_media")
        .select("caption_track_id")
        .eq("id", data.passthrough)
        .maybeSingle();
      if (captions?.id && !current?.caption_track_id) update.caption_track_id = captions.id;
      await db.from("post_media").update(update).eq("id", data.passthrough);
      break;
    }
    case "video.asset.errored": {
      if (data.passthrough) {
        await db.from("post_media").update({ status: "failed" }).eq("id", data.passthrough);
      }
      break;
    }
    case "video.asset.track.ready": {
      // Only Mux's generated captions; tracks we upload after an edit are
      // recorded by the caption editor itself.
      if (data.text_source === "generated_vod" && data.asset_id && data.id) {
        await db
          .from("post_media")
          .update({ caption_track_id: data.id })
          .eq("provider_asset_id", data.asset_id)
          .is("caption_track_id", null);
      }
      break;
    }
    default:
      break;
  }

  return NextResponse.json({ received: true });
}
