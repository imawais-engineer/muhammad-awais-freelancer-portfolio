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

const workflowEdges = [
  [
    ["schedule-apify", "schedule", "apify"],
    ["apify-normalize", "apify", "normalize"],
    ["normalize-digest", "normalize", "digest"],
    ["digest-slack", "digest", "slack"],
    ["digest-sheets", "digest", "sheets"],
  ],
  [
    ["schedule-accounts", "schedule", "accounts"],
    ["accounts-loop", "accounts", "loop"],
    ["loop-api", "loop", "social-api"],
    ["api-code", "social-api", "outlier-code"],
    ["code-threshold", "outlier-code", "threshold"],
    ["threshold-telegram", "threshold", "telegram"],
    ["telegram-log", "telegram", "reel-log"],
    ["threshold-no-alert", "threshold", "no-alert"],
  ],
  [
    ["gmail-merge", "gmail", "merge"],
    ["form-merge", "web-form", "merge"],
    ["merge-normalize", "merge", "normalize"],
    ["normalize-classify", "normalize", "classify"],
    ["classify-route", "classify", "route"],
    ["route-slack", "route", "slack"],
    ["route-sheets", "route", "sheets"],
    ["route-ack", "route", "ack"],
  ],
  [
    ["webhook-validate", "webhook", "validate"],
    ["validate-score", "validate", "score"],
    ["score-threshold", "score", "threshold"],
    ["threshold-alert", "threshold", "sales-alert"],
    ["alert-assign", "sales-alert", "crm-assign"],
    ["assign-persist", "crm-assign", "persist"],
    ["threshold-nurture", "threshold", "nurture"],
    ["nurture-persist", "nurture", "persist"],
  ],
  [
    ["gmail-sanitize", "gmail", "sanitize"],
    ["sanitize-classify", "sanitize", "classify"],
    ["classify-switch", "classify", "switch"],
    ["switch-sponsorship", "switch", "sponsorship"],
    ["switch-collaboration", "switch", "collaboration"],
    ["switch-business", "switch", "business"],
    ["switch-other", "switch", "other"],
    ["sponsorship-slack", "sponsorship", "slack"],
    ["business-slack", "business", "slack"],
    ["sponsorship-ack", "sponsorship", "ack"],
    ["collaboration-ack", "collaboration", "ack"],
    ["business-ack", "business", "ack"],
  ],
].map((edges) => edges.map(([id, source, target]) => ({ id, source, target })));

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
  const incomingRelationshipsOf = async (nodeId: string) => {
    const node = simulator.locator(
      `[data-testid="workflow-mobile-graph"] [data-mobile-node-id="${nodeId}"]`,
    );
    return {
      sources: (await node.getAttribute("data-incoming-sources"))?.split(",").filter(Boolean) ?? [],
      relationships: await node.locator("[data-mobile-edge-id]").evaluateAll((elements) =>
        elements.map((element) => ({
          source: (element as HTMLElement).dataset.edgeSource,
          target: (element as HTMLElement).dataset.edgeTarget,
          text: element.textContent?.replace(/\s+/g, " ").trim(),
        })),
      ),
    };
  };

  await simulator
    .getByRole("button", { name: "Show workflow 2: Instagram Reels outlier detection" })
    .click();
  expect(await levelOf("telegram")).toBeLessThan(await levelOf("reel-log"));
  expect(await levelOf("telegram")).toBe(await levelOf("no-alert"));
  expect(await incomingRelationshipsOf("reel-log")).toEqual({
    sources: ["telegram"],
    relationships: [
      { source: "telegram", target: "reel-log", text: "From: Telegram alert · STORE" },
    ],
  });

  await simulator.getByRole("button", { name: "Show workflow 3: AI customer-support triage" }).click();
  await expect(simulator.getByRole("heading", { level: 2 })).toHaveText("AI customer-support triage");
  expect(await incomingRelationshipsOf("merge")).toEqual({
    sources: ["gmail", "web-form"],
    relationships: [
      { source: "gmail", target: "merge", text: "From: Gmail trigger · EMAIL" },
      { source: "web-form", target: "merge", text: "From: Web form trigger · FORM" },
    ],
  });

  await simulator.focus();
  await page.keyboard.press("ArrowRight");
  await expect(simulator.getByRole("heading", { level: 2 })).toHaveText("AI lead qualification and CRM routing");
  expect(await levelOf("sales-alert")).toBeLessThan(await levelOf("crm-assign"));
  expect(await levelOf("crm-assign")).toBeLessThan(await levelOf("persist"));
  expect(await levelOf("sales-alert")).toBe(await levelOf("nurture"));
  expect(await incomingRelationshipsOf("crm-assign")).toEqual({
    sources: ["sales-alert"],
    relationships: [
      { source: "sales-alert", target: "crm-assign", text: "From: Sales alert · ASSIGN" },
    ],
  });
  expect(await incomingRelationshipsOf("persist")).toEqual({
    sources: ["crm-assign", "nurture"],
    relationships: [
      { source: "crm-assign", target: "persist", text: "From: CRM assignment · ALL" },
      { source: "nurture", target: "persist", text: "From: Nurture + status · ALL" },
    ],
  });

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
      const edges = [...element.querySelectorAll<SVGGElement>("[data-edge-id]")].map((group) => {
        const path = group.querySelector<SVGPathElement>(":scope > path")!;
        const d = path.getAttribute("d") ?? "";
        return {
          id: group.dataset.edgeId!,
          source: group.dataset.edgeSource!,
          target: group.dataset.edgeTarget!,
          d,
          coordinates: (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number),
        };
      });
      return { graphRect: graphRect.toJSON(), nodes, edges };
    });

    expect(geometry.nodes.length).toBeGreaterThan(0);
    expect(geometry.edges.map(({ id, source, target }) => ({ id, source, target }))).toEqual(
      workflowEdges[workflowIndex],
    );

    for (const edge of geometry.edges) {
      expect(edge.d, `${edge.id} path`).toMatch(/^M /);
      expect(edge.coordinates, `${edge.id} path coordinates`).toHaveLength(8);
      const [startX, , firstControlX, , secondControlX, , endX] = edge.coordinates;
      expect(endX - startX, `${edge.id} visible horizontal gap`).toBeGreaterThanOrEqual(8);
      expect(firstControlX, `${edge.id} first control doubles back`).toBeGreaterThan(startX);
      expect(secondControlX, `${edge.id} control points cross`).toBeGreaterThanOrEqual(
        firstControlX,
      );
      expect(endX, `${edge.id} final segment doubles back`).toBeGreaterThan(secondControlX);
    }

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
