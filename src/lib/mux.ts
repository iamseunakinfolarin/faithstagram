import "server-only";
import Mux from "@mux/mux-node";

/** Server-only Mux client. Reads MUX_TOKEN_ID, MUX_TOKEN_SECRET and MUX_WEBHOOK_SECRET. */
export function muxClient(): Mux {
  const tokenId = process.env.MUX_TOKEN_ID;
  const tokenSecret = process.env.MUX_TOKEN_SECRET;
  if (!tokenId || !tokenSecret) {
    throw new Error("Missing MUX_TOKEN_ID or MUX_TOKEN_SECRET. Add them in Vercel and .env.local.");
  }
  return new Mux({ tokenId, tokenSecret, webhookSecret: process.env.MUX_WEBHOOK_SECRET });
}
