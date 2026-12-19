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
    ["loop-wait", "loop", "wait"],
    ["wait-api", "wait", "social-api"],
    ["api-code", "social-api", "outlier-code"],
    ["code-threshold", "outlier-code", "threshold"],
    ["threshold-telegram", "threshold", "telegram"],
    ["telegram-log", "telegram", "reel-log"],
    ["threshold-no-alert", "threshold", "no-alert"],
    ["loop-done", "loop", "loop-complete"],
    ["log-next-item", "reel-log", "loop", "loop-back"],
    ["no-alert-next-item", "no-alert", "loop", "loop-back"],
  ],
  [
    ["gmail-normalize", "gmail", "normalize"],
    ["form-normalize", "web-form", "normalize"],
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
].map((edges) =>
  edges.map(([id, source, target, kind = "forward"]) => ({ id, source, target, kind })),
);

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

test("homepage workflow simulator supports arrows, swipe, keyboard, and simulation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.goto("/", { waitUntil: "networkidle" });
  const simulator = page.getByRole("region", { name: "Interactive n8n Workflow Simulator" });
  const previous = simulator.getByRole("button", { name: "Previous workflow" });
  const next = simulator.getByRole("button", { name: "Next workflow" });
  await expect(previous).toHaveCount(1);
  await expect(next).toHaveCount(1);
  await expect(simulator.locator('[aria-label^="Show workflow "]')).toHaveCount(0);
  await expect(simulator.locator("[aria-current], [aria-pressed], [role=tab]")).toHaveCount(0);
  await expect(previous).toHaveCSS("height", "44px");
  await expect(previous).toHaveCSS("width", "44px");
  await expect(next).toHaveCSS("height", "44px");
  await expect(next).toHaveCSS("width", "44px");

  const position = simulator.getByTestId("workflow-position");
  await expect(simulator.getByRole("heading", { level: 2 })).toHaveText("Slack reporting pipeline");
  await expect(position).toContainText("1 / 5");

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

  await next.click();
  await expect(simulator.getByRole("heading", { level: 2 })).toHaveText(
    "Instagram Reels outlier detection",
  );
  await expect(position).toContainText("2 / 5");
  expect(await levelOf("telegram")).toBeLessThan(await levelOf("reel-log"));
  expect(await levelOf("telegram")).toBe(await levelOf("no-alert"));
  expect(await levelOf("loop-complete")).toBeGreaterThan(await levelOf("reel-log"));
  expect(await incomingRelationshipsOf("reel-log")).toEqual({
    sources: ["telegram"],
    relationships: [
      { source: "telegram", target: "reel-log", text: "From: Telegram — Send Message · STORE" },
    ],
  });
  await expect(
    simulator.locator('[data-mobile-node-id="reel-log"] [data-mobile-loop-back-id="log-next-item"]'),
  ).toContainText("Returns to: Loop Over Items · NEXT ITEM");
  expect(await levelOf("loop")).toBeLessThan(await levelOf("wait"));

  await next.click();
  await expect(simulator.getByRole("heading", { level: 2 })).toHaveText("AI customer-support triage");
  await expect(position).toContainText("3 / 5");
  expect(await incomingRelationshipsOf("normalize")).toEqual({
    sources: ["gmail", "web-form"],
    relationships: [],
  });
  await expect(simulator.locator('[data-mobile-node-id="normalize"] [data-mobile-alternative-entry]')).toHaveText(
    "From either: Gmail Trigger / Form Trigger",
  );

  await simulator.focus();
  await page.keyboard.press("ArrowRight");
  await expect(simulator.getByRole("heading", { level: 2 })).toHaveText(
    "AI lead qualification and CRM routing",
  );
  await expect(position).toContainText("4 / 5");
  expect(await levelOf("sales-alert")).toBeLessThan(await levelOf("crm-assign"));
  expect(await levelOf("crm-assign")).toBeLessThan(await levelOf("persist"));
  expect(await levelOf("sales-alert")).toBe(await levelOf("nurture"));
  expect(await incomingRelationshipsOf("crm-assign")).toEqual({
    sources: ["sales-alert"],
    relationships: [
      { source: "sales-alert", target: "crm-assign", text: "From: Slack — Notify Sales · ASSIGN" },
    ],
  });
  expect(await incomingRelationshipsOf("persist")).toEqual({
    sources: ["crm-assign", "nurture"],
    relationships: [
      { source: "crm-assign", target: "persist", text: "From: HubSpot — Assign Owner · ALL" },
      { source: "nurture", target: "persist", text: "From: Gmail — Nurture Reply · ALL" },
    ],
  });

  await simulator.dispatchEvent("pointerdown", { pointerId: 1, clientX: 330, clientY: 420 });
  await simulator.dispatchEvent("pointerup", { pointerId: 1, clientX: 110, clientY: 426 });
  await expect(simulator.getByRole("heading", { level: 2 })).toHaveText(
    "AI email classification and auto-response",
  );
  await expect(position).toContainText("5 / 5");

  await next.click();
  await expect(simulator.getByRole("heading", { level: 2 })).toHaveText("Slack reporting pipeline");
  await expect(position).toContainText("1 / 5");
  await previous.click();
  await expect(simulator.getByRole("heading", { level: 2 })).toHaveText(
    "AI email classification and auto-response",
  );
  await expect(position).toContainText("5 / 5");

  const runButton = simulator.getByRole("button", { name: "Run simulation" });
  await expect(runButton).toHaveCSS("min-height", "44px");
  await runButton.click();
  await expect(simulator.getByRole("button", { name: "Simulation running" })).toBeDisabled();
  await expect(simulator.getByRole("status")).toContainText("Simulation complete", { timeout: 6_000 });

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  expect(consoleErrors).toEqual([]);
});


test("simulator layout fits every target viewport without overlap or clipping", async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  const widths = [320, 375, 390, 768, 1024, 1280, 1440, 1920];
  const names = [
    "Slack reporting pipeline",
    "Instagram Reels outlier detection",
    "AI customer-support triage",
    "AI lead qualification and CRM routing",
    "AI email classification and auto-response",
  ];
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("requestfailed", (request) => {
    if (request.url().startsWith(baseURL!)) failedRequests.push(`${request.method()} ${request.url()}`);
  });

  await page.goto("/", { waitUntil: "networkidle" });
  const simulator = page.getByRole("region", { name: "Interactive n8n Workflow Simulator" });

  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 768 ? 900 : 1000 });

    for (let workflowIndex = 0; workflowIndex < names.length; workflowIndex += 1) {
      await expect(simulator.getByRole("heading", { level: 2 })).toHaveText(names[workflowIndex]);
      const geometry = await simulator.evaluate((element) => {
        const rect = (target: Element) => target.getBoundingClientRect().toJSON();
        const visible = (target: Element) => {
          const bounds = target.getBoundingClientRect();
          return bounds.width > 0 && bounds.height > 0 && getComputedStyle(target).visibility !== "hidden";
        };
        const simulatorRect = rect(element);
        const headingRowRect = rect(element.querySelector<HTMLElement>('[data-testid="workflow-heading-row"]')!);
        const copyRect = rect(element.querySelector<HTMLElement>('[data-testid="workflow-copy"]')!);
        const controls = [...element.querySelectorAll<HTMLElement>(
          '[aria-label="Previous workflow"], [aria-label="Next workflow"]',
        )].filter(visible).map((control) => ({
          label: control.getAttribute("aria-label"),
          rect: rect(control),
        }));
        const controlGroupRect = {
          left: Math.min(...controls.map(({ rect: bounds }) => bounds.left)),
          right: Math.max(...controls.map(({ rect: bounds }) => bounds.right)),
          top: Math.min(...controls.map(({ rect: bounds }) => bounds.top)),
          bottom: Math.max(...controls.map(({ rect: bounds }) => bounds.bottom)),
        };
        const cards = [...element.querySelectorAll<HTMLElement>("[data-node-id]")]
          .filter(visible)
          .map((card) => {
            const graph = card.closest<HTMLElement>(
              '[data-testid="workflow-desktop-graph"], [data-testid="workflow-mobile-graph"]',
            )!;
            return {
              id: card.dataset.nodeId,
              rect: rect(card),
              graphRect: rect(graph),
              contentFits:
                card.scrollWidth <= card.clientWidth + 1 && card.scrollHeight <= card.clientHeight + 1,
            };
          });
        const text = [...element.querySelectorAll<HTMLElement>(
          "[data-node-name], [data-node-detail], [data-testid=workflow-position], h2",
        )].filter(visible).map((item) => ({
          text: item.textContent?.trim(),
          fits:
            item.scrollWidth <= item.clientWidth + 1 && item.scrollHeight <= item.clientHeight + 1,
        }));
        const desktopGraph = element.querySelector<HTMLElement>('[data-testid="workflow-desktop-graph"]');
        const contentRegions = [
          element.querySelector<HTMLElement>(":scope > header"),
          element.querySelector<HTMLElement>(":scope > [data-transition]"),
          element.querySelector<HTMLElement>(":scope > footer"),
        ].filter((region): region is HTMLElement => Boolean(region)).map((region) => ({
          name: region.tagName.toLowerCase(),
          rect: rect(region),
        }));
        return {
          pageFits: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
          simulatorRect,
          headingRowRect,
          copyRect,
          simulatorScrollLeft: element.scrollLeft,
          controls,
          controlGroupRect,
          cards,
          text,
          contentRegions,
          desktopVisible: desktopGraph ? visible(desktopGraph) : false,
        };
      });

      expect(geometry.pageFits, `${width}px workflow ${workflowIndex + 1} page overflow`).toBe(true);
      expect(geometry.simulatorScrollLeft, `${width}px simulator internal horizontal scroll`).toBe(0);
      for (const region of geometry.contentRegions) {
        expect(region.rect.left, `${width}px ${region.name} content clipped left`).toBeGreaterThanOrEqual(
          geometry.simulatorRect.left - 1,
        );
        expect(region.rect.right, `${width}px ${region.name} content clipped right`).toBeLessThanOrEqual(
          geometry.simulatorRect.right + 1,
        );
      }
      expect(geometry.controls, `${width}px navigation control count`).toHaveLength(2);
      for (const control of geometry.controls) {
        expect(control.rect.width, `${width}px ${control.label} width`).toBeGreaterThanOrEqual(43.9);
        expect(control.rect.height, `${width}px ${control.label} height`).toBeGreaterThanOrEqual(43.9);
        expect(control.rect.left, `${width}px ${control.label} left overflow`).toBeGreaterThanOrEqual(
          geometry.simulatorRect.left - 1,
        );
        expect(control.rect.right, `${width}px ${control.label} right overflow`).toBeLessThanOrEqual(
          geometry.simulatorRect.right + 1,
        );
      }

      if (width === 320 || width === 390) {
        const rowCenter = (geometry.headingRowRect.left + geometry.headingRowRect.right) / 2;
        const controlCenter =
          (geometry.controlGroupRect.left + geometry.controlGroupRect.right) / 2;
        expect(Math.abs(controlCenter - rowCenter), `${width}px arrows centered below copy`).toBeLessThanOrEqual(1);
        expect(geometry.controlGroupRect.top, `${width}px arrows follow summary`).toBeGreaterThanOrEqual(
          geometry.copyRect.bottom + 10,
        );
      }

      if (width === 1280 || width === 1440) {
        expect(
          Math.abs(geometry.controlGroupRect.right - geometry.headingRowRect.right),
          `${width}px arrows align to heading row right`,
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(geometry.controlGroupRect.top - geometry.headingRowRect.top),
          `${width}px arrows align to heading row top`,
        ).toBeLessThanOrEqual(1);
      }

      expect(geometry.cards.length, `${width}px workflow ${workflowIndex + 1} visible cards`).toBeGreaterThan(0);
      for (const card of geometry.cards) {
        expect(card.rect.left, `${width}px ${card.id} clipped left`).toBeGreaterThanOrEqual(
          card.graphRect.left - 1,
        );
        expect(card.rect.top, `${width}px ${card.id} clipped top`).toBeGreaterThanOrEqual(
          card.graphRect.top - 1,
        );
        expect(card.rect.right, `${width}px ${card.id} clipped right`).toBeLessThanOrEqual(
          card.graphRect.right + 1,
        );
        expect(card.rect.bottom, `${width}px ${card.id} clipped bottom`).toBeLessThanOrEqual(
          card.graphRect.bottom + 1,
        );
        expect(card.contentFits, `${width}px ${card.id} card content clipping`).toBe(true);
      }
      for (const textBox of geometry.text) {
        expect(textBox.fits, `${width}px clipped text: ${textBox.text}`).toBe(true);
      }

      if (geometry.desktopVisible) {
        for (let firstIndex = 0; firstIndex < geometry.cards.length; firstIndex += 1) {
          const first = geometry.cards[firstIndex];
          for (const second of geometry.cards.slice(firstIndex + 1)) {
            const overlaps =
              first.rect.left < second.rect.right - 0.5 &&
              first.rect.right > second.rect.left + 0.5 &&
              first.rect.top < second.rect.bottom - 0.5 &&
              first.rect.bottom > second.rect.top + 0.5;
            expect(overlaps, `${width}px ${first.id} overlaps ${second.id}`).toBe(false);
          }
        }
      }

      await simulator.getByRole("button", { name: "Next workflow" }).click();
    }
  }

  expect(consoleErrors).toEqual([]);
  expect(failedRequests).toEqual([]);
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
      await simulator.getByRole("button", { name: "Next workflow" }).click();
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
        const transform = path.getScreenCTM()!;
        const totalLength = path.getTotalLength();
        const samples = Array.from({ length: 39 }, (_, index) => {
          const point = path.getPointAtLength((totalLength * (index + 1)) / 40);
          const screenPoint = new DOMPoint(point.x, point.y).matrixTransform(transform);
          return { x: screenPoint.x, y: screenPoint.y };
        });
        return {
          id: group.dataset.edgeId!,
          source: group.dataset.edgeSource!,
          target: group.dataset.edgeTarget!,
          kind: group.dataset.edgeKind!,
          dasharray: path.getAttribute("stroke-dasharray"),
          d,
          samples,
          coordinates: (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number),
        };
      });
      return { graphRect: graphRect.toJSON(), nodes, edges };
    });

    expect(geometry.nodes.length).toBeGreaterThan(0);
    expect(geometry.edges.map(({ id, source, target, kind }) => ({ id, source, target, kind }))).toEqual(
      workflowEdges[workflowIndex],
    );

    for (const edge of geometry.edges) {
      expect(edge.d, `${edge.id} path`).toMatch(/^M /);
      if (edge.kind === "loop-back") {
        expect(edge.d, `${edge.id} curved return path`).toContain(" L ");
        expect(edge.dasharray, `${edge.id} dashed return path`).toBe("8 6");
      } else {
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
        if (node.id === edge.source || node.id === edge.target) continue;
        const crossesCard = edge.samples.some(
          (point) =>
            point.x > node.rect.left + 1 &&
            point.x < node.rect.right - 1 &&
            point.y > node.rect.top + 1 &&
            point.y < node.rect.bottom - 1,
        );
        expect(crossesCard, `${edge.id} crosses through ${node.id}`).toBe(false);
      }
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

test("site header switches cleanly from mobile to desktop navigation at 1024px", async ({ page }) => {
  const boundaryCases = [
    { width: 768, mobile: true },
    { width: 800, mobile: true },
    { width: 1023, mobile: true },
    { width: 1024, mobile: false },
  ];

  for (const { width, mobile } of boundaryCases) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });

    const primaryNav = page.getByRole("navigation", { name: "Primary" });
    const menuButton = page.getByRole("button", { name: "Open menu" });
    if (mobile) {
      await expect(primaryNav).toBeHidden();
      await expect(menuButton).toBeVisible();
      await menuButton.click();
      await expect(page.getByRole("navigation", { name: "Mobile" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Close menu" })).toBeVisible();
    } else {
      await expect(primaryNav).toBeVisible();
      await expect(menuButton).toBeHidden();
      await expect(page.getByRole("navigation", { name: "Mobile" })).toHaveCount(0);
    }

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
      ),
      `${width}px header overflow`,
    ).toBe(true);
  }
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
