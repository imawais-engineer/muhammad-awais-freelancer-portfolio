import { readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { projectImages } from "@/data/projectImages";
import { projects } from "@/data/projects";
import { routeMeta } from "@/data/routeMeta";

const jpegSize = (buffer: Buffer) => {
  expect(buffer[0]).toBe(0xff);
  expect(buffer[1]).toBe(0xd8);
  let offset = 2;
  while (offset + 8 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    if (marker === 0xd8 || marker === 0xd9) {
      offset += 2;
      continue;
    }
    const length = buffer.readUInt16BE(offset + 2);
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
    }
    offset += length + 2;
  }
  throw new Error("JPEG has no supported start-of-frame marker");
};

describe("project image catalog", () => {
  it("has one workflow image mapping for every project and no orphans", () => {
    expect(Object.keys(projectImages).sort()).toEqual(projects.map((project) => project.slug).sort());
    for (const [slug, image] of Object.entries(projectImages)) {
      expect(image.startsWith("/__l5e/"), slug).toBe(true);
      expect(() => statSync(`public${image}`), `${slug}: ${image}`).not.toThrow();
    }
  });
});

describe("Open Graph images", () => {
  it("keeps project card files in exact parity with the 19-project catalog", () => {
    const files = readdirSync("public/og/projects").filter((file) => file.endsWith(".jpg")).sort();
    expect(files).toEqual(projects.map((project) => `${project.slug}.jpg`).sort());
  });

  it("provides a 2400x1260 JPEG under 450KB for every route", () => {
    for (const [path, meta] of Object.entries(routeMeta)) {
      const file = `public${meta.ogImage}`;
      const image = readFileSync(file);
      expect(jpegSize(image), `${path}: ${file}`).toEqual({ width: 2400, height: 1260 });
      expect(image.length, `${path}: ${file}`).toBeLessThanOrEqual(450_000);
    }
  });

  it("embeds the visible Projects card count and honest subtitle in the generated JPEG", () => {
    const image = readFileSync("public/og/projects.jpg").toString("utf8");
    expect(image).toContain(`portfolio-og;projects=${projects.length}`);
    expect(image).toContain("subtitle=Client outcomes · tested portfolio builds");
  });

  it("embeds each project card classification from the shared catalog", () => {
    for (const project of projects) {
      const image = readFileSync(`public/og/projects/${project.slug}.jpg`).toString("utf8");
      expect(image, project.slug).toContain(
        `classification=${project.clientWork ? "Client project" : "Portfolio build"}`,
      );
    }
  });
});
