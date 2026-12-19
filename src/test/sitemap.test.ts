import { projects } from "@/data/projects";
import { PROJECT_MODIFIED, projectPublished, routeMeta, routeModified } from "@/data/routeMeta";
import feed from "../../public/feed.xml?raw";
import xml from "../../public/sitemap.xml?raw";

const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);

describe("project publication metadata", () => {
  it("requires one explicit publication date for every project", () => {
    expect(Object.keys(projectPublished).sort()).toEqual(projects.map(({ slug }) => slug).sort());
    for (const project of projects) {
      const article = routeMeta[`/projects/${project.slug}`].article;
      expect(article?.publishedTime, project.slug).toBe(`${projectPublished[project.slug]}T00:00:00Z`);
      expect(article?.modifiedTime, project.slug).toBe(`${PROJECT_MODIFIED}T00:00:00Z`);
    }
  });

  it("keeps the KPI publication date separate from the global modification date", () => {
    const article = routeMeta["/projects/automated-business-kpi-analysis-growth-insights"].article;
    expect(article?.publishedTime).toBe("2026-10-13T00:00:00Z");
    expect(article?.modifiedTime).toBe("2026-12-19T00:00:00Z");
  });
});

describe("sitemap", () => {
  it("lists all 31 indexable routes on the apex, with no trailing slash", () => {
    const expected = Object.entries(routeMeta)
      .filter(([, meta]) => !meta.noindex)
      .map(([path]) => `https://imawais.engineer${path === "/" ? "/" : path}`);

    expect(locs).toHaveLength(31);
    expect(locs.slice().sort()).toEqual(expected.slice().sort());
    expect(xml).not.toContain("www.imawais.engineer");
    for (const loc of locs) {
      expect(loc.endsWith("/") && loc !== "https://imawais.engineer/").toBe(false);
    }
  });

  it("uses fixed audit dates for materially changed static and project routes", () => {
    for (const [path, modified] of Object.entries(routeModified)) {
      expect(xml).toContain(`<loc>https://imawais.engineer${path === "/" ? "/" : path}</loc>\n    <lastmod>${modified}</lastmod>`);
    }
    for (const project of projects) {
      expect(xml).toContain(`<loc>https://imawais.engineer/projects/${project.slug}</loc>\n    <lastmod>${PROJECT_MODIFIED}</lastmod>`);
    }
  });
});

describe("RSS feed", () => {
  it("contains all 19 projects and the newest fixed modified date", () => {
    expect(feed.match(/<item>/g)).toHaveLength(projects.length);
    expect(feed).toContain(`<lastBuildDate>${new Date(`${PROJECT_MODIFIED}T00:00:00Z`).toUTCString()}</lastBuildDate>`);
  });

  it("publishes the KPI project on its explicit historical date", () => {
    const kpiLink = "https://imawais.engineer/projects/automated-business-kpi-analysis-growth-insights";
    expect(feed).toContain(
      `<link>${kpiLink}</link>\n      <guid isPermaLink="true">${kpiLink}</guid>\n      <pubDate>${new Date("2026-10-13T00:00:00Z").toUTCString()}</pubDate>`,
    );
  });
});
