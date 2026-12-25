import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Written by scripts/sw-build.mjs; the source is service-worker/sw.js.
    "public/sw.js",
    // Leftover output of a retired second e2e build; gitignored, not source.
    ".next-auth/**",
  ]),
]);

export default eslintConfig;
