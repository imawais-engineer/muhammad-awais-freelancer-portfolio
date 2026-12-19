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

test("homepage workflow simulator supports carousel and simulation interactions", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.goto("/", { waitUntil: "networkidle" });
  const simulator = page.getByRole("region", { name: "Interactive n8n Workflow Simulator" });
  const indicators = simulator.locator('[aria-label^="Show workflow "]');
  await expect(indicators).toHaveCount(5);

  const levelOf = async (nodeId: string) =>
    Number(
      await simulator
        .locator(`[data-testid="workflow-mobile-graph"] [data-mobile-node-id="${nodeId}"]`)
        .getAttribute("data-mobile-node-level"),
    );

  await simulator
    .getByRole("button", { name: "Show workflow 2: Instagram Reels outlier detection" })
    .click();
  expect(await levelOf("telegram")).toBeLessThan(await levelOf("reel-log"));
  expect(await levelOf("telegram")).toBe(await levelOf("no-alert"));

  await simulator.getByRole("button", { name: "Show workflow 3: AI customer-support triage" }).click();
  await expect(simulator.getByRole("heading", { level: 2 })).toHaveText("AI customer-support triage");

  await simulator.focus();
  await page.keyboard.press("ArrowRight");
  await expect(simulator.getByRole("heading", { level: 2 })).toHaveText("AI lead qualification and CRM routing");
  expect(await levelOf("sales-alert")).toBeLessThan(await levelOf("crm-assign"));
  expect(await levelOf("crm-assign")).toBeLessThan(await levelOf("persist"));
  expect(await levelOf("sales-alert")).toBe(await levelOf("nurture"));

  await simulator.dispatchEvent("pointerdown", { pointerId: 1, clientX: 330, clientY: 420 });
  await simulator.dispatchEvent("pointerup", { pointerId: 1, clientX: 110, clientY: 426 });
  await expect(simulator.getByRole("heading", { level: 2 })).toHaveText(
    "AI email classification and auto-response",
  );

  const runButton = simulator.getByRole("button", { name: "Run simulation" });
  await expect(runButton).toHaveCSS("min-height", "44px");
  await runButton.click();
  await expect(simulator.getByRole("button", { name: "Simulation running" })).toBeDisabled();
  await expect(simulator.getByRole("status")).toContainText("Simulation complete", { timeout: 6_000 });

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  expect(consoleErrors).toEqual([]);
});

test("desktop workflow graphs keep every card visible and every edge rendered", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.goto("/", { waitUntil: "networkidle" });
  const simulator = page.getByRole("region", { name: "Interactive n8n Workflow Simulator" });

  for (let workflowIndex = 0; workflowIndex < 5; workflowIndex += 1) {
    if (workflowIndex > 0) {
      await simulator.locator('[aria-label^="Show workflow "]').nth(workflowIndex).click();
    }

    const graph = simulator.getByTestId("workflow-desktop-graph");
    await expect(graph).toBeVisible();
    const geometry = await graph.evaluate((element) => {
      const graphRect = element.getBoundingClientRect();
      const nodes = [...element.querySelectorAll<HTMLElement>("[data-node-id]")].map((node) => ({
        id: node.dataset.nodeId!,
        rect: node.getBoundingClientRect().toJSON(),
      }));
      const paths = [...element.querySelectorAll<SVGPathElement>("[data-edge-id] > path")].map(
        (path) => path.getAttribute("d"),
      );
      return { graphRect: graphRect.toJSON(), nodes, paths };
    });

    expect(geometry.nodes.length).toBeGreaterThan(0);
    expect(geometry.paths.length).toBeGreaterThan(0);
    expect(geometry.paths.every((path) => Boolean(path?.startsWith("M ")))).toBe(true);

    for (const node of geometry.nodes) {
      expect(node.rect.left, `${node.id} clipped left`).toBeGreaterThanOrEqual(
        geometry.graphRect.left - 1,
      );
      expect(node.rect.top, `${node.id} clipped top`).toBeGreaterThanOrEqual(geometry.graphRect.top - 1);
      expect(node.rect.right, `${node.id} clipped right`).toBeLessThanOrEqual(
        geometry.graphRect.right + 1,
      );
      expect(node.rect.bottom, `${node.id} clipped bottom`).toBeLessThanOrEqual(
        geometry.graphRect.bottom + 1,
      );
    }

    for (let firstIndex = 0; firstIndex < geometry.nodes.length; firstIndex += 1) {
      const first = geometry.nodes[firstIndex];
      for (const second of geometry.nodes.slice(firstIndex + 1)) {
        const overlaps =
          first.rect.left < second.rect.right - 0.5 &&
          first.rect.right > second.rect.left + 0.5 &&
          first.rect.top < second.rect.bottom - 0.5 &&
          first.rect.bottom > second.rect.top + 0.5;
        expect(overlaps, `${first.id} overlaps ${second.id}`).toBe(false);
      }
    }
  }

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  expect(consoleErrors).toEqual([]);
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
