import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  BrainCircuit,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Database,
  GitBranch,
  Loader2,
  Play,
  Sparkles,
  Zap,
} from "lucide-react";

import {
  WORKFLOW_MIN_EDGE_GAP,
  getTopologicalLevels,
  workflowSimulations,
  type WorkflowCanvas,
  type WorkflowEdge,
  type WorkflowNode,
  type WorkflowNodeType,
} from "@/data/workflowSimulations";

const RUN_STEP_MS = 520;
const SWIPE_THRESHOLD = 52;

const nodePresentation: Record<
  WorkflowNodeType,
  { className: string; icon: typeof Zap }
> = {
  trigger: {
    className: "border-[#ff6d5a]/45 bg-[#ff6d5a]/15 text-[#ff806f]",
    icon: Zap,
  },
  action: {
    className: "border-sky-500/40 bg-sky-500/15 text-sky-300",
    icon: CircleDot,
  },
  ai: {
    className: "border-violet-500/45 bg-violet-500/15 text-violet-300",
    icon: BrainCircuit,
  },
  logic: {
    className: "border-amber-500/45 bg-amber-500/15 text-amber-300",
    icon: GitBranch,
  },
  output: {
    className: "border-emerald-500/45 bg-emerald-500/15 text-emerald-300",
    icon: Bot,
  },
  storage: {
    className: "border-cyan-500/45 bg-cyan-500/15 text-cyan-300",
    icon: Database,
  },
};

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window === "undefined"
      ? false
      : window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return reduced;
}

function edgePath(source: WorkflowNode, target: WorkflowNode, canvas: WorkflowCanvas) {
  const startX = source.position.x + canvas.nodeWidth;
  const startY = source.position.y + canvas.nodeHeight / 2;
  const endX = target.position.x;
  const endY = target.position.y + canvas.nodeHeight / 2;
  const horizontalGap = endX - startX;

  if (horizontalGap < WORKFLOW_MIN_EDGE_GAP) {
    throw new Error(
      `Workflow edge ${source.id} → ${target.id} needs at least ${WORKFLOW_MIN_EDGE_GAP} horizontal units between cards.`,
    );
  }

  const bend = horizontalGap * 0.46;
  return `M ${startX} ${startY} C ${startX + bend} ${startY}, ${endX - bend} ${endY}, ${endX} ${endY}`;
}

function loopBackPath(
  source: WorkflowNode,
  target: WorkflowNode,
  canvas: WorkflowCanvas,
  laneIndex: number,
) {
  const startX = source.position.x + canvas.nodeWidth / 2;
  const startY = source.position.y + canvas.nodeHeight;
  const endX = target.position.x + canvas.nodeWidth / 2;
  const endY = target.position.y + canvas.nodeHeight;
  const laneY = canvas.height - 22 - laneIndex * 24;

  return `M ${startX} ${startY} C ${startX} ${startY + 28}, ${startX} ${laneY}, ${startX - 28} ${laneY} L ${endX + 28} ${laneY} C ${endX} ${laneY}, ${endX} ${endY + 28}, ${endX} ${endY}`;
}

function WorkflowNodeCard({
  node,
  state,
  compact = false,
  animate = true,
}: {
  node: WorkflowNode;
  state: "idle" | "current" | "complete";
  compact?: boolean;
  animate?: boolean;
}) {
  const presentation = nodePresentation[node.type];
  const Icon = presentation.icon;

  return (
    <article
      data-node-id={node.id}
      data-node-state={state}
      aria-label={`${node.label}. ${node.detail}. ${node.result}.`}
      className={`rounded-lg border bg-[#11141d]/95 shadow-lg transition-[border-color,background-color,box-shadow,transform] duration-300 ${
        state === "current"
          ? `border-emerald-400/80 bg-emerald-950/35 shadow-[0_0_20px_rgba(16,185,129,0.24)] ${animate ? "motion-safe:animate-pulse" : ""}`
          : state === "complete"
            ? "border-emerald-500/45 bg-emerald-950/15"
            : "border-white/10"
      } ${compact ? "p-3" : "h-full p-2"}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`flex h-7 min-w-7 shrink-0 items-center justify-center rounded-md border ${presentation.className}`}
          aria-hidden="true"
        >
          {state === "complete" ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <Icon className="h-3.5 w-3.5" />
          )}
        </span>
        <span
          data-node-tag
          className="shrink-0 font-mono text-[0.5rem] font-bold tracking-[0.06em] text-muted-foreground"
        >
          {node.tag}
        </span>
      </div>
      <h3
        data-node-name
        className={`mt-1.5 break-words font-semibold leading-tight text-white ${
          compact ? "text-sm" : "text-[0.7rem]"
        }`}
      >
        {node.label}
      </h3>
      <p
        data-node-detail
        className={`mt-1 break-words leading-snug text-slate-400 ${
          compact ? "text-xs" : "text-[0.625rem]"
        }`}
      >
        {node.detail}
      </p>
      <p
        className={`mt-1.5 break-words font-mono leading-tight ${
          compact ? "text-[0.6875rem]" : "text-[0.5625rem]"
        } ${state === "idle" ? "text-slate-500" : "text-emerald-300"}`}
      >
        {node.result}
      </p>
    </article>
  );
}

function DesktopGraph({
  canvas,
  nodes,
  edges,
  nodeState,
  edgeState,
  animate,
}: {
  canvas: WorkflowCanvas;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  nodeState: (id: string) => "idle" | "current" | "complete";
  edgeState: (id: string) => "idle" | "current" | "complete";
  animate: boolean;
}) {
  const nodeMap = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const loopBackEdges = useMemo(() => edges.filter((edge) => edge.loopBack), [edges]);

  return (
    <div
      className="relative hidden overflow-hidden rounded-xl border border-white/[0.07] bg-[#070910] xl:block"
      style={{ aspectRatio: `${canvas.width} / ${canvas.height}` }}
      data-testid="workflow-desktop-graph"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage: "radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      />
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox={`0 0 ${canvas.width} ${canvas.height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <marker id="workflow-arrow-idle" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" fill="#475569" />
          </marker>
          <marker id="workflow-arrow-active" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" fill="#34d399" />
          </marker>
        </defs>
        {edges.map((edge) => {
          const source = nodeMap.get(edge.source)!;
          const target = nodeMap.get(edge.target)!;
          const state = edgeState(edge.id);
          const active = state !== "idle";
          const loopBackIndex = edge.loopBack ? loopBackEdges.indexOf(edge) : -1;
          const laneY = edge.loopBack ? canvas.height - 22 - loopBackIndex * 24 : 0;
          const labelX = edge.loopBack
            ? (source.position.x + target.position.x + canvas.nodeWidth) / 2
            : (source.position.x + canvas.nodeWidth + target.position.x) / 2;
          const labelY = edge.loopBack
            ? laneY - 8
            : (source.position.y + target.position.y) / 2 + canvas.nodeHeight / 2 - 8;

          return (
            <g
              key={edge.id}
              data-edge-id={edge.id}
              data-edge-source={edge.source}
              data-edge-target={edge.target}
              data-edge-kind={edge.loopBack ? "loop-back" : "forward"}
              data-edge-state={state}
            >
              <path
                d={
                  edge.loopBack
                    ? loopBackPath(source, target, canvas, loopBackIndex)
                    : edgePath(source, target, canvas)
                }
                fill="none"
                stroke={active ? "#34d399" : "#475569"}
                strokeWidth={active ? 2.6 : 1.7}
                strokeDasharray={edge.loopBack || state === "current" ? "8 6" : undefined}
                markerEnd={`url(#workflow-arrow-${active ? "active" : "idle"})`}
                className={state === "current" && animate ? "motion-safe:animate-pulse" : undefined}
              />
              {edge.label && (
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor="middle"
                  fill={active ? "#a7f3d0" : "#94a3b8"}
                  stroke="#070910"
                  strokeWidth="7"
                  paintOrder="stroke"
                  className="font-mono text-[9px] font-bold tracking-wider"
                >
                  {edge.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {nodes.map((node) => (
        <div
          key={node.id}
          className="absolute"
          style={{
            left: `${(node.position.x / canvas.width) * 100}%`,
            top: `${(node.position.y / canvas.height) * 100}%`,
            width: `${(canvas.nodeWidth / canvas.width) * 100}%`,
            height: `${(canvas.nodeHeight / canvas.height) * 100}%`,
          }}
        >
          <WorkflowNodeCard node={node} state={nodeState(node.id)} animate={animate} />
        </div>
      ))}
    </div>
  );
}

function MobileGraph({
  nodes,
  edges,
  nodeState,
  animate,
}: {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  nodeState: (id: string) => "idle" | "current" | "complete";
  animate: boolean;
}) {
  const levels = useMemo(() => {
    const rankedLevels = getTopologicalLevels(nodes, edges);
    const doneTargetIds = new Set(
      edges.filter((edge) => edge.doneBranch).map((edge) => edge.target),
    );
    if (doneTargetIds.size === 0) return rankedLevels;

    const activePathLevels = rankedLevels
      .map((level) => level.filter((node) => !doneTargetIds.has(node.id)))
      .filter((level) => level.length > 0);
    const doneLevel = nodes.filter((node) => doneTargetIds.has(node.id));
    return [...activePathLevels, doneLevel];
  }, [nodes, edges]);
  const nodeMap = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const incomingByTarget = useMemo(() => {
    const incoming = new Map(nodes.map((node) => [node.id, [] as WorkflowEdge[]]));
    for (const edge of edges) {
      if (!edge.loopBack) incoming.get(edge.target)!.push(edge);
    }
    return incoming;
  }, [edges, nodes]);
  const loopBackBySource = useMemo(() => {
    const returns = new Map(nodes.map((node) => [node.id, [] as WorkflowEdge[]]));
    for (const edge of edges) {
      if (edge.loopBack) returns.get(edge.source)!.push(edge);
    }
    return returns;
  }, [edges, nodes]);

  return (
    <div
      className="rounded-xl border border-white/[0.07] bg-[#070910] p-3 xl:hidden"
      data-testid="workflow-mobile-graph"
    >
      <div className="space-y-3">
        {levels.map((level, levelIndex) => (
          <div
            key={`mobile-level-${levelIndex}`}
            className="space-y-2"
            data-mobile-level={levelIndex}
            data-level-node-ids={level.map((node) => node.id).join(",")}
          >
            {level.map((node) => {
              const incomingEdges = incomingByTarget.get(node.id)!;
              const loopBackEdges = loopBackBySource.get(node.id)!;
              const alternativeEntry =
                incomingEdges.length > 1 &&
                incomingEdges.every((edge) => nodeMap.get(edge.source)?.type === "trigger");
              return (
                <div
                  key={node.id}
                  data-mobile-node-id={node.id}
                  data-mobile-node-level={levelIndex}
                  data-incoming-sources={incomingEdges.map((edge) => edge.source).join(",")}
                >
                  {incomingEdges.length > 0 && (
                    <div
                      className="mb-1.5 space-y-1"
                      aria-label={`Incoming relationships for ${node.label}`}
                    >
                      {alternativeEntry ? (
                        <div
                          className="rounded border border-slate-700 bg-slate-900/80 px-2 py-1 font-mono text-[0.6rem] leading-snug text-slate-300"
                          data-mobile-alternative-entry
                          data-alternative-sources={incomingEdges.map((edge) => edge.source).join(",")}
                        >
                          <span className="font-bold text-slate-400">From either:</span>{" "}
                          <span className="text-slate-100">
                            {incomingEdges.map((edge) => nodeMap.get(edge.source)!.label).join(" / ")}
                          </span>
                        </div>
                      ) : (
                        incomingEdges.map((edge) => {
                          const source = nodeMap.get(edge.source)!;
                          return (
                            <div
                              key={edge.id}
                              className="rounded border border-slate-700 bg-slate-900/80 px-2 py-1 font-mono text-[0.6rem] leading-snug text-slate-300"
                              data-mobile-edge-id={edge.id}
                              data-edge-source={edge.source}
                              data-edge-target={edge.target}
                            >
                              <span className="font-bold text-slate-400">From:</span>{" "}
                              <span className="text-slate-100">{source.label}</span>
                              {edge.label && (
                                <>
                                  {" · "}
                                  <span className="font-bold tracking-wider text-amber-200">
                                    {edge.label}
                                  </span>
                                </>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                  <WorkflowNodeCard
                    node={node}
                    state={nodeState(node.id)}
                    compact
                    animate={animate}
                  />
                  {loopBackEdges.map((edge) => (
                    <div
                      key={edge.id}
                      className="mt-1.5 rounded border border-dashed border-amber-500/50 bg-amber-950/20 px-2 py-1 font-mono text-[0.6rem] leading-snug text-amber-100"
                      data-mobile-loop-back-id={edge.id}
                      data-edge-source={edge.source}
                      data-edge-target={edge.target}
                      data-edge-kind="loop-back"
                    >
                      <span className="font-bold text-amber-300">Returns to:</span>{" "}
                      <span>{nodeMap.get(edge.target)!.label}</span>
                      {edge.label && <span className="font-bold tracking-wider"> · {edge.label}</span>}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function N8nSimulator() {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [runState, setRunState] = useState<"idle" | "running" | "complete">("idle");
  const [activeWave, setActiveWave] = useState(-1);
  const [status, setStatus] = useState("Ready to run a visual simulation.");
  const timersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);
  const runIdRef = useRef(0);
  const pointerStartRef = useRef<{ x: number; y: number; id: number } | null>(null);
  const reduceMotion = usePrefersReducedMotion();
  const workflow = workflowSimulations[selectedIndex];

  const clearRun = useCallback(() => {
    runIdRef.current += 1;
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
  }, []);

  const resetSimulation = useCallback(() => {
    clearRun();
    if (!mountedRef.current) return;
    setRunState("idle");
    setActiveWave(-1);
    setStatus("Ready to run a visual simulation.");
  }, [clearRun]);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
      clearRun();
    };
  }, [clearRun]);

  const selectWorkflow = useCallback(
    (nextIndex: number) => {
      resetSimulation();
      setSelectedIndex((nextIndex + workflowSimulations.length) % workflowSimulations.length);
    },
    [resetSimulation],
  );

  const previous = useCallback(
    () => selectWorkflow(selectedIndex - 1),
    [selectWorkflow, selectedIndex],
  );
  const next = useCallback(
    () => selectWorkflow(selectedIndex + 1),
    [selectWorkflow, selectedIndex],
  );

  const runSimulation = () => {
    if (runState === "running") return;
    clearRun();
    const runId = runIdRef.current;
    setRunState("running");
    setActiveWave(0);
    setStatus(workflow.execution[0].status);

    if (reduceMotion) {
      setActiveWave(workflow.execution.length);
      setRunState("complete");
      setStatus(`Simulation complete: ${workflow.completion}`);
      return;
    }

    workflow.execution.slice(1).forEach((wave, index) => {
      const timer = window.setTimeout(() => {
        if (!mountedRef.current || runIdRef.current !== runId) return;
        setActiveWave(index + 1);
        setStatus(wave.status);
      }, (index + 1) * RUN_STEP_MS);
      timersRef.current.push(timer);
    });

    const completionTimer = window.setTimeout(() => {
      if (!mountedRef.current || runIdRef.current !== runId) return;
      setActiveWave(workflow.execution.length);
      setRunState("complete");
      setStatus(`Simulation complete: ${workflow.completion}`);
      timersRef.current = [];
    }, workflow.execution.length * RUN_STEP_MS);
    timersRef.current.push(completionTimer);
  };

  const completedNodeIds = useMemo(
    () =>
      new Set(
        workflow.execution
          .slice(0, runState === "complete" ? workflow.execution.length : Math.max(activeWave, 0))
          .flatMap((wave) => wave.nodeIds),
      ),
    [activeWave, runState, workflow],
  );
  const currentNodeIds = useMemo(
    () =>
      new Set(
        runState === "running" && activeWave >= 0
          ? workflow.execution[activeWave]?.nodeIds ?? []
          : [],
      ),
    [activeWave, runState, workflow],
  );
  const completedEdgeIds = useMemo(
    () =>
      new Set(
        workflow.execution
          .slice(0, runState === "complete" ? workflow.execution.length : Math.max(activeWave, 0))
          .flatMap((wave) => wave.edgeIds),
      ),
    [activeWave, runState, workflow],
  );
  const currentEdgeIds = useMemo(
    () =>
      new Set(
        runState === "running" && activeWave >= 0
          ? workflow.execution[activeWave]?.edgeIds ?? []
          : [],
      ),
    [activeWave, runState, workflow],
  );

  const nodeState = useCallback(
    (id: string) =>
      currentNodeIds.has(id)
        ? ("current" as const)
        : completedNodeIds.has(id)
          ? ("complete" as const)
          : ("idle" as const),
    [completedNodeIds, currentNodeIds],
  );
  const edgeState = useCallback(
    (id: string) =>
      currentEdgeIds.has(id)
        ? ("current" as const)
        : completedEdgeIds.has(id)
          ? ("complete" as const)
          : ("idle" as const),
    [completedEdgeIds, currentEdgeIds],
  );

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      previous();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      next();
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLElement>) => {
    pointerStartRef.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || start.id !== event.pointerId) return;
    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaX) < SWIPE_THRESHOLD || Math.abs(deltaX) <= Math.abs(deltaY) * 1.2) return;
    if (deltaX < 0) next();
    else previous();
  };

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label="Interactive n8n Workflow Simulator"
      aria-describedby="workflow-simulator-instructions"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        pointerStartRef.current = null;
      }}
      className="relative touch-pan-y overflow-clip rounded-xl border border-panel-border bg-[#090b11] p-4 shadow-2xl backdrop-blur focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:p-5"
      data-reduced-motion={reduceMotion ? "true" : "false"}
      data-testid="workflow-simulator"
    >
      <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#ff6d5a]/10 blur-3xl" />
      <p id="workflow-simulator-instructions" className="sr-only">
        Use the previous and next controls, horizontal swipe, or left and right arrow keys to change workflows.
      </p>

      <header className="relative border-b border-panel-border pb-4">
        <div className="flex items-center gap-2 font-mono text-[0.6875rem] font-bold uppercase tracking-wider text-[#ff806f]">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Interactive n8n Workflow Simulator</span>
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          Visual examples only. No external services are called.
        </p>
      </header>

      <div
        key={workflow.id}
        className={reduceMotion ? "relative py-4" : "relative py-4 motion-safe:animate-fade-up"}
        data-transition={reduceMotion ? "none" : "slide"}
      >
        <div
          className="mb-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-5"
          data-testid="workflow-heading-row"
        >
          <div className="min-w-0" data-testid="workflow-copy">
            <p
              className="font-mono text-[0.625rem] font-bold uppercase tracking-[0.14em] text-primary sm:tracking-[0.18em]"
              data-testid="workflow-position"
            >
              {workflow.eyebrow} · {selectedIndex + 1} / {workflowSimulations.length}
            </p>
            <h2 id="workflow-slide-title" className="mt-1 text-base font-semibold text-white sm:text-lg">
              {workflow.name}
            </h2>
            <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {workflow.summary}
            </p>
          </div>

          <nav
            className="flex items-center justify-center gap-3 md:justify-end"
            aria-label="Workflow navigation"
            data-testid="workflow-navigation"
          >
            <button
              type="button"
              onClick={previous}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-panel-border bg-panel/70 text-foreground transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-[#090b11]"
              aria-label="Previous workflow"
              aria-controls="workflow-slide"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={next}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-panel-border bg-panel/70 text-foreground transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-[#090b11]"
              aria-label="Next workflow"
              aria-controls="workflow-slide"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </nav>
        </div>

        <div
          id="workflow-slide"
          role="group"
          aria-roledescription="slide"
          aria-labelledby="workflow-slide-title"
        >
          <DesktopGraph
            canvas={workflow.canvas}
            nodes={workflow.nodes}
            edges={workflow.edges}
            nodeState={nodeState}
            edgeState={edgeState}
            animate={!reduceMotion}
          />
          <MobileGraph
            nodes={workflow.nodes}
            edges={workflow.edges}
            nodeState={nodeState}
            animate={!reduceMotion}
          />
        </div>
      </div>

      <footer className="relative flex flex-col gap-3 border-t border-panel-border pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          className={`flex min-h-11 items-center gap-2 font-mono text-[0.6875rem] ${
            runState === "complete"
              ? "text-emerald-300"
              : runState === "running"
                ? "text-amber-300"
                : "text-muted-foreground"
          }`}
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-testid="simulation-status"
        >
          {runState === "running" ? (
            <Loader2 className="h-4 w-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
          ) : runState === "complete" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_#10b981]" aria-hidden="true" />
          )}
          <span>{status}</span>
        </div>

        <button
          type="button"
          onClick={runSimulation}
          disabled={runState === "running"}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-400 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-emerald-950 transition-[background-color,box-shadow] hover:bg-emerald-300 hover:shadow-[0_0_16px_rgba(16,185,129,0.35)] disabled:cursor-not-allowed disabled:opacity-55 sm:w-auto"
        >
          {runState === "running" ? (
            <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
          ) : (
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
          )}
          {runState === "running" ? "Simulation running" : "Run simulation"}
        </button>
      </footer>
    </section>
  );
}
