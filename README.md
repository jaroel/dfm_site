# Dinxper FM site

Solid 2 app in start mode (`@solidjs/vite-plugin`), streaming SSR, prerendered
home page, Nitro server on Bun.

Requires Bun 1.5+. Bun only. Do not use npm or pnpm. For the agent-facing map,
see `AGENTS.md`.

## Developing

```bash
bun install
bun run dev
```

## Layout

| Path | Purpose |
|---|---|
| `src/App.tsx` | Root layout, metadata, font preload, background and nav |
| `src/Document.tsx` | `<html>` document shell with the hydration script |
| `src/router.ts` | Router wired to the generated file routes |
| `src/routes/` | File-based pages and the audio-stream API |
| `src/components/` | Shared Player element and playback Controls |
| `src/ftp.ts` | Raw FTP listing and download (server-only) |
| `src/uzg.ts` | Server function: cached recording listing |
| `src/uzg_listing.ts` | FTP listing cache (shared server/SSR state), 550 tombstones |
| `src/recordings.ts` | Recording filename parsing, formatting, grouping (client-safe) |
| `src/groupby.ts` | `Map.groupBy` helper with a fallback for older browsers |
| `src/middleware.ts` | Wires the filesystem-routing API handler; async prerender mode |
| `src/assets/` | Images, sponsor logos, favicon |
| `vite.config.ts` | Vite + Solid + inline Nitro config (Bun preset, prerender `/`) |
| `oxlint.config.ts` | oxlint config: Solid v2 + Tailwind recommended rules |
| `server/plugins/site.ts` | Security headers, static `/` caching, Umami pageviews |
| `server/plugins/uzg_listing.ts` | Starts the FTP listing refresh task on startup |
| `server/tasks/uzg_listing.ts` | Nitro task refreshing the FTP listing hourly at `:02` |
| `server/smoke.ts` | Compiled-server smoke check (`bun run smoke`) |
| `src/umami.ts` | Client helper for direct `Player` / `download` Umami events |
| `src/umami_server.ts` | Server-side Umami pageviews |
| `Dockerfile` | Ships AOT-compiled executable; runtime needs no Bun or `node_modules` |
| `build.sh`, `push.sh`, `deploy.sh` | Build, load, and restart the container |

Tests live next to the code as `*.test.ts` / `*.test.tsx`.

| URL | File | Notes |
|---|---|---|
| `/` | `src/routes/(home).tsx` | Prerendered to static HTML |
| `/uzg/` | `src/routes/uzg/(uzg).tsx` | Recording listing, streamed SSR |
| `/uzg/:file_name` | `src/routes/uzg/[file_name].ts` | Audio stream, supports range requests |
| `/*404` | `src/routes/[...404].tsx` | Not found |

`file-routes.d.ts` is generated; do not edit it. Data flow, build/runtime
contract, image pipeline, testing, and gotchas are in `AGENTS.md`.

## Building

```bash
bun run build   # vite build -> .output/public + .output/server/index.mjs
bun run compile # trimmed single AOT executable -> .output/server/solid-site
bun run start   # ./.output/server/solid-site
bun run preview # vite preview through Nitro
```

`bun run build` prerenders `/` to `.output/public/index.html`. Nitro inlines
public assets into the server bundle, and sends prerendered/static requests
directly before the SSR handler. `bun run compile` uses `bun compile`
(experimental AOT) with `--trim` to compile everything into one executable;
run it after the build before `bun run start`. `--no-aot` falls back to the JIT
bundle and supports `--target=bun-linux-x64` cross-compilation. Docker builds
Vite natively on `$BUILDPLATFORM`, then AOT-compiles `.output/server/index.mjs`
in the default target-platform stage (emulated on arm64 Macs targeting amd64)
and runs the standalone binary directly in a distroless image.

## Formatting

```bash
bun run format       # bun fmt
bun run format:check # fail if files need formatting
```

Formatting reads `.oxfmtrc.json` (80 columns and Tailwind class sorting).

## Editor

`tsrs` is pinned because oxlint uses its `tsrs-lint` backend for the type-aware
and type-check rules in `oxlint.config.ts`. `bun check` remains the project
typecheck.

The VS Code TypeScript 7 extension can use the pinned language server. Add this
to user settings to use `tsrs` in every workspace that installs it:

```json
{
  "js/ts.experimental.useTsgo": true,
  "js/ts.tsdk.path": "./node_modules/tsrs/tsdk"
}
```

The relative path resolves per workspace. If `node_modules/tsrs/tsdk` is
missing, the extension falls back to its bundled `tsgo`. On Windows, point
`js/ts.tsdk.path` at `./node_modules/@tsrs/win32-x64` instead.

## Environment

FTP credentials are hardcoded in `src/ftp.ts` (the container gets no env).
Runtime environment:

| Variable | Purpose |
|---|---|
| `PORT` | HTTP port for Nitro (default 3000) |
| `UMAMI_URL` | Optional Umami event endpoint (default `http://umami:3000/api/send`) |

## Checks

```bash
bun run test
bun run lint
bun run typecheck
bun run smoke # build + compile + check AOT server (pages, streaming, server function, assets, 404)
```
