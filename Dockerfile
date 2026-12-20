# Build on the native build platform ($BUILDPLATFORM), then AOT-compile the
# server for the target platform. Vite 8's import-analysis wasm needs WASM SIMD,
# which Bun's JSC runtime does not enable under emulated linux/amd64 (OrbStack
# "VirtualApple"), so `vite build` stays native. The build output (JS/CSS/HTML)
# is architecture independent. `bun compile` (AOT) can only build for the
# platform Bun runs on, so compile in the default target-platform stage; on an
# arm64 Mac that stage runs linux/amd64 under emulation.
FROM --platform=$BUILDPLATFORM oven/bun:1.5.0 AS builder
WORKDIR /app/
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . /app/
ENV NODE_ENV=production
RUN bun run build
RUN bun run lint
RUN bun run typecheck
RUN bun run test --run

FROM oven/bun:1.5.0 AS compiler
WORKDIR /app/
COPY --from=builder /app/.output/server ./.output/server
# No package.json here, so bun compile uses its built-in AOT compiler instead
# of the "compile" script. --no-compile-runtime would need Bun at runtime;
# distroless has none, so keep the embedded runtime.
RUN bun compile --no-script --trim --outfile .output/server/solid-site .output/server/index.mjs

FROM gcr.io/distroless/cc-debian13
WORKDIR /app/
COPY --from=compiler /app/.output/server/solid-site /app/server
ENV NODE_ENV=production
USER nonroot:nonroot
ENTRYPOINT ["/app/server"]
