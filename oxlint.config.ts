import { defineConfig } from "oxlint";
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
    "solid/jsx-no-duplicate-props": "error",
    "solid/jsx-no-undef": "error",
    "solid/jsx-uses-vars": "error",
    "solid/no-unknown-namespaces": "error",
    "solid/no-innerhtml": "error",
    "solid/jsx-no-script-url": "error",
    "solid/components-return-once": "warn",
    "solid/no-destructure": "error",
    "solid/prefer-for": "error",
    "solid/reactivity": "warn",
    "solid/event-handlers": "error",
    "solid/imports": "warn",
    "solid/style-prop": "warn",
    "solid/no-react-specific-props": "error",
    "solid/self-closing-comp": "warn",
    "solid/removed-api": "error",
    "solid/no-single-arg-create-effect": "error",
    "solid/no-store-mutation-outside-setter": "error",
    "solid/no-write-in-pure-computation": "error",
    "solid/no-unused-signal": "warn",
    "solid/no-accessor-as-prop": "error",
    "solid/no-boolean-enumerated-attribute": "error",
    "solid/prefer-structured-class": "warn",
    "solid/valid-use-server": "error",
    "solid/require-async-server-function": "error",
    "solid/no-invalid-server-capture": "error",
    "solid/no-browser-globals-in-server-function": "error",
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
