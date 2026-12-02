import { fileURLToPath } from "node:url";
import { responsiveImage } from "@responsive-image/vite-plugin";
import solid from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { fileRoutes } from "filesystem-routing/vite";
import { defineConfig, type Plugin } from "vite";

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

export default defineConfig({
  plugins: [
    dropResponsiveImageCss(),
    solid({
      start: { middleware: "./src/middleware.ts" },
      ssr: true,
      serverFunctions: true,
      extensions: [".jsx", ".tsx"],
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
});
