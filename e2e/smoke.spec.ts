import { expect, test } from "@playwright/test";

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
  test(`${path} renders without browser or first-party request errors`, async ({ page, baseURL }) => {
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

test("unknown paths return the branded noindex 404", async ({ page }) => {
  const response = await page.goto("/definitely-not-a-route", { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Not Found" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");
  await expect(page.getByRole("link", { name: "Projects" })).toHaveAttribute("href", "/projects");
  await expect(page.getByRole("link", { name: "Services" })).toHaveAttribute("href", "/services");
  await expect(page.getByRole("link", { name: "Contact" })).toHaveAttribute("href", "/contact");
});
