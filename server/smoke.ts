// Smoke test the built server: start the compiled AOT binary by default (pass
// --source to spawn .output/server/index.mjs with Bun), then check pages,
// streaming SSR, server-function RPC, static assets, and 404 handling.
import { readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import process from "node:process";

const port = process.env.SMOKE_PORT ?? "4173";
const base = `http://127.0.0.1:${port}`;
const useSource = process.argv.includes("--source");

const server = Bun.spawn(
  useSource
    ? [process.execPath, resolve(".output/server/index.mjs")]
    : [resolve(".output/server/solid-site")],
  {
    env: { ...process.env, PORT: port },
    stdout: "ignore",
    stderr: "inherit",
  },
);

async function findServerFunctionId(): Promise<string> {
  for await (const file of new Bun.Glob("**/*.mjs").scan(".output/server")) {
    const text = await Bun.file(join(".output/server", file)).text();
    const match = text.match(
      /registerServerReference\("(fetchUzgListing-[^"]+)"/,
    );
    if (match) return match[1];
  }
  throw new Error("fetchUzgListing server function not found in build output");
}

try {
  let ready = false;
  for (const deadline = Date.now() + 10_000; Date.now() < deadline;) {
    try {
      const res = await fetch(`${base}/`, { signal: AbortSignal.timeout(500) });
      if (res.ok) {
        ready = true;
        break;
      }
    } catch {
      // Server not accepting connections yet.
    }
    await Bun.sleep(100);
  }
  if (!ready) throw new Error("server did not start");

  const home = await fetch(`${base}/`);
  if (home.status !== 200) throw new Error(`home returned ${home.status}`);

  const uzg = await fetch(`${base}/uzg/`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (uzg.status !== 200) throw new Error(`/uzg/ returned ${uzg.status}`);
  const transferEncoding = uzg.headers.get("transfer-encoding") ?? "";
  if (!transferEncoding.toLowerCase().includes("chunked")) {
    throw new Error(
      `/uzg/ is not streaming (transfer-encoding: ${transferEncoding || "none"})`,
    );
  }
  const body = await uzg.text();
  if (body.includes("Op dit moment zijn er geen uitzendingen beschikbaar.")) {
    throw new Error("/uzg/ rendered the empty fallback");
  }

  const serverFunctionId = await findServerFunctionId();
  const listing = await fetch(`${base}/_server/${serverFunctionId}`, {
    method: "POST",
    headers: {
      Origin: base,
      "Content-Type": "application/json",
      "X-Server-Function-Format": "8",
    },
    body: "[]",
    signal: AbortSignal.timeout(15_000),
  });
  if (listing.status !== 200) {
    throw new Error(`server function returned ${listing.status}`);
  }
  const keys: unknown = await listing.json();
  if (!Array.isArray(keys) || keys.length === 0) {
    throw new Error("server function returned no recording keys");
  }

  const assets = (await readdir(".output/public/assets"))
    .filter((name) => name.endsWith(".js"))
    .toSorted();
  if (assets.length === 0) throw new Error("no built JS asset found");
  const assetPath =
    assets.find((name) => name.startsWith("(home)-")) ?? assets[0];
  const asset = await fetch(`${base}/assets/${assetPath}`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (asset.status !== 200) throw new Error(`asset returned ${asset.status}`);
  if ((await asset.arrayBuffer()).byteLength === 0) {
    throw new Error("asset response was empty");
  }

  const missing = await fetch(`${base}/nope`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (missing.status !== 404)
    throw new Error(`/nope returned ${missing.status}`);

  console.log("smoke test passed");
} finally {
  server.kill();
  await server.exited;
}
