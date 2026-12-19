import {
  WORKFLOW_MIN_EDGE_GAP,
  getTopologicalLevels,
  workflowSimulations,
} from "@/data/workflowSimulations";

describe("workflow simulation graphs", () => {
  it("defines exactly five scenarios with unique IDs", () => {
    expect(workflowSimulations).toHaveLength(5);
    expect(new Set(workflowSimulations.map((workflow) => workflow.id)).size).toBe(5);
  });

  it.each(workflowSimulations)("keeps $id graph references valid", (workflow) => {
    const nodeIds = workflow.nodes.map((node) => node.id);
    const edgeIds = workflow.edges.map((edge) => edge.id);

    expect(new Set(nodeIds).size).toBe(nodeIds.length);
    expect(new Set(edgeIds).size).toBe(edgeIds.length);

    for (const edge of workflow.edges) {
      expect(nodeIds, `${edge.id} source`).toContain(edge.source);
      expect(nodeIds, `${edge.id} target`).toContain(edge.target);
    }

    for (const wave of workflow.execution) {
      for (const nodeId of wave.nodeIds) expect(nodeIds, `execution node ${nodeId}`).toContain(nodeId);
      for (const edgeId of wave.edgeIds) expect(edgeIds, `execution edge ${edgeId}`).toContain(edgeId);
    }
  });

  it.each(workflowSimulations)("makes every $id node reachable from a root", (workflow) => {
    const incoming = new Map(workflow.nodes.map((node) => [node.id, 0]));
    const outgoing = new Map(workflow.nodes.map((node) => [node.id, [] as string[]]));

    for (const edge of workflow.edges) {
      incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1);
      outgoing.get(edge.source)?.push(edge.target);
    }

    const roots = workflow.nodes
      .filter((node) => node.type === "trigger" || incoming.get(node.id) === 0)
      .map((node) => node.id);
    const visited = new Set<string>();
    const queue = [...roots];

    while (queue.length) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;
      visited.add(current);
      queue.push(...(outgoing.get(current) ?? []));
    }

    expect(roots.length).toBeGreaterThan(0);
    expect(visited.size).toBe(workflow.nodes.length);
  });

  it.each(workflowSimulations)("ranks every $id dependency after its parent", (workflow) => {
    const levels = getTopologicalLevels(workflow.nodes, workflow.edges);
    const rankById = new Map(
      levels.flatMap((level, rank) => level.map((node) => [node.id, rank] as const)),
    );

    for (const edge of workflow.edges.filter((edge) => !edge.loopBack)) {
      expect(rankById.get(edge.target), edge.id).toBeGreaterThan(rankById.get(edge.source)!);
    }

    for (const edge of workflow.edges.filter((edge) => edge.loopBack)) {
      expect(rankById.get(edge.target), edge.id).toBeLessThan(rankById.get(edge.source)!);
    }
  });

  it("rejects accidental cycles and accepts only loop-backs that close a forward path", () => {
    const nodes = workflowSimulations[0].nodes.slice(0, 2);
    expect(() =>
      getTopologicalLevels(nodes, [
        { id: "forward", source: nodes[0].id, target: nodes[1].id },
        { id: "back", source: nodes[1].id, target: nodes[0].id },
      ]),
    ).toThrow("unflagged cycle");

    expect(() =>
      getTopologicalLevels(nodes, [
        { id: "forward", source: nodes[0].id, target: nodes[1].id },
        { id: "back", source: nodes[1].id, target: nodes[0].id, loopBack: true },
      ]),
    ).not.toThrow();

    expect(() =>
      getTopologicalLevels(nodes, [
        { id: "invalid-return", source: nodes[0].id, target: nodes[1].id, loopBack: true },
      ]),
    ).toThrow("must return to an ancestor");
  });

  it.each(workflowSimulations)("keeps $id desktop nodes in bounds without overlap", (workflow) => {
    const canvas = workflow.canvas;
    for (const node of workflow.nodes) {
      expect(node.position.x, `${node.id} left`).toBeGreaterThanOrEqual(0);
      expect(node.position.y, `${node.id} top`).toBeGreaterThanOrEqual(0);
      expect(node.position.x + canvas.nodeWidth, `${node.id} right`).toBeLessThanOrEqual(
        canvas.width,
      );
      expect(node.position.y + canvas.nodeHeight, `${node.id} bottom`).toBeLessThanOrEqual(
        canvas.height,
      );
    }

    for (let firstIndex = 0; firstIndex < workflow.nodes.length; firstIndex += 1) {
      const first = workflow.nodes[firstIndex];
      for (const second of workflow.nodes.slice(firstIndex + 1)) {
        const separated =
          first.position.x + canvas.nodeWidth <= second.position.x ||
          second.position.x + canvas.nodeWidth <= first.position.x ||
          first.position.y + canvas.nodeHeight <= second.position.y ||
          second.position.y + canvas.nodeHeight <= first.position.y;
        expect(separated, `${first.id} overlaps ${second.id}`).toBe(true);
      }
    }
  });

  it.each(workflowSimulations)("gives every $id forward desktop edge a visible left-to-right gap", (workflow) => {
    const nodeById = new Map(workflow.nodes.map((node) => [node.id, node]));
    for (const edge of workflow.edges.filter((candidate) => !candidate.loopBack)) {
      const sourceRight = nodeById.get(edge.source)!.position.x + workflow.canvas.nodeWidth;
      const targetLeft = nodeById.get(edge.target)!.position.x;
      expect(targetLeft, edge.id).toBeGreaterThanOrEqual(sourceRight + WORKFLOW_MIN_EDGE_GAP);
    }
  });

  it("models the Reels loop, rate limit, done output, and representative iteration", () => {
    const workflow = workflowSimulations.find(({ id }) => id === "reels-outliers")!;
    expect(workflow.nodes.find(({ id }) => id === "wait")?.label).toBe("Wait — Rate Limit");
    expect(workflow.edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: "loop", target: "wait", label: "LOOP" }),
        expect.objectContaining({ source: "loop", target: "loop-complete", label: "DONE", doneBranch: true }),
        expect.objectContaining({ source: "reel-log", target: "loop", loopBack: true }),
        expect.objectContaining({ source: "no-alert", target: "loop", loopBack: true }),
      ]),
    );
    expect(workflow.execution.at(-1)).toEqual(
      expect.objectContaining({ nodeIds: ["loop"], edgeIds: ["log-next-item"] }),
    );
    expect(workflow.completion).toContain("Representative account processed");
  });

  it("models support channels as independent alternative triggers", () => {
    const workflow = workflowSimulations.find(({ id }) => id === "support-triage")!;
    expect(workflow.nodes.some(({ label }) => label === "Merge")).toBe(false);
    expect(workflow.edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: "gmail", target: "normalize" }),
        expect.objectContaining({ source: "web-form", target: "normalize" }),
      ]),
    );
    expect(workflow.execution[0].nodeIds).toEqual(["gmail"]);
    expect(workflow.execution[1].edgeIds).toEqual(["gmail-normalize"]);
    expect(workflow.execution.flatMap(({ nodeIds }) => nodeIds)).not.toContain("web-form");
  });

  it("assigns explicit n8n-style tags instead of deriving IF from visual type", () => {
    const tagsByLabel = new Map(
      workflowSimulations.flatMap((workflow) =>
        workflow.nodes.map((node) => [node.label, node.tag] as const),
      ),
    );

    expect(tagsByLabel.get("Code — Normalize Records")).toBe("CODE");
    expect(tagsByLabel.get("Loop Over Items")).toBe("LOOP");
    expect(tagsByLabel.get("Wait — Rate Limit")).toBe("WAIT");
    expect(tagsByLabel.get("Switch — Route by Urgency")).toBe("SWITCH");
    expect(tagsByLabel.get("Edit Fields — Normalize")).toBe("SET");
    expect(tagsByLabel.get("IF — Outlier ≥ 3×")).toBe("IF");

    for (const node of workflowSimulations.flatMap((workflow) => workflow.nodes)) {
      if (/^(Code|Loop Over Items|Switch|Merge)/.test(node.label)) {
        expect(node.tag, node.label).not.toBe("IF");
      }
      expect(node.tag.length, node.label).toBeLessThanOrEqual(8);
    }
  });

  it.each(workflowSimulations)("gives $id a branch and an output", (workflow) => {
    const outgoingCounts = workflow.edges.reduce<Record<string, number>>((counts, edge) => {
      counts[edge.source] = (counts[edge.source] ?? 0) + 1;
      return counts;
    }, {});

    expect(Object.values(outgoingCounts).some((count) => count > 1)).toBe(true);
    expect(workflow.nodes.some((node) => node.type === "output")).toBe(true);
  });
});
