import { defineConfig, devices } from "@playwright/test";

/**
 * Viewer end-to-end tests at phone width, against a production build.
 *   pnpm build && pnpm test:e2e
 * Set E2E_BASE_URL to test a deployed site instead of a local server.
 * These cover everything a signed-out visitor can do without creating a
 * guest session (guest writes need a real Cloudflare Turnstile token).
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3100";

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  timeout: 45_000,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL, trace: "off", ...devices["iPhone 13"], browserName: "chromium" },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "pnpm start -p 3100", url: baseURL, reuseExistingServer: true, timeout: 60_000 },
});
