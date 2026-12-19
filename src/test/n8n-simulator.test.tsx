import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

import N8nSimulator from "@/components/N8nSimulator";

let container: HTMLDivElement;
let root: Root | undefined;
const originalMatchMedia = window.matchMedia;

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

const currentSlideName = () => container.querySelector("h2")?.textContent;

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

  it("navigates directly with five numbered indicators", () => {
    renderSimulator();

    expect(container.querySelectorAll('[aria-label^="Show workflow "]')).toHaveLength(5);
    expect(currentSlideName()).toBe("Slack reporting pipeline");

    const third = byLabel<HTMLButtonElement>("Show workflow 3: AI customer-support triage");
    click(third);
    expect(currentSlideName()).toBe("AI customer-support triage");
    expect(third).toHaveAttribute("aria-current", "true");
  });

  it("wraps previous and next navigation", () => {
    renderSimulator();

    click(byLabel("Previous workflow"));
    expect(currentSlideName()).toBe("AI email classification and auto-response");

    click(byLabel("Next workflow"));
    expect(currentSlideName()).toBe("Slack reporting pipeline");
  });

  it("supports left and right arrow keys while focused", () => {
    renderSimulator();
    const simulator = byLabel<HTMLElement>("Interactive n8n Workflow Simulator");

    simulator.focus();
    act(() => {
      simulator.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(currentSlideName()).toBe("Instagram Reels outlier detection");

    act(() => {
      simulator.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    });
    expect(currentSlideName()).toBe("Slack reporting pipeline");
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

    click(byLabel("Show workflow 2: Instagram Reels outlier detection"));
    expect(mobileLevelOf("telegram")).toBeLessThan(mobileLevelOf("reel-log"));
    expect(mobileLevelOf("telegram")).toBe(mobileLevelOf("no-alert"));

    click(byLabel("Show workflow 3: AI customer-support triage"));
    expect(mobileLevelOf("slack")).toBe(mobileLevelOf("sheets"));
    expect(mobileLevelOf("sheets")).toBe(mobileLevelOf("ack"));

    click(byLabel("Show workflow 4: AI lead qualification and CRM routing"));
    expect(mobileLevelOf("sales-alert")).toBeLessThan(mobileLevelOf("crm-assign"));
    expect(mobileLevelOf("crm-assign")).toBeLessThan(mobileLevelOf("persist"));
    expect(mobileLevelOf("sales-alert")).toBe(mobileLevelOf("nurture"));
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
