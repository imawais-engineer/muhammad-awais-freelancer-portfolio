import { chromium } from "@playwright/test";
import { mkdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { projectImages } from "../../src/data/projectImages";
import { projects } from "../../src/data/projects";

const root = resolve(import.meta.dirname, "../..");
const out = join(root, "public/og");
const width = 1200;
const height = 630;
const scale = 2;
const hardMaxBytes = 450_000;

const staticCards: Record<string, [string, string, string, boolean?]> = {
  home: ["AI Automation Engineer · n8n & Make", "Muhammad Awais", "Smart systems that automate work", true],
  projects: ["Portfolio", `${projects.length} n8n & AI Automation Case Studies`, "Client outcomes · tested portfolio builds"],
  services: ["Services", "AI Automation & Agentic Systems Services", "n8n · Make.com · AI agents · MCP"],
  "services-agentic": ["Service", "Agentic Systems & State Graph Architecture", "LangGraph · multi-agent orchestration"],
  "services-mcp": ["Service", "Model Context Protocol (MCP) Server Engineering", "Custom tools for AI agents"],
  "services-fullstack": ["Service", "Full-Stack AI Products & Internal Tools", "Next.js · FastAPI · Supabase"],
  "services-hybrid": ["Service", "Deterministic Automation & Hybrid Orchestration", "n8n + Python, built to be reliable"],
  "services-n8n": ["Service", "n8n Workflow Automation Engineer", "Workflows that run your operations"],
  "services-lead": ["Service", "AI Lead Qualification & CRM Automation", "Score, route and follow up automatically"],
  about: ["About", "Muhammad Awais — AI Automation Engineer", "Forward Deployed AI Engineer · Pakistan", true],
  contact: ["Contact", "Start an AI automation project", "Usually replies within 4 hours"],
  "media-kit": ["Media kit", "Muhammad Awais", "Press bio, photo and links", true],
  terms: ["Legal", "Terms of Service", "imawais.engineer"],
};

const esc = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const fileUrl = (path: string) => pathToFileURL(path).href;
const font = fileUrl(join(root, "public/fonts/geist-latin-wght-normal.woff2"));
const mono = fileUrl(join(root, "public/fonts/geist-mono-latin-wght-normal.woff2"));
const profile = fileUrl(join(root, "public/profile.webp"));

const cardHtml = (eyebrow: string, title: string, result: string, background?: string, showProfile = false) => {
  const size = title.length < 48 ? 64 : title.length < 70 ? 54 : 46;
  const backgroundCss = background
    ? `background:#0b1220 url('${background}') left top/cover no-repeat;`
    : "background:radial-gradient(circle at 80% 20%,#1e3a5f 0,#0b1220 55%),#0b1220;";
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:G;src:url('${font}')}@font-face{font-family:M;src:url('${mono}')}
*{margin:0;box-sizing:border-box}body{width:${width}px;height:${height}px;overflow:hidden;${backgroundCss}font-family:G;color:#f1f5f9;position:relative}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(148,163,184,.07) 1px,transparent 1px),linear-gradient(90deg,rgba(148,163,184,.07) 1px,transparent 1px);background-size:40px 40px}
.sh{position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,18,32,.15) 0%,rgba(11,18,32,.55) 40%,rgba(11,18,32,.97) 72%)}
.c{position:absolute;left:60px;right:60px;bottom:52px}.e{font-family:M;font-size:22px;letter-spacing:.18em;text-transform:uppercase;color:#38bdf8;margin-bottom:18px}
h1{font-weight:700;font-size:${size}px;line-height:1.08;letter-spacing:-.02em;max-width:1000px}.f{display:flex;justify-content:space-between;align-items:center;margin-top:26px;font-family:M;font-size:24px}
.r{color:#4ade80}.s{color:#cbd5e1;white-space:nowrap;margin-left:30px}.p{position:absolute;right:70px;top:60px;width:230px;height:230px;border-radius:50%;border:4px solid #38bdf8;object-fit:cover}
</style></head><body>${background ? "" : '<div class="grid"></div>'}<div class="sh"></div>${showProfile ? `<img class="p" src="${profile}">` : ""}<div class="c"><div class="e">${esc(eyebrow)}</div><h1>${esc(title)}</h1><div class="f"><span class="r">${esc(result)}</span><span class="s">Muhammad Awais · imawais.engineer</span></div></div></body></html>`;
};

const addComment = async (path: string, comment: string) => {
  const jpeg = await readFile(path);
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error(`${path} is not a JPEG`);
  const payload = Buffer.from(comment, "utf8");
  const segment = Buffer.alloc(payload.length + 4);
  segment[0] = 0xff;
  segment[1] = 0xfe;
  segment.writeUInt16BE(payload.length + 2, 2);
  payload.copy(segment, 4);
  await writeFile(path, Buffer.concat([jpeg.subarray(0, 2), segment, jpeg.subarray(2)]));
};

const jobs = [
  ...Object.entries(staticCards).map(([name, [eyebrow, title, result, showProfile]]) => ({
    path: join(out, `${name}.jpg`),
    html: cardHtml(eyebrow, title, result, undefined, showProfile),
    comment: name === "projects" ? `portfolio-og;projects=${projects.length};subtitle=Client outcomes · tested portfolio builds` : undefined,
  })),
  ...projects.map((project) => {
    const image = projectImages[project.slug];
    const background = image ? fileUrl(join(root, "public", image.replace(/^\//, ""))) : undefined;
    return {
      path: join(out, "projects", `${project.slug}.jpg`),
      html: cardHtml(
        `${project.domainCategory ?? project.category} · ${project.clientWork ? "Client project" : "Portfolio build"}`,
        project.name,
        project.headlineResult,
        background,
      ),
      comment: `project-og;slug=${project.slug};classification=${project.clientWork ? "Client project" : "Portfolio build"}`,
    };
  }),
];

await mkdir(join(out, "projects"), { recursive: true });
const temp = join(tmpdir(), `portfolio-og-${process.pid}.html`);
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
try {
  for (const job of jobs) {
    await writeFile(temp, job.html);
    await page.goto(fileUrl(temp));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(100);
    await mkdir(dirname(job.path), { recursive: true });
    let quality = 88;
    for (const candidate of [88, 84, 80, 76, 72, 68]) {
      quality = candidate;
      await page.screenshot({ path: job.path, type: "jpeg", quality });
      if ((await stat(job.path)).size <= hardMaxBytes) break;
    }
    if (job.comment) await addComment(job.path, job.comment);
    const bytes = (await stat(job.path)).size;
    if (bytes > hardMaxBytes) throw new Error(`${job.path} is ${bytes} bytes; max is ${hardMaxBytes}`);
    console.log(`${job.path.slice(root.length + 1)} ${width * scale}x${height * scale} ${Math.ceil(bytes / 1024)}KB q${quality}`);
  }
} finally {
  await browser.close();
  await unlink(temp).catch(() => undefined);
}
