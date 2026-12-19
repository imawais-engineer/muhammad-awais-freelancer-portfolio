import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const prerender = readFileSync("scripts/prerender-head.ts", "utf8");
const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));
const packageJson = JSON.parse(readFileSync("package.json", "utf8"));

describe("static production configuration", () => {
  it("loads route-head.js externally without weakening script CSP", () => {
    expect(prerender).toContain('const routeHeadTags = `<script src="/route-head.js"></script>`');
    expect(prerender).not.toContain('const routeHeadTags = `<script id="route-head">');
    const csp = vercel.headers[0].headers.find((header: { key: string }) => header.key === "Content-Security-Policy").value;
    const scriptDirective = csp.split(";").find((directive: string) => directive.trim().startsWith("script-src"));
    expect(scriptDirective).toBe(" script-src 'self'");
    expect(scriptDirective).not.toContain("unsafe-inline");
  });

  it("generates a branded noindex 404 and leaves unknown routes unre-written", () => {
    expect(prerender).toContain('writeFileSync(join(DIST, "404.html"), notFoundHtml)');
    expect(prerender).toContain('<h1>Not Found</h1>');
    expect(prerender).toContain('name="robots" content="noindex, follow"');
    expect(vercel.rewrites).toBeUndefined();
  });

  it("lets crawlers read the noindex terms page", () => {
    const robots = readFileSync("public/robots.txt", "utf8");
    expect(robots).not.toContain("Disallow: /terms");
    expect(robots).toContain("Disallow: /404");
  });

  it("runs sitemap and prerender hooks for development builds", () => {
    expect(packageJson.scripts["prebuild:dev"]).toContain("generate-sitemap.ts");
    expect(packageJson.scripts["postbuild:dev"]).toContain("prerender-head.ts");
  });
});
