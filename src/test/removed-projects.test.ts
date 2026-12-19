import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getProject, projects } from "@/data/projects";

const removedSlugs = [
  "human-in-the-loop-proposal-swarm",
  "privacy-first-sql-mcp-analyst",
  "autonomous-cicd-code-reviewer",
  "hierarchical-support-swarm",
  "brand-governed-content-critic",
];

describe("removed agentic projects", () => {
  it("are absent from the catalog", () => {
    for (const slug of removedSlugs) {
      expect(getProject(slug), slug).toBeUndefined();
      expect(projects.some((p) => p.slug === slug), slug).toBe(false);
    }
  });

  it("have permanent redirects to /projects in vercel.json", () => {
    const { redirects } = JSON.parse(readFileSync("vercel.json", "utf8"));
    for (const slug of removedSlugs) {
      expect(redirects).toContainEqual({ source: `/projects/${slug}`, destination: "/projects", permanent: true });
    }
  });
});
