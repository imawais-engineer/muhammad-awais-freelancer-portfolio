import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

import N8nSimulator from "@/components/N8nSimulator";
import { workflowSimulations } from "@/data/workflowSimulations";

let container: HTMLDivElement;
let root: Root | undefined;
const originalMatchMedia = window.matchMedia;

const workflowNames = [
  "Slack reporting pipeline",
  "Instagram Reels outlier detection",
  "AI customer-support triage",
  "AI lead qualification and CRM routing",
  "AI email classification and auto-response",
];

const renderSimulator = () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(<N8nSimulator />);
  });
};

const byLabel = <T extends HTMLElement>(label: string) =>
  container.querySelector<T>(`[aria-label="${label}"]`)!;

const buttonWithText = (text: string) =>
  [...container.querySelectorAll("button")].find((button) => button.textContent?.trim() === text)!;

const click = (element: HTMLElement) => {
  act(() => {
    element.click();
  });
};

const goToWorkflow = (index: number) => {
  for (let step = 0; step < index; step += 1) click(byLabel("Next workflow"));
};

const currentSlideName = () => container.querySelector("h2")?.textContent;

const swipe = (startX: number, endX: number) => {
  const simulator = byLabel<HTMLElement>("Interactive n8n Workflow Simulator");
  const pointerEvent = (type: "pointerdown" | "pointerup", clientX: number) => {
    const event = new MouseEvent(type, { bubbles: true, clientX, clientY: 200 });
    Object.defineProperty(event, "pointerId", { value: 1 });
    return event;
  };

  act(() => {
    simulator.dispatchEvent(pointerEvent("pointerdown", startX));
    simulator.dispatchEvent(pointerEvent("pointerup", endX));
  });
};

const mockReducedMotion = () => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query === "(prefers-reduced-motion: reduce)",
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
};

const mobileLevelOf = (nodeId: string) =>
  Number(
    container
      .querySelector(`[data-testid="workflow-mobile-graph"] [data-mobile-node-id="${nodeId}"]`)
      ?.getAttribute("data-mobile-node-level"),
  );

const incomingSourcesOf = (nodeId: string) =>
  (container
    .querySelector(`[data-testid="workflow-mobile-graph"] [data-mobile-node-id="${nodeId}"]`)
    ?.getAttribute("data-incoming-sources") ?? "")
    .split(",")
    .filter(Boolean);

const incomingRelationshipsOf = (nodeId: string) =>
  [
    ...container.querySelectorAll<HTMLElement>(
      `[data-testid="workflow-mobile-graph"] [data-mobile-node-id="${nodeId}"] [data-mobile-edge-id]`,
    ),
  ].map((relationship) => ({
    source: relationship.dataset.edgeSource,
    target: relationship.dataset.edgeTarget,
    text: relationship.textContent?.replace(/\s+/g, " ").trim(),
  }));

const loopBackRelationshipsOf = (nodeId: string) =>
  [
    ...container.querySelectorAll<HTMLElement>(
      `[data-testid="workflow-mobile-graph"] [data-mobile-node-id="${nodeId}"] [data-mobile-loop-back-id]`,
    ),
  ].map((relationship) => ({
    source: relationship.dataset.edgeSource,
    target: relationship.dataset.edgeTarget,
    text: relationship.textContent?.replace(/\s+/g, " ").trim(),
  }));

describe("N8nSimulator", () => {
  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = undefined;
    container?.remove();
    window.matchMedia = originalMatchMedia;
    vi.useRealTimers();
  });

  it("uses only previous and next controls and reaches all five workflows", () => {
    renderSimulator();

    expect(container.querySelectorAll('[aria-label^="Show workflow "]')).toHaveLength(0);
    expect(container.querySelector('[aria-label="Choose a workflow"]')).not.toBeInTheDocument();
    expect(container.querySelectorAll("[aria-current], [aria-pressed], [role=tab]")).toHaveLength(0);
    expect(container.querySelectorAll('[aria-label="Previous workflow"]')).toHaveLength(1);
    expect(container.querySelectorAll('[aria-label="Next workflow"]')).toHaveLength(1);

    workflowNames.forEach((name, index) => {
      expect(currentSlideName()).toBe(name);
      expect(container.querySelector('[data-testid="workflow-position"]')).toHaveTextContent(
        `${index + 1} / 5`,
      );
      if (index < workflowNames.length - 1) click(byLabel("Next workflow"));
    });

    click(byLabel("Next workflow"));
    expect(currentSlideName()).toBe(workflowNames[0]);
    expect(container.querySelector('[data-testid="workflow-position"]')).toHaveTextContent("1 / 5");
  });

  it("wraps button and keyboard navigation", () => {
    renderSimulator();
    const simulator = byLabel<HTMLElement>("Interactive n8n Workflow Simulator");

    click(byLabel("Previous workflow"));
    expect(currentSlideName()).toBe(workflowNames[4]);

    simulator.focus();
    act(() => {
      simulator.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(currentSlideName()).toBe(workflowNames[0]);

    act(() => {
      simulator.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    });
    expect(currentSlideName()).toBe(workflowNames[4]);
  });

  it("supports horizontal swipe navigation and wrapping", () => {
    renderSimulator();

    swipe(280, 100);
    expect(currentSlideName()).toBe(workflowNames[1]);

    swipe(100, 280);
    expect(currentSlideName()).toBe(workflowNames[0]);

    swipe(100, 280);
    expect(currentSlideName()).toBe(workflowNames[4]);
  });

  it("announces run progress and completion", () => {
    vi.useFakeTimers();
    renderSimulator();

    click(buttonWithText("Run simulation"));
    expect(buttonWithText("Simulation running")).toBeDisabled();
    expect(container.querySelector('[role="status"]')).toHaveTextContent("Starting the daily schedule");

    act(() => {
      vi.runAllTimers();
    });

    expect(container.querySelector('[role="status"]')).toHaveTextContent("Simulation complete:");
    expect(buttonWithText("Run simulation")).toBeEnabled();
    expect(container.querySelectorAll('[data-node-state="complete"]')).toHaveLength(12);
  });

  it("cancels pending run timers on slide change and unmount", () => {
    vi.useFakeTimers();
    renderSimulator();

    click(buttonWithText("Run simulation"));
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    click(byLabel("Next workflow"));
    expect(container.querySelector('[role="status"]')).toHaveTextContent("Ready to run a visual simulation.");
    expect(vi.getTimerCount()).toBe(0);

    click(buttonWithText("Run simulation"));
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    act(() => {
      root?.unmount();
    });
    root = undefined;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("renders dependency ranks sequentially while keeping independent outputs parallel", () => {
    renderSimulator();

    expect(mobileLevelOf("slack")).toBe(mobileLevelOf("sheets"));

    goToWorkflow(1);
    expect(mobileLevelOf("telegram")).toBeLessThan(mobileLevelOf("reel-log"));
    expect(mobileLevelOf("telegram")).toBe(mobileLevelOf("no-alert"));
    expect(mobileLevelOf("loop-complete")).toBeGreaterThan(mobileLevelOf("reel-log"));

    click(byLabel("Next workflow"));
    expect(mobileLevelOf("slack")).toBe(mobileLevelOf("sheets"));
    expect(mobileLevelOf("sheets")).toBe(mobileLevelOf("ack"));

    click(byLabel("Next workflow"));
    expect(mobileLevelOf("sales-alert")).toBeLessThan(mobileLevelOf("crm-assign"));
    expect(mobileLevelOf("crm-assign")).toBeLessThan(mobileLevelOf("persist"));
    expect(mobileLevelOf("sales-alert")).toBe(mobileLevelOf("nurture"));
  });

  it("renders forward, alternative-entry, and loop-back mobile relationships", () => {
    renderSimulator();

    goToWorkflow(1);
    expect(incomingSourcesOf("loop")).toEqual(["accounts"]);
    expect(mobileLevelOf("loop")).toBeLessThan(mobileLevelOf("wait"));
    expect(incomingRelationshipsOf("reel-log")).toEqual([
      { source: "telegram", target: "reel-log", text: "From: Telegram — Send Message · STORE" },
    ]);
    expect(loopBackRelationshipsOf("reel-log")).toEqual([
      {
        source: "reel-log",
        target: "loop",
        text: "Returns to: Loop Over Items · NEXT ITEM",
      },
    ]);
    expect(loopBackRelationshipsOf("no-alert")).toEqual([
      {
        source: "no-alert",
        target: "loop",
        text: "Returns to: Loop Over Items · NEXT ITEM",
      },
    ]);

    click(byLabel("Next workflow"));
    expect(incomingSourcesOf("normalize")).toEqual(["gmail", "web-form"]);
    expect(incomingRelationshipsOf("normalize")).toEqual([]);
    expect(
      container.querySelector('[data-mobile-node-id="normalize"] [data-mobile-alternative-entry]'),
    ).toHaveTextContent("From either: Gmail Trigger / Form Trigger");

    click(byLabel("Next workflow"));
    expect(incomingSourcesOf("crm-assign")).toEqual(["sales-alert"]);
    expect(incomingRelationshipsOf("crm-assign")).toEqual([
      { source: "sales-alert", target: "crm-assign", text: "From: Slack — Notify Sales · ASSIGN" },
    ]);
    expect(incomingSourcesOf("persist")).toEqual(["crm-assign", "nurture"]);
    expect(incomingRelationshipsOf("persist")).toEqual([
      { source: "crm-assign", target: "persist", text: "From: HubSpot — Assign Owner · ALL" },
      { source: "nurture", target: "persist", text: "From: Gmail — Nurture Reply · ALL" },
    ]);
  });

  it("renders each node's explicit badge without labeling broad logic as IF", () => {
    renderSimulator();

    const renderedTag = (nodeId: string) =>
      container.querySelector(`[data-testid="workflow-mobile-graph"] [data-node-id="${nodeId}"] [data-node-tag]`)
        ?.textContent;

    expect(renderedTag("normalize")).toBe("CODE");
    goToWorkflow(1);
    expect(renderedTag("loop")).toBe("LOOP");
    expect(renderedTag("wait")).toBe("WAIT");
    expect(renderedTag("outlier-code")).toBe("CODE");
    expect(renderedTag("threshold")).toBe("IF");
    click(byLabel("Next workflow"));
    expect(renderedTag("normalize")).toBe("SET");
    expect(renderedTag("route")).toBe("SWITCH");
  });

  it("completes reduced-motion runs immediately without timers or animation", () => {
    vi.useFakeTimers();
    mockReducedMotion();
    renderSimulator();

    click(buttonWithText("Run simulation"));

    expect(container.querySelector('[role="status"]')).toHaveTextContent("Simulation complete:");
    expect(container.querySelectorAll('[data-node-state="complete"]')).toHaveLength(12);
    expect(buttonWithText("Run simulation")).toBeEnabled();
    expect(vi.getTimerCount()).toBe(0);
    expect(container.querySelector('[class*="animate-pulse"], [class*="animate-spin"]')).toBeNull();

    click(buttonWithText("Run simulation"));
    expect(buttonWithText("Run simulation")).toBeEnabled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("disables slide animation when reduced motion is requested", () => {
    mockReducedMotion();
    renderSimulator();

    expect(byLabel("Interactive n8n Workflow Simulator")).toHaveAttribute("data-reduced-motion", "true");
    expect(container.querySelector('[data-transition="none"]')).toBeInTheDocument();
  });
});

describe("workflow simulation copy", () => {
  const nodes = workflowSimulations.flatMap((workflow) => workflow.nodes);

  it("uses concise node names, operations, and outputs", () => {
    for (const node of nodes) {
      expect(node.label.length, `${node.id} label: ${node.label}`).toBeLessThanOrEqual(28);
      expect(node.detail.length, `${node.id} detail: ${node.detail}`).toBeLessThanOrEqual(30);
      expect(node.result.length, `${node.id} result: ${node.result}`).toBeLessThanOrEqual(20);
    }
  });

  it("uses the approved n8n integration and action names", () => {
    expect(workflowSimulations.map((workflow) => workflow.nodes.map((node) => node.label))).toEqual([
      [
        "Schedule Trigger",
        "HTTP Request — Apify",
        "Code — Normalize Records",
        "OpenAI — Generate Digest",
        "Slack — Send Message",
        "Google Sheets — Append Row",
      ],
      [
        "Schedule Trigger",
        "Google Sheets — Get Rows",
        "Loop Over Items",
        "Wait — Rate Limit",
        "HTTP Request — SocialCrawl",
        "Code — Calculate Median",
        "IF — Outlier ≥ 3×",
        "Telegram — Send Message",
        "Google Sheets — Append Row",
        "No Operation",
        "No Operation — Complete",
      ],
      [
        "Gmail Trigger",
        "Form Trigger",
        "Edit Fields — Normalize",
        "OpenAI — Classify Ticket",
        "Switch — Route by Urgency",
        "Slack — Send Alert",
        "Google Sheets — Append Row",
        "Gmail — Send Reply",
      ],
      [
        "Webhook",
        "IF — Validate Fields",
        "OpenAI — Score Lead",
        "IF — Score ≥ 80",
        "Slack — Notify Sales",
        "HubSpot — Assign Owner",
        "Gmail — Nurture Reply",
        "Airtable — Create Record",
      ],
      [
        "Gmail Trigger",
        "Edit Fields — Sanitize",
        "OpenAI — Classify Email",
        "Switch — Route Intent",
        "Gmail — Label Sponsorship",
        "Gmail — Label Collaboration",
        "Gmail — Label Business",
        "Gmail — Label Other",
        "Slack — Notify Team",
        "Gmail — Send Reply",
      ],
    ]);
  });

  it("removes the former marketing-style node names and keeps branch labels compact", () => {
    const oldNodeNames = [
      "Daily schedule",
      "Apify + sources",
      "Normalize + dedupe",
      "AI digest",
      "Slack channel",
      "Sheets audit log",
      "Run schedule",
      "Sheets account list",
      "Loop + rate delay",
      "SocialCrawl API",
      "Median + outlier code",
      "IF score ≥ 3×",
      "Telegram alert",
      "Durable Reel-ID log",
      "Complete quietly",
      "Gmail trigger",
      "Web form trigger",
      "Merge channels",
      "Normalize ticket",
      "AI classification",
      "Conditional router",
      "Slack escalation",
      "Sheets ticket log",
      "Customer acknowledgement",
      "Form + webhook",
      "Validate lead",
      "AI enrich + score",
      "IF score ≥ 80",
      "Sales alert",
      "CRM assignment",
      "Nurture + status",
      "Airtable / CRM record",
      "Extract + sanitize",
      "Intent switch",
      "Sponsorship label",
      "Collaboration label",
      "Business label",
      "Other label",
      "Slack notification",
      "Auto acknowledgement",
    ];
    const labels = new Set(nodes.map((node) => node.label));

    for (const oldName of oldNodeNames) expect(labels.has(oldName), oldName).toBe(false);
    for (const workflow of workflowSimulations) {
      for (const edge of workflow.edges) {
        if (edge.label) expect(edge.label.length, edge.label).toBeLessThanOrEqual(12);
      }
    }
  });
});
