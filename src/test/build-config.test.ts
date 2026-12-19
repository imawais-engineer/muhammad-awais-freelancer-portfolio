import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { routeMeta } from "@/data/routeMeta";

interface VercelRedirect {
  source: string;
  destination: string;
  permanent?: boolean;
  has?: Array<{ type: string; value: string }>;
}

interface VercelConfig {
  cleanUrls?: boolean;
  redirects?: VercelRedirect[];
  rewrites?: unknown[];
  routes?: unknown[];
  headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
}

const prerender = readFileSync("scripts/prerender-head.ts", "utf8");
const vercel = JSON.parse(readFileSync("vercel.json", "utf8")) as VercelConfig;
const packageJson = JSON.parse(readFileSync("package.json", "utf8"));
const globalHeaders = vercel.headers?.find(({ source }) => source === "/(.*)")?.headers ?? [];
const headerValue = (name: string) =>
  globalHeaders.find(({ key }) => key.toLowerCase() === name.toLowerCase())?.value;

const removedProjectPaths = [
  "/projects/human-in-the-loop-proposal-swarm",
  "/projects/privacy-first-sql-mcp-analyst",
  "/projects/autonomous-cicd-code-reviewer",
  "/projects/hierarchical-support-swarm",
  "/projects/brand-governed-content-critic",
  "/projects/human-in-the-loop-proposal-agent",
  "/projects/local-mcp-bi-analyst",
  "/projects/autonomous-code-reviewer",
  "/projects/omni-channel-support-swarm",
];

const generatedRouteFile = (path: string) =>
  path === "/" ? "dist/index.html" : `dist/${path.slice(1)}.html`;

describe("Vercel production configuration", () => {
  it("keeps clean URLs without a catch-all rewrite that masks 404s", () => {
    expect(vercel.cleanUrls).toBe(true);
    expect(vercel.rewrites ?? []).toEqual([]);
    expect(vercel.routes).toBeUndefined();
  });

  it("permanently redirects all nine removed project URLs to the project catalog", () => {
    const removedRedirects = (vercel.redirects ?? []).filter(({ destination }) => destination === "/projects");
    expect(removedRedirects).toHaveLength(removedProjectPaths.length);
    expect(removedRedirects.map(({ source }) => source).sort()).toEqual(removedProjectPaths.slice().sort());
    for (const redirect of removedRedirects) expect(redirect.permanent, redirect.source).toBe(true);
  });

  it("permanently redirects www to the apex while preserving the request path", () => {
    const redirect = (vercel.redirects ?? []).find(({ has }) =>
      has?.some(({ type, value }) => type === "host" && value === "www.imawais.engineer"),
    );
    expect(redirect).toEqual({
      source: "/(.*)",
      has: [{ type: "host", value: "www.imawais.engineer" }],
      destination: "https://imawais.engineer/$1",
      permanent: true,
    });
  });

  it("keeps executable scripts self-hosted without unsafe-inline", () => {
    const csp = headerValue("Content-Security-Policy");
    expect(csp).toBeDefined();
    const scriptDirective = csp?.split(";").map((directive) => directive.trim()).find((directive) => directive.startsWith("script-src"));
    expect(scriptDirective).toBe("script-src 'self'");
    expect(scriptDirective).not.toContain("unsafe-inline");
  });
});

describe("generated static deployment artifacts", () => {
  it("loads route-head.js externally on every known route without an inline route-head script", () => {
    expect(prerender).toContain('const routeHeadTags = `<script src="/route-head.js"></script>`');
    for (const path of Object.keys(routeMeta)) {
      const html = readFileSync(generatedRouteFile(path), "utf8");
      expect(html, path).toContain('<script src="/route-head.js"></script>');
      expect(html, path).not.toMatch(/<script[^>]+id=["']route-head["']/i);
    }
  });

  it("contains a generated noindex 404 page", () => {
    const html = readFileSync("dist/404.html", "utf8");
    expect(html).toContain("<h1>Not Found</h1>");
    expect(html).toContain('name="robots" content="noindex, follow"');
  });

  it("preserves the KPI publication date in article metadata and JSON-LD", () => {
    const html = readFileSync(
      "dist/projects/automated-business-kpi-analysis-growth-insights.html",
      "utf8",
    );
    expect(html).toContain('property="article:published_time" content="2026-10-13T00:00:00Z"');
    expect(html).toContain('property="article:modified_time" content="2026-12-19T00:00:00Z"');

    const jsonLdSource = html.match(/<script type="application\/ld\+json" id="page-json-ld">([\s\S]*?)<\/script>/)?.[1];
    expect(jsonLdSource).toBeDefined();
    const jsonLd = JSON.parse(jsonLdSource!);
    const article = jsonLd["@graph"].find((node: { "@type"?: string }) => node["@type"] === "BlogPosting");
    expect(article.datePublished).toBe("2026-10-13T00:00:00Z");
    expect(article.dateModified).toBe("2026-12-19T00:00:00Z");
  });
});

describe("build hooks", () => {
  it("generates deployment artifacts before unit tests and development builds", () => {
    expect(packageJson.scripts.pretest).toBe("npm run build");
    expect(packageJson.scripts["prebuild:dev"]).toContain("generate-sitemap.ts");
    expect(packageJson.scripts["postbuild:dev"]).toContain("prerender-head.ts");
  });

  it("lets crawlers read the noindex terms page", () => {
    const robots = readFileSync("public/robots.txt", "utf8");
    expect(robots).not.toContain("Disallow: /terms");
    expect(robots).toContain("Disallow: /404");
  });
});
