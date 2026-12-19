import { workflowSimulations } from "@/data/workflowSimulations";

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

  it.each(workflowSimulations)("gives $id a branch and an output", (workflow) => {
    const outgoingCounts = workflow.edges.reduce<Record<string, number>>((counts, edge) => {
      counts[edge.source] = (counts[edge.source] ?? 0) + 1;
      return counts;
    }, {});

    expect(Object.values(outgoingCounts).some((count) => count > 1)).toBe(true);
    expect(workflow.nodes.some((node) => node.type === "output")).toBe(true);
  });
});
