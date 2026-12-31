import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

const noSideScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

/** A live post ID, read from the channel page grid. */
async function firstPostId(page: Page): Promise<string> {
  await page.goto("/c/benidahosa");
  const href = await page.locator('a[href^="/p/"]').first().getAttribute("href");
  expect(href).toBeTruthy();
  return href!.split("/p/")[1];
}

test.describe("viewer app at phone width", () => {
  test("Home: header, bottom bar, posts, no sideways scroll", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-home-header]")).toContainText("Faithstagram");
    await expect(page.getByRole("navigation").locator("a")).toHaveCount(5);
    await expect(page.locator("article").first()).toBeVisible();
    expect(await noSideScroll(page)).toBe(true);
  });

  test("Home: Reels show at 4:5 and a tap opens them full screen", async ({ page }) => {
    await page.goto("/");
    const video = page.locator("article .aspect-\\[4\\/5\\]").first();
    // The feed is shuffled, so the first video may start below the fold.
    await video.scrollIntoViewIfNeeded();
    await expect(video).toBeInViewport({ ratio: 0.6 });
    const box = (await video.boundingBox())!;
    expect(box.width / box.height).toBeCloseTo(0.8, 1);
    // Retry the tap in case it lands before the page has finished starting up.
    await expect(async () => {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForURL(/\/reels\?start=[0-9a-f-]{36}/, { timeout: 3000 });
    }).toPass({ timeout: 20_000 });
  });

  test("Home: posts seen on one visit do not come back at the top of the next", async ({ page }) => {
    const firstPages: string[][] = [];
    page.on("response", async (res) => {
      if (res.url().endsWith("/api/feed") && res.request().method() === "POST") {
        const json = (await res.json().catch(() => null)) as { items?: { id?: string }[] } | null;
        firstPages.push((json?.items ?? []).flatMap((i) => (i.id ? [i.id] : [])));
      }
    });
    await page.goto("/");
    await expect(page.locator("article").first()).toBeVisible();
    const visit1 = firstPages[0];
    const tops = await page.$$eval("article", (as) => as.slice(0, 6).map((a) => a.getBoundingClientRect().top + scrollY));
    for (const top of tops) {
      await page.evaluate((y) => window.scrollTo(0, y - 60), top);
      await page.waitForTimeout(1300);
    }
    await expect
      .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("fs-seen-v1") || "[]").length))
      .toBeGreaterThanOrEqual(visit1.length);
    firstPages.length = 0;
    await page.reload();
    await expect(page.locator("article").first()).toBeVisible();
    const visit2 = firstPages[0];
    expect(visit2.filter((id) => visit1.includes(id))).toEqual([]);
  });

  test("Reels: tap pauses and resumes, mute button toggles", async ({ page }) => {
    await page.goto("/reels");
    const reel = page.locator("section[aria-label^='Reel from']").first();
    await expect(reel).toBeVisible();
    await page.waitForTimeout(1500); // let it become the active player
    const box = (await reel.boundingBox())!;
    const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const pausedMark = reel.locator("svg path[d^='M8 5.5']");
    await page.mouse.click(centre.x, centre.y);
    await expect(pausedMark).toHaveCount(1);
    await page.mouse.click(centre.x, centre.y);
    await expect(pausedMark).toHaveCount(0);

    const sound = reel.locator("button[data-sound-toggle]");
    const before = await sound.getAttribute("aria-label");
    await sound.click();
    await expect(sound).not.toHaveAttribute("aria-label", before!);
    expect(await noSideScroll(page)).toBe(true);
  });

  test("Reels: a paused video stays paused after scrolling away and back", async ({ page }) => {
    await page.goto("/reels");
    const reel = page.locator("section[aria-label^='Reel from']").first();
    await expect(reel).toBeVisible();
    await page.waitForTimeout(1500);
    const box = (await reel.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const pausedMark = reel.locator("svg path[d^='M8 5.5']");
    await expect(pausedMark).toHaveCount(1);
    const scroller = page.locator(".snap-y");
    await scroller.evaluate((el) => el.scrollBy(0, el.clientHeight));
    await page.waitForTimeout(1200);
    await scroller.evaluate((el) => el.scrollBy(0, -el.clientHeight));
    await page.waitForTimeout(1200);
    await expect(pausedMark).toHaveCount(1);
  });

  test("Reels: pausing keeps the next video paused, playing resumes them all", async ({ page }) => {
    await page.goto("/reels");
    const reels = page.locator("section[aria-label^='Reel from']");
    await expect(reels.first()).toBeVisible();
    await page.waitForTimeout(1500);
    const tapCentre = async () => {
      const vp = page.viewportSize()!;
      await page.mouse.click(vp.width / 2, vp.height / 2 - 60);
    };
    const mark = (i: number) => reels.nth(i).locator("svg path[d^='M8 5.5']");
    await tapCentre(); // pause the first
    await expect(mark(0)).toHaveCount(1);
    const scroller = page.locator(".snap-y");
    await scroller.evaluate((el) => el.scrollBy(0, el.clientHeight));
    await page.waitForTimeout(1200);
    await expect(mark(1)).toHaveCount(1); // the next one arrives paused
    await tapCentre(); // play it
    await expect(mark(1)).toHaveCount(0);
    await scroller.evaluate((el) => el.scrollBy(0, el.clientHeight));
    await page.waitForTimeout(1200);
    await expect(mark(2)).toHaveCount(0); // and the following one plays
  });

  test("Reels: a few shared players are reused while scrolling", async ({ page }) => {
    await page.goto("/reels");
    await expect(page.locator("section[aria-label^='Reel from']").first()).toBeVisible();
    const scroller = page.locator(".snap-y");
    let most = 0;
    for (let i = 0; i < 6; i++) {
      most = Math.max(most, await page.locator("mux-player").count());
      await scroller.evaluate((el) => el.scrollBy(0, el.clientHeight));
      await page.waitForTimeout(900);
    }
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(3);
  });

  test("Reels: 'Tap for sound' shows until the first tap", async ({ page }) => {
    await page.goto("/reels");
    const reel = page.locator("section[aria-label^='Reel from']").first();
    await expect(reel).toBeVisible();
    const sound = reel.locator("button[data-sound-toggle]");
    await expect(sound).toHaveAttribute("aria-label", "Tap for sound");
    await sound.click(); // a tap on the sound button turns sound on
    await expect(sound).toHaveAttribute("aria-label", "Mute");
  });

  test("Channel page: name and a grid that includes Reels", async ({ page }) => {
    await page.goto("/c/benidahosa");
    await expect(page.getByText("Bishop Ben Idahosa").first()).toBeVisible();
    // The default Posts tab shows every format, Reels included.
    await expect(page.locator('a[href^="/p/"]').first()).toBeVisible();
    await page.getByRole("tab", { name: "Reels" }).click();
    await expect(page.locator('a[href^="/p/"]').first()).toBeVisible();
    expect(await noSideScroll(page)).toBe(true);
  });

  test("Unclaimed ministry: tag, no badge, and Claim it leads to sign-up", async ({ page }) => {
    await page.goto("/c/benidahosa");
    await expect(page.getByText("Unclaimed", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Claim it" }).click();
    await page.waitForURL("**/claim/benidahosa");
    await expect(page.getByRole("heading", { name: "Claim Bishop Ben Idahosa" })).toBeVisible();
    await page.getByRole("link", { name: "Create account or sign in" }).click();
    await page.waitForURL(/\/account\?next=%2Fclaim%2Fbenidahosa/);
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    expect(await noSideScroll(page)).toBe(true);
  });

  test("Account: reachable from the Home header; Bring a ministry asks for an account", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Your account" }).click();
    await page.waitForURL("**/account");
    await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
    await page.goto("/ministries/new");
    await expect(page.getByRole("link", { name: "Create account or sign in" })).toBeVisible();
  });

  test("Post page: link-preview tags and Open Faithstagram", async ({ page }) => {
    const id = await firstPostId(page);
    await page.goto(`/p/${id}`);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", new RegExp(`/api/og/${id}$`));
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /.+/);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
    await expect(page.getByRole("link", { name: "Open Faithstagram" })).toBeVisible();
  });

  test("Share image: 1200x630 JPEG under 300 KB", async ({ page, request }) => {
    const id = await firstPostId(page);
    const res = await request.get(`/api/og/${id}`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/jpeg");
    const body = await res.body();
    expect(body.length).toBeLessThan(300 * 1024);
    const meta = await sharp(body).metadata();
    expect([meta.width, meta.height]).toEqual([1200, 630]);
  });

  test("Security headers, manifest and icons", async ({ request }) => {
    const home = await request.get("/");
    expect(home.headers()["x-content-type-options"]).toBe("nosniff");
    expect(home.headers()["x-frame-options"]).toBe("DENY");
    expect(home.headers()["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    const manifest = await (await request.get("/manifest.webmanifest")).json();
    expect(manifest.name).toBe("Faithstagram");
    expect(manifest.display).toBe("standalone");
    for (const icon of manifest.icons as { src: string }[]) {
      expect((await request.get(icon.src)).status()).toBe(200);
    }
    expect((await request.get("/apple-icon.png")).status()).toBe(200);
  });

  test("Privacy, terms and support pages (App Store requirements)", async ({ page }) => {
    await page.goto("/terms");
    await expect(page.getByText("We have zero tolerance for objectionable content and abusive users.")).toBeVisible();
    await page.getByRole("navigation", { name: "Legal" }).getByRole("link", { name: "Privacy policy" }).click();
    await page.waitForURL("**/privacy");
    await expect(page.getByRole("heading", { name: "Children" })).toBeVisible();
    await page.goto("/support");
    await expect(page.getByRole("heading", { name: "Report a post or block someone" })).toBeVisible();
    expect(await noSideScroll(page)).toBe(true);
  });

  test("Studio is closed to signed-out visitors", async ({ page }) => {
    await page.goto("/studio/queue");
    await expect(page).toHaveURL(/\/studio\/login/);
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  test("Community: categories, a channel page under its verse, Explore redirects", async ({ page }) => {
    await page.goto("/explore");
    await page.waitForURL("**/community");
    await expect(page.getByRole("heading", { name: "Community" })).toBeVisible();
    await page.getByRole("navigation", { name: "Categories" }).getByRole("link", { name: "Deliberately Kind" }).click();
    await page.waitForURL("**/community/deliberately-kind");
    await expect(page.getByText("Be ye kind one to another.")).toBeVisible();
    await expect(page.getByText("Ephesians 4:32")).toBeVisible();
    expect(await noSideScroll(page)).toBe(true);
  });

  test("Share: the centre button opens the composer, which asks for an account", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Share" }).first().click();
    await page.waitForURL("**/share");
    await expect(page.getByRole("link", { name: "Create account or sign in" })).toBeVisible();
    await page.goto("/suggest");
    await expect(page.getByText(/coming soon/i).first()).toBeVisible();
  });
});
