# Build on the native build platform ($BUILDPLATFORM), ship for the target
# platform ($TARGETPLATFORM). Vite 8's import-analysis wasm needs WASM SIMD,
# which Bun's JSC runtime does not enable under emulated linux/amd64 (OrbStack
# "VirtualApple"), so `vite build` fails there. The build output (JS/CSS/HTML)
# is architecture independent, so only the compiled Bun executable has to match
# the target.
FROM --platform=$BUILDPLATFORM oven/bun:1.5.0 AS builder
ARG TARGETARCH
WORKDIR /app/
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . /app/
ENV NODE_ENV=production
RUN bun run build
RUN case "$TARGETARCH" in \
      amd64) target=bun-linux-x64 ;; \
      arm64) target=bun-linux-arm64 ;; \
      *) echo "unsupported TARGETARCH: $TARGETARCH" >&2; exit 1 ;; \
    esac \
 && bun run compile --target="$target"
RUN bun run lint
RUN bun run typecheck
RUN bun run test --run

FROM gcr.io/distroless/cc-debian13
WORKDIR /app/
COPY --from=builder /app/.output/server/solid-site /app/server
ENV NODE_ENV=production
USER nonroot:nonroot
ENTRYPOINT ["/app/server"]
