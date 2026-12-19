// Smoke test the built server: start it, then check the main pages respond and
// /uzg/ renders the task-warmed listing instead of the empty fallback.
import process from "node:process";

const port = process.env.SMOKE_PORT ?? "4173";
const base = `http://127.0.0.1:${port}`;

const server = Bun.spawn([process.execPath, ".output/server/index.mjs"], {
  env: { ...process.env, PORT: port },
  stdout: "ignore",
  stderr: "inherit",
});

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
  const body = await uzg.text();
  if (body.includes("Op dit moment zijn er geen uitzendingen beschikbaar.")) {
    throw new Error("/uzg/ rendered the empty fallback");
  }

  console.log("smoke test passed");
} finally {
  server.kill();
  await server.exited;
}
