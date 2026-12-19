import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";

const dist = resolve(process.cwd(), "dist");
const port = Number(process.env.PORT ?? 4173);
const mime: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
};

const safeFile = (pathname: string) => {
  const clean = normalize(decodeURIComponent(pathname)).replace(/^(\.\.(\/|\\|$))+/, "");
  const relative = clean.replace(/^\/+/, "");
  const candidates = pathname === "/"
    ? [join(dist, "index.html")]
    : extname(relative)
      ? [join(dist, relative)]
      : [join(dist, `${relative}.html`), join(dist, relative, "index.html")];
  return candidates.find((candidate) => candidate.startsWith(dist) && existsSync(candidate) && statSync(candidate).isFile());
};

const server = createServer((request, response) => {
  const pathname = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`).pathname;
  const file = safeFile(pathname);
  const status = file ? 200 : 404;
  const target = file ?? join(dist, "404.html");
  response.writeHead(status, { "Content-Type": mime[extname(target)] ?? "application/octet-stream" });
  if (request.method === "HEAD") response.end();
  else createReadStream(target).pipe(response);
});

server.listen(port, "127.0.0.1", () => console.log(`Serving dist at http://127.0.0.1:${port}`));
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => server.close(() => process.exit(0)));
