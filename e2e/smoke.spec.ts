import { expect, test } from "@playwright/test";

// These checks cover generated files through the local static server. Vercel
// clean URLs and redirects require validation on a preview deployment.

const routes = [
  "/",
  "/projects",
  "/projects/ai-lead-qualification-real-estate",
  "/projects/instagram-reel-recreation-gemini-minimax",
  "/services",
  "/contact",
  "/media-kit",
];

for (const path of routes) {
  test(`${path} renders through the local static server without browser or first-party request errors`, async ({ page, baseURL }) => {
    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    page.on("requestfailed", (request) => {
      if (request.url().startsWith(baseURL!)) failedRequests.push(`${request.method()} ${request.url()}`);
    });

    const response = await page.goto(path, { waitUntil: "networkidle" });
    expect(response?.status()).toBe(200);
    expect(response?.headers()["content-security-policy"]).toContain("script-src 'self'");
    await expect(page.locator("h1").first()).toBeVisible();
    expect(await page.locator("h1").count()).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);

    await page.locator("img").evaluateAll((images) => {
      for (const image of images) (image as HTMLImageElement).loading = "eager";
    });
    await page.waitForFunction(() => [...document.images].every((image) => image.complete));
    const brokenImages = await page.locator("img").evaluateAll((images) =>
      images.filter((image) => !(image as HTMLImageElement).complete || (image as HTMLImageElement).naturalWidth === 0)
        .map((image) => (image as HTMLImageElement).src),
    );
    expect(brokenImages).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedRequests).toEqual([]);
  });
}

test("homepage mobile hero leads with the value proposition and primary CTA", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 851 });
  await page.goto("/", { waitUntil: "networkidle" });
  const heading = await page.locator("h1").boundingBox();
  const profile = await page.locator(".profile-card").boundingBox();
  const primaryCta = await page.getByRole("link", { name: "Start an AI automation project" }).first().boundingBox();
  expect(heading).not.toBeNull();
  expect(profile).not.toBeNull();
  expect(primaryCta).not.toBeNull();
  expect(heading!.y).toBeLessThan(profile!.y);
  expect(primaryCta!.y).toBeLessThan(profile!.y);
  expect(primaryCta!.height).toBeGreaterThanOrEqual(44);
});

test("local static server returns the branded noindex 404 for unknown paths", async ({ page }) => {
  const response = await page.goto("/definitely-not-a-route", { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Not Found" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");
  await expect(page.getByRole("link", { name: "Projects" })).toHaveAttribute("href", "/projects");
  await expect(page.getByRole("link", { name: "Services" })).toHaveAttribute("href", "/services");
  await expect(page.getByRole("link", { name: "Contact" })).toHaveAttribute("href", "/contact");
});
