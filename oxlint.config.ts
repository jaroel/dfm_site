import { defineConfig } from "oxlint";
import solidV2 from "eslint-plugin-solid/configs/v2-strict";
import tailwindcss from "oxlint-tailwindcss/config";

export default defineConfig({
  plugins: ["typescript", "oxc"],
  options: {
    typeAware: true,
    typeCheck: true,
  },
  jsPlugins: [{ name: "solid", specifier: "eslint-plugin-solid" }],
  extends: [tailwindcss()],
  settings: {
    solid: {
      version: 2,
    },
    tailwindcss: {
      entryPoint: "src/app.css",
    },
  },
  categories: {
    correctness: "error",
    suspicious: "warn",
  },
  rules: {
    ...solidV2.rules,
    "tailwindcss/no-unknown-classes": [
      "error",
      { allowlist: ["bi"], ignorePrefixes: ["bi-"] },
    ],
  },
  overrides: [
    {
      files: ["src/App.tsx", "src/components/**", "src/routes/**/*.tsx"],
      rules: {
        "no-restricted-globals": [
          "error",
          {
            name: "Bun",
            message:
              "Bun is server-only; keep it in server.bun.ts or src/ftp.ts",
          },
          {
            name: "process",
            message: "process is server-only; keep it out of client components",
          },
        ],
      },
    },
    {
      files: ["**/*.test.{ts,tsx}"],
      rules: {
        "no-unused-expressions": "off",
        "typescript/unbound-method": "off",
      },
    },
  ],
});
