/**
 * The four environment variables Phase 1 uses. NEXT_PUBLIC_ values are inlined
 * at build time, so each is read with a literal process.env reference.
 */
const values = {
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim(),
};

const missing = Object.entries(values)
  .filter(([, value]) => !value)
  .map(([name]) => name);

if (missing.length > 0) {
  throw new Error(
    `Missing environment variable(s): ${missing.join(", ")}. ` +
      "Locally, add them to .env.local (see .env.example). " +
      "On Vercel, add them under Project Settings > Environment Variables for this " +
      `environment (${process.env.VERCEL_ENV ?? "unknown"}), then redeploy.`,
  );
}

export const publicEnv = {
  supabaseUrl: values.NEXT_PUBLIC_SUPABASE_URL!,
  supabasePublishableKey: values.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000",
};

export function avatarUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return `${publicEnv.supabaseUrl}/storage/v1/object/public/avatars/${path}`;
}
