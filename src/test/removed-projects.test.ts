import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getProject, projects } from "@/data/projects";

const removedSlugs = [
  "human-in-the-loop-proposal-swarm",
  "privacy-first-sql-mcp-analyst",
  "autonomous-cicd-code-reviewer",
  "hierarchical-support-swarm",
  "brand-governed-content-critic",
  "human-in-the-loop-proposal-agent",
  "local-mcp-bi-analyst",
  "autonomous-code-reviewer",
  "omni-channel-support-swarm",
];

describe("removed project routes", () => {
  it("are absent from the catalog", () => {
    for (const slug of removedSlugs) {
      expect(getProject(slug), slug).toBeUndefined();
      expect(projects.some((project) => project.slug === slug), slug).toBe(false);
    }
  });

  it("have permanent Vercel redirects to /projects", () => {
    const { redirects, rewrites } = JSON.parse(readFileSync("vercel.json", "utf8"));
    for (const slug of removedSlugs) {
      expect(redirects).toContainEqual({ source: `/projects/${slug}`, destination: "/projects", permanent: true });
    }
    expect(rewrites).toBeUndefined();
  });
});
