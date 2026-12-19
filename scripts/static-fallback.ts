import { contactFaqs } from "../src/data/contactContent";
import { identity } from "../src/data/identity";
import { projects } from "../src/data/projects";
import { projectSeo } from "../src/data/projectSeo";
import { routeMeta } from "../src/data/routeMeta";
import { servicePages, staticPageSeo } from "../src/data/seoPages";
import { modernServices } from "../src/data/serviceContent";

const esc = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const list = (items: string[]) => `<ul>${items.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>`;
const links = `<nav aria-label="Primary"><a href="/">Home</a> · <a href="/projects">Projects</a> · <a href="/services">Services</a> · <a href="/about">About</a> · <a href="/contact">Contact</a></nav>`;

const projectFallback = (path: string) => {
  const slug = path.slice("/projects/".length);
  const project = projects.find((item) => item.slug === slug);
  if (!project) return undefined;
  const heading = projectSeo[slug]?.h1 ?? project.name;
  const classification = project.clientWork ? "Delivered client build" : "Portfolio build";
  const outcomeHeading = project.clientWork ? "Documented client outcomes" : "Designed outcomes and workflow capabilities";
  return `<main id="static-fallback"><article>
<p>${classification} · ${esc(project.category)}</p><h1>${esc(heading)}</h1><p>${esc(project.summary)}</p>
<section><h2>Tools and integrations</h2>${list(project.tools)}</section>
<section><h2>Business problem</h2>${list(project.problem)}</section>
<section><h2>Requirements</h2>${list(project.requirements)}</section>
<section><h2>Solution architecture</h2><p>${esc(project.architecture)}</p></section>
<section><h2>How the workflow runs</h2><ol>${project.workflow.map((step) => `<li>${esc(step)}</li>`).join("")}</ol></section>
<section><h2>${outcomeHeading}</h2><p><strong>${esc(project.headlineResult)}</strong></p>${list(project.results)}</section>
<p><a href="/projects">View all ${projects.length} documented systems</a> · <a href="/contact">Discuss a similar workflow</a></p>
</article>${links}</main>`;
};

const projectsFallback = () => `<main id="static-fallback"><h1>${esc(staticPageSeo["/projects"].h1)}</h1>
<p>${esc(routeMeta["/projects"].description)} The catalog separates ${projects.filter((p) => p.clientWork).length} delivered client engagements from ${projects.filter((p) => !p.clientWork).length} portfolio builds. Client pages present documented outcomes; portfolio pages label targets, intended benefits, and workflow capabilities rather than presenting them as measured client results.</p>
<ul>${projects.map((project) => `<li><a href="/projects/${esc(project.slug)}">${esc(project.name)}</a> — ${project.clientWork ? "Client engagement" : "Portfolio build"}; ${esc(project.headlineResult)}</li>`).join("")}</ul>${links}</main>`;

const serviceFallback = (path: string) => {
  const service = servicePages.find((item) => item.path === path);
  if (!service) return undefined;
  const content = modernServices.find((item) => item.href === path);
  const caseStudies = service.caseStudies
    .map((slug) => projects.find((project) => project.slug === slug))
    .filter((project): project is (typeof projects)[number] => Boolean(project))
    .slice(0, 4);
  return `<main id="static-fallback"><article><h1>${esc(service.h1)}</h1><p>${esc(service.schema.description)}</p>
${content ? `<section><h2>Who this service is for</h2><p>${esc(content.idealFor)}</p><h2>Core deliverables</h2>${list(content.deliverables)}<h2>Technology</h2><p>${esc(content.techStack.join(", "))}</p></section>` : ""}
<section><h2>Relevant case studies</h2>${caseStudies.map((project) => `<article><h3><a href="/projects/${esc(project.slug)}">${esc(project.name)}</a></h3><p>${project.clientWork ? "Client engagement" : "Portfolio build"}. ${esc(project.summary)} Architecture: ${esc(project.architecture)} Outcome: ${esc(project.headlineResult)}</p></article>`).join("")}</section>
<p>Each engagement starts with the current process, required integrations, decision rules, failure handling, and a clear handover plan. <a href="/contact">Discuss this service</a> or <a href="/projects">review all case studies</a>.</p></article>${links}</main>`;
};

const servicesFallback = () => `<main id="static-fallback"><h1>${esc(staticPageSeo["/services"].h1)}</h1><p>${esc(routeMeta["/services"].description)}</p>
${modernServices.map((service) => `<article><h2><a href="${esc(service.href)}">${esc(service.title)}</a></h2><p>${esc(service.tagline)} ${esc(service.idealFor)}</p><p>Deliverables include ${esc(service.deliverables.join("; "))}.</p></article>`).join("")}
<p><a href="/projects">Review documented systems</a> or <a href="/contact">describe the process you want to automate</a>.</p>${links}</main>`;

const staticFallback = (path: string) => {
  const h1 = staticPageSeo[path]?.h1 ?? routeMeta[path]?.title ?? identity.name;
  if (path === "/") return `<main id="static-fallback"><h1>${esc(h1)}</h1><p>${esc(routeMeta[path].description)} This site documents ${projects.length} systems: ${projects.filter((p) => p.clientWork).length} client engagements and ${projects.filter((p) => !p.clientWork).length} portfolio builds. The case studies cover n8n workflow automation, AI integrations, lead and CRM automation, support, reporting, scraping, and content workflows.</p><p>Browse <a href="/projects">AI automation case studies</a>, compare <a href="/services">automation services</a>, learn <a href="/about">how Muhammad Awais works</a>, or <a href="/contact">start a project conversation</a>.</p>${links}</main>`;
  if (path === "/about") return `<main id="static-fallback"><h1>${esc(h1)}</h1><p>${esc(identity.description)} Muhammad Awais is based in ${esc(identity.country.name)} and works remotely with clients worldwide. The documented work spans n8n, Make.com, AI agents, CRM automation, RAG, APIs, Python, TypeScript, and React.</p><p>The working approach is to understand the current process, identify where automation adds practical value, map the architecture, test failure paths, document the system, and provide a handover. <a href="/projects">Review the project catalog</a> or <a href="/contact">discuss a workflow</a>.</p>${links}</main>`;
  if (path === "/contact") return `<main id="static-fallback"><h1>${esc(h1)}</h1><p>${esc(routeMeta[path].description)} Muhammad Awais is based in Pakistan and works remotely with clients worldwide. Send the process, current tools, approximate volume, and desired output for a useful first review.</p><h2>Before you get in touch</h2>${contactFaqs.slice(0, 4).map((faq) => `<section><h3>${esc(faq.q)}</h3><p>${esc(faq.a)}</p></section>`).join("")}<p>Email <a href="mailto:${esc(identity.email)}">${esc(identity.email)}</a> or review <a href="/services">available services</a> and <a href="/projects">documented systems</a>.</p>${links}</main>`;
  if (path === "/media-kit") return `<main id="static-fallback"><h1>Muhammad Awais Media Kit</h1><p>${esc(identity.description)} This media kit provides the official professional profile, collaboration focus, selected work, and canonical public links for press, partners, and technology collaborations.</p><h2>Official profiles</h2><ul><li><a href="${esc(identity.links.linkedin)}">LinkedIn</a></li><li><a href="${esc(identity.links.github)}">GitHub</a></li><li><a href="${esc(identity.links.contra)}">Contra</a></li></ul><p><a href="/projects">View selected automation work</a> or <a href="/contact">discuss a collaboration</a>.</p>${links}</main>`;
  if (path === "/terms") return `<main id="static-fallback"><h1>Terms of Service</h1><p>${esc(routeMeta[path].description)} Project scope, deliverables, timelines, fees, access, intellectual property, confidentiality, third-party services, and support are defined in the applicable written agreement. AI outputs may require human review, and third-party APIs or platforms can change independently.</p><p><a href="/contact">Discuss a project</a> or return to <a href="/">the homepage</a>.</p>${links}</main>`;
  return `<main id="static-fallback"><h1>${esc(h1)}</h1><p>${esc(routeMeta[path]?.description ?? "Muhammad Awais builds AI automation and n8n workflow systems.")}</p>${links}</main>`;
};

export const fallbackHtml = (path: string) =>
  projectFallback(path) ?? (path === "/projects" ? projectsFallback() : undefined) ?? serviceFallback(path) ??
  (path === "/services" ? servicesFallback() : staticFallback(path));

export const countWords = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/gi, " ").trim().split(/\s+/).filter(Boolean).length;
