/**
 * Post-build: writes one static HTML file per route into `dist/` with that
 * route's own <title>, description, canonical, Open Graph and Twitter tags.
 *
 * Social scrapers don't run JavaScript, so without this every shared link
 * would show the homepage preview.
 *
 * Production is Vercel with `cleanUrls: true` (vercel.json), which serves
 * `dist/<route>.html` at `/<route>` natively. `dist/_redirects` is only a
 * leftover for Cloudflare-style hosts and is ignored by Vercel; it is harmless.
 * The in-app <Seo> tags still cover crawlers that run JavaScript.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { OG_HEIGHT, OG_WIDTH, routeMeta } from "../src/data/routeMeta";
import { routeHeadJs } from "../src/lib/routeHead";
import { SITE_URL } from "../src/lib/seo";
import { getPageJsonLd } from "../src/data/structuredData";
import { fallbackHtml } from "./static-fallback";

/**
 * Head copy comes from routeMeta and structuredData. Body fallbacks come from
 * scripts/static-fallback.ts and use the same trusted project and service data
 * as the React pages.
 */

/** Workflow screenshot URL per project, read from the asset pointers imported by projectImages.ts. */
const projectImageUrl = (() => {
  const src = readFileSync(join(process.cwd(), "src/data/projectImages.ts"), "utf8");
  const files = Object.fromEntries(
    [...src.matchAll(/import (\w+) from "@\/(assets\/projects\/[^"]+)"/g)].map((m) => [m[1], m[2]]),
  );
  const out: Record<string, string> = {};
  for (const m of src.matchAll(/"([\w-]+)": (\w+)\.url/g)) {
    const file = files[m[2]];
    if (file) out[m[1]] = JSON.parse(readFileSync(join(process.cwd(), "src", file), "utf8")).url;
  }
  return out;
})();

const PROFILE_PRELOAD = /<link\s+rel="preload"\s+as="image"[\s\S]*?\/>\s*/i;

const DIST = join(process.cwd(), "dist");
const built = readFileSync(join(DIST, "index.html"), "utf8");

/**
 * Vercel serves `<route>.html` for `/<route>` (cleanUrls). Each route is also
 * written to `<route>/index.html` for hosts that use directory indexes. The
 * external head script normalizes known route variants and noindexes unknown
 * paths without requiring an inline script under the production CSP.
 */
const headRoutes = Object.fromEntries(
  Object.entries(routeMeta).map(([path, m]) => [
    path,
    {
      title: m.title,
      description: m.description,
      robots: m.noindex ? "noindex, follow" : "index, follow, max-image-preview:large",
    },
  ]),
);
const routeHeadSource = routeHeadJs(headRoutes, SITE_URL);
writeFileSync(join(DIST, "route-head.js"), routeHeadSource);
const routeHeadTags = `<script src="/route-head.js"></script>`;
const withRouteHead = (html: string) =>
  html
    .replace(/<script id="route-head">[\s\S]*?<\/script>\s*/gi, "")
    .replace(/<script src="\/route-head\.js"><\/script>\s*/gi, "")
    .replace(/<meta\s+charset[^>]*>/i, (tag) => `${tag}\n    ${routeHeadTags}`);
const template = built;

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Remove the sitewide tags we are about to replace. */
const strip = (html: string) =>
  html
    .replace(/<title>[\s\S]*?<\/title>\s*/i, "")
    .replace(/<meta\s+name="(description|robots)"[^>]*>\s*/gi, "")
    .replace(/<meta\s+(property|name)="(og:[^"]+|twitter:[^"]+|article:[^"]+)"[^>]*>\s*/gi, "")
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, "")
    .replace(/<script\s+type="application\/ld\+json"[\s\S]*?<\/script>\s*/gi, "");

let count = 0;
for (const [path, m] of Object.entries(routeMeta)) {
  const url = `${SITE_URL}${path === "/" ? "/" : path}`;
  const img = `${SITE_URL}${m.ogImage}`;
  const tags = [
    `<title>${esc(m.title)}</title>`,
    `<meta name="description" content="${esc(m.description)}">`,
    `<meta name="robots" content="${m.noindex ? "noindex, follow" : "index, follow, max-image-preview:large"}">`,
    `<link rel="canonical" href="${url}">`,
    `<meta property="og:type" content="${m.article ? "article" : "website"}">`,
    `<meta property="og:site_name" content="Muhammad Awais">`,
    `<meta property="og:locale" content="en_US">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:title" content="${esc(m.title)}">`,
    `<meta property="og:description" content="${esc(m.description)}">`,
    `<meta property="og:image" content="${img}">`,
    `<meta property="og:image:secure_url" content="${img}">`,
    `<meta property="og:image:type" content="image/jpeg">`,
    `<meta property="og:image:width" content="${OG_WIDTH}">`,
    `<meta property="og:image:height" content="${OG_HEIGHT}">`,
    `<meta property="og:image:alt" content="${esc(m.ogImageAlt)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(m.title)}">`,
    `<meta name="twitter:description" content="${esc(m.description)}">`,
    `<meta name="twitter:image" content="${img}">`,
    `<meta name="twitter:image:alt" content="${esc(m.ogImageAlt)}">`,
  ];
  if (m.article) {
    tags.push(
      `<meta property="article:published_time" content="${m.article.publishedTime}">`,
      `<meta property="article:modified_time" content="${m.article.modifiedTime}">`,
      `<meta property="article:author" content="Muhammad Awais">`,
      `<meta property="article:section" content="${esc(m.article.section)}">`,
      ...m.article.tags.map((t) => `<meta property="article:tag" content="${esc(t)}">`),
    );
  }
  const ld = getPageJsonLd(path);
  if (ld) tags.push(`<script type="application/ld+json" id="page-json-ld">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`);
  let html = strip(template).replace(/(<meta charset[^>]*>)/i, `$1\n    ${tags.join("\n    ")}`);

  // LCP preload: profile photo only where it is shown; the workflow canvas on case studies.
  const slug = path.startsWith("/projects/") ? path.slice("/projects/".length) : "";
  if (slug && projectImageUrl[slug]) {
    html = html.replace(
      PROFILE_PRELOAD,
      `<link rel="preload" as="image" type="image/webp" href="${projectImageUrl[slug]}" fetchpriority="high" />\n    `,
    );
  } else if (path !== "/" && path !== "/about") {
    html = html.replace(PROFILE_PRELOAD, "");
  }

  // Semantic route-specific fallback for non-JS crawlers. React createRoot
  // replaces this content normally when the application loads.
  html = html.replace(
    /<div id="root">[\s\S]*?<\/div>/,
    `<div id="root">${fallbackHtml(path)}</div>`,
  );
  html = withRouteHead(html);
  const file = path === "/" ? join(DIST, "index.html") : join(DIST, `${path.slice(1)}.html`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  if (path !== "/") {
    const directoryIndex = join(DIST, path.slice(1), "index.html");
    mkdirSync(dirname(directoryIndex), { recursive: true });
    writeFileSync(directoryIndex, html);
  }
  count++;
}


const notFoundHtml = `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Page not found | Muhammad Awais</title><meta name="robots" content="noindex, follow">
<meta name="description" content="This page does not exist. Browse AI automation projects, services, or contact Muhammad Awais.">
<style>body{margin:0;background:#0b1220;color:#f1f5f9;font-family:system-ui,sans-serif}main{max-width:760px;margin:0 auto;padding:12vh 24px}p{color:#cbd5e1;line-height:1.7}a{color:#38bdf8;margin-right:18px}code{color:#4ade80}</style></head>
<body><main><p><code>404</code></p><h1>Not Found</h1><p>The page you requested does not exist. Continue with a documented automation project, review available services, or start a conversation.</p><nav aria-label="Recovery links"><a href="/projects">Projects</a><a href="/services">Services</a><a href="/contact">Contact</a></nav></main></body></html>`;
writeFileSync(join(DIST, "404.html"), notFoundHtml);

// Exact clean URL → that route's HTML, and a slash URL → the sitemap URL.
// 200 keeps the browser URL. No catch-all is emitted, so unknown paths remain 404s.
const redirectLines = Object.keys(routeMeta)
  .filter((path) => path !== "/")
  .flatMap((path) => [`${path}/ ${path} 301`, `${path} ${path}.html 200`]);
writeFileSync(join(DIST, "_redirects"), `${redirectLines.join("\n")}\n`);
console.log(
  `prerender-head: wrote ${count} route files, ${count - 1} directory indexes and ${redirectLines.length} redirect rules`,
);
