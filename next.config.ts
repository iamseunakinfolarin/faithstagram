import type { NextConfig } from "next";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : undefined;

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: supabaseHost
    ? {
        remotePatterns: [
          { protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" },
        ],
      }
    : undefined,
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
  },
  // Card fonts are read from disk at runtime by the card renderer.
  outputFileTracingIncludes: {
    "/api/studio/cards/render": ["src/assets/fonts/**/*"],
    "/studio/posts/\\[id\\]": ["src/assets/fonts/**/*"],
  },
};

export default nextConfig;
