// Bun-native production server: static client assets first, then the
// adapter-agnostic web `Request -> Response` handler from the build.
// Nothing from node:* — `Bun.file`, `Bun.serve` and `import.meta.dir` are the
// whole platform.
import { handleRequest } from "./dist/server/server.js";

const port = Number(process.env.PORT) || 3000;
const clientRoot = `${import.meta.dir}/dist/client`;

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
};

const HTML_HEADERS = {
  ...SECURITY_HEADERS,
  // Prerendered HTML changes on every deploy.
  "cache-control": "no-cache",
  "content-type": "text/html;charset=utf-8",
};

// Body bytes are read once at startup. A `Bun.file` body re-opens the file on
// every request (measurably slower: ~52k vs ~137k req/s for the home page);
// a pre-encoded `Uint8Array` skips the per-request UTF-8 encode of a string.
async function prerenderedBody(name: string) {
  const file = Bun.file(`${clientRoot}/${name}`);
  return (await file.exists()) ? file.bytes() : undefined;
}

const prerendered: Record<string, () => Response> = {};
const indexBody = await prerenderedBody("index.html");
if (indexBody) {
  prerendered["/"] = () => new Response(indexBody, { headers: HTML_HEADERS });
}
const robotsBody = await prerenderedBody("robots.txt");
if (robotsBody) {
  prerendered["/robots.txt"] = () =>
    new Response(robotsBody, { headers: SECURITY_HEADERS });
}

function notFound() {
  return new Response("Not Found", {
    status: 404,
    headers: SECURITY_HEADERS,
  });
}

const ASSET_HEADERS = {
  ...SECURITY_HEADERS,
  "cache-control": "max-age=31536000, immutable",
};

// Hashed build assets never change under the same name, so the build's file
// list is frozen at startup. Serving only manifest entries means no path ever
// reaches the filesystem unless it names a file that existed at boot — no
// traversal or percent-encoding tricks can escape `dist/client/assets`.
const assetFiles = new Set<string>();
for await (const path of new Bun.Glob("assets/**").scan({
  cwd: clientRoot,
  onlyFiles: true,
})) {
  assetFiles.add(path);
}

function serveAsset(req: Request) {
  const { pathname } = new URL(req.url);
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return notFound();
  }
  const relative = decoded.startsWith("/") ? decoded.slice(1) : decoded;
  if (!assetFiles.has(relative)) return notFound();
  // `Bun.file` is a lazy, file-backed Response body; `.type` is inferred from
  // the extension.
  return new Response(Bun.file(`${clientRoot}/${relative}`), {
    headers: ASSET_HEADERS,
  });
}

Bun.serve({
  port,
  // Static surface answered without touching the SSR handler. `fetch` only
  // sees everything else.
  routes: {
    ...prerendered,
    "/assets/*": serveAsset,
  },
  async fetch(req) {
    try {
      const response = await handleRequest(req, {
        event: { nativeEvent: req },
      });
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
        response.headers.set(name, value);
      }
      return response;
    } catch (e) {
      // The detail goes to the server log; the client gets nothing usable.
      console.error(e);
      return new Response("Internal Server Error", {
        status: 500,
        headers: SECURITY_HEADERS,
      });
    }
  },
});

console.log(`Server running at http://localhost:${port}`);
