import { describe, expect, it } from "vitest";
import { clientProjects, demoProjects, projects } from "@/data/projects";
import { proofStats } from "@/data/site";

const directClientSlugs = [
  "ai-lead-qualification-real-estate",
  "real-estate-lead-generation-browseract-make",
  "ai-email-labeling-agent-gmail",
  "whatsapp-ai-assistant-google-docs",
  "ai-review-management-system",
  "client-intake-onboarding-automation",
  "youtube-publishing-automation",
  "lead-reply-sync-gohighlevel-clickup",
  "multi-query-rag-supabase-openai",
];

describe("portfolio project catalog", () => {
  it("keeps the verified 12 client and 7 portfolio partition", () => {
    expect(projects).toHaveLength(19);
    expect(clientProjects).toHaveLength(12);
    expect(demoProjects).toHaveLength(7);
    expect(clientProjects.length + demoProjects.length).toBe(projects.length);
    expect(projects.every((project) => typeof project.clientWork === "boolean")).toBe(true);
  });

  it("classifies every documented direct-client record as client work", () => {
    for (const slug of directClientSlugs) {
      expect(clientProjects.some((project) => project.slug === slug), slug).toBe(true);
    }
  });

  it("derives the public catalog total from the project records", () => {
    expect(proofStats.find((stat) => stat.label === "Portfolio projects documented")?.value).toBe(String(projects.length));
  });
});
