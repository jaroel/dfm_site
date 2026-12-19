import { fileURLToPath } from "node:url";
import { responsiveImage } from "@responsive-image/vite-plugin";
import solid from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { fileRoutes } from "filesystem-routing/vite";
import { nitro } from "nitro/vite";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

// `@responsive-image/solid` imports its 3-rule stylesheet from the module, which
// Vite emits as a separate CSS asset and `<link>`. The rules are copied to
// src/responsive-image.css and inlined through `<Style key="responsive-image">`
// in App.tsx, so resolve the package import to an empty module instead.
const EMPTY_CSS_ID = "\0responsive-image-css";

function dropResponsiveImageCss(): Plugin {
  return {
    name: "drop-responsive-image-css",
    enforce: "pre",
    resolveId(source, importer) {
      if (
        source === "./responsive-image.css" &&
        importer?.includes("@responsive-image/solid/")
      ) {
        return EMPTY_CSS_ID;
      }
      return null;
    },
    load(id) {
      return id === EMPTY_CSS_ID ? "" : null;
    },
  };
}

export default defineConfig(({ mode }) => ({
  optimizeDeps: {
    // Avoid a second first-start optimization pass: responsive-image virtual
    // modules import this after Vite's initial scan.
    include: ["@responsive-image/core"],
  },
  plugins: [
    dropResponsiveImageCss(),
    solid({
      start: { middleware: "./src/middleware.ts" },
      ssr: true,
      // Tests call server-only modules directly, not through /_server.
      serverFunctions: mode !== "test",
      extensions: [".jsx", ".tsx"],
    }),
    nitro({
      serverEntry: false,
      preset: "bun",
      serverDir: "./server",
      experimental: { tasks: true },
      // :02 gives the previous hour time to finish uploading before refresh.
      scheduledTasks: {
        "2 * * * *": ["uzg_listing"],
      },
      serveStatic: "inline",
      prerender: {
        routes: ["/"],
        failOnError: true,
      },
      routeRules: {
        "/index.html": { redirect: { to: "/", status: 308 } },
        "/uzg": { redirect: { to: "/uzg/", status: 308 } },
      },
      compressPublicAssets: { gzip: true, brotli: true },
    }),
    tailwindcss(),
    fileRoutes({ httpMethods: true, types: true }),
    responsiveImage(),
  ],
  resolve: {
    alias: {
      "~": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    reportCompressedSize: false,
    target: "esnext",
  },
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: {
              groups: [
                {
                  // Merge the shared client runtime into one cached chunk.
                  // List packages explicitly so lazy decoders stay separate.
                  name: "web",
                  test(id) {
                    return (
                      id.includes("/node_modules/solid-js/") ||
                      id.includes("/node_modules/@solidjs/signals/") ||
                      id.includes("/node_modules/@solidjs/web/dist/") ||
                      id.includes(
                        "/node_modules/@solidjs/web/server-functions/",
                      ) ||
                      id.includes("/node_modules/@solidjs/router/") ||
                      id.includes("/node_modules/@solidjs/meta/") ||
                      id.includes("/node_modules/@responsive-image/") ||
                      id.includes("/src/components/Player.tsx") ||
                      id.includes("/src/components/Controls.tsx") ||
                      id.includes("/src/umami.ts") ||
                      id.includes("/src/uzg.ts")
                    );
                  },
                },
              ],
            },
          },
        },
      },
    },
  },
  test: {
    environment: "happy-dom",
    setupFiles: ["./vitest-setup.ts"],
  },
}));
