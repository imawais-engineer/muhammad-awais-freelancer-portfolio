import { describe, expect, it } from "vitest";

import { projects } from "@/data/projects";
import { servicePages } from "@/data/seoPages";
import { countWords, fallbackHtml } from "../../scripts/static-fallback";

const staticRoutes = ["/", "/projects", "/services", "/about", "/contact", "/media-kit", "/terms"];

describe("non-JavaScript route fallbacks", () => {
  it("renders detailed, truth-labelled content for every project", () => {
    for (const project of projects) {
      const html = fallbackHtml(`/projects/${project.slug}`);
      expect(countWords(html), project.slug).toBeGreaterThanOrEqual(180);
      expect(html, project.slug).toContain(project.clientWork ? "Delivered client build" : "Portfolio build");
      expect(html, project.slug).toContain("Solution architecture");
      expect(html, project.slug).toContain(project.architecture.replace(/&/g, "&amp;"));
      expect(html, project.slug).toContain('href="/projects"');
      expect(html, project.slug).toContain('href="/contact"');
    }
  });

  it("renders at least 180 useful words and valid case-study links for every service route", () => {
    for (const service of servicePages) {
      const html = fallbackHtml(service.path);
      expect(countWords(html), service.path).toBeGreaterThanOrEqual(180);
      expect(html.replace(/&amp;/g, "&"), service.path).toContain(service.h1);
      for (const slug of service.caseStudies.slice(0, 4)) {
        expect(html, `${service.path} -> ${slug}`).toContain(`href="/projects/${slug}"`);
      }
    }
  });

  it("lists all projects with client or portfolio labels on the catalog route", () => {
    const html = fallbackHtml("/projects");
    for (const project of projects) {
      expect(html).toContain(`href="/projects/${project.slug}"`);
      expect(html).toContain(project.clientWork ? "Client engagement" : "Portfolio build");
    }
  });

  it("gives core static routes a semantic h1 and internal navigation", () => {
    for (const path of staticRoutes) {
      const html = fallbackHtml(path);
      expect(html, path).toMatch(/<h1>.+<\/h1>/);
      expect(html, path).toContain('href="/projects"');
      expect(html, path).toContain('href="/services"');
      expect(html, path).toContain('href="/contact"');
      expect(html, path).not.toContain("Production Agentic Spec");
    }
  });
});
