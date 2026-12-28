import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import tsconfig from "./tsconfig.json" with { type: "json" };

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  define: {
    __DASH_COMMUNITY__: "false",
  },
  resolve: {
    alias: [
      // This is an explicit test implementation, not a product path alias.
      { find: "btcutil-js-wasm", replacement: `${root}test/support/btcutil-wasm.ts` },
      // The bytes of MnemoCode's WebAssembly, which esbuild's binary loader gives the page.
      {
        find: "@ckd/mnemocode-wasm/mnemocode.wasm",
        replacement: `${root}test/support/mnemocode-wasm.ts`,
      },
      // The same for the Zcash Orchard WebAssembly, so that no test needs a mock of its bytes.
      {
        find: "@ckd/zcash-orchard-wasm/zcash_orchard_wasm_bg.wasm",
        replacement: `${root}test/support/zcash-orchard-wasm.ts`,
      },
      ...Object.entries(tsconfig.compilerOptions.paths).map(([name, targets]) => {
        const [target] = targets;
        if (target === undefined) throw new Error(`tsconfig path ${name} names no target.`);
        const wildcard = name.includes("*");
        if (!wildcard) return { find: name, replacement: `${root}${target.slice(2)}` };
        const source = /\/(?:src|support)\//u.test(target);
        const prefix = name.slice(0, -1).replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
        return {
          find: new RegExp(`^${prefix}(.+)${source ? "\\.js" : ""}$`, "u"),
          replacement: `${root}${target.slice(2).replace("*", source ? "$1.ts" : "$1")}`,
        };
      }),
    ],
  },
  test: {
    environment: "node",
    // Official-vector and large descriptor suites are CPU-heavy under full parallel CI.
    testTimeout: 20_000,
    include: ["apps/**/*.test.ts", "packages/**/*.test.ts", "tooling/**/*.test.mjs"],
    // pnpm test:coverage; docs/dev/COVERAGE.md records the results and what they leave out.
    coverage: {
      provider: "v8",
      include: ["apps/*/src/**/*.ts", "packages/*/src/**/*.ts", "tooling/**/*.mjs"],
      exclude: [
        "**/*.d.ts",
        "**/*.test.ts",
        "**/*.test.mjs",
        // The browser regression cases and the unit-test fixtures under tooling/fixtures are tests and
        // test inputs, not measured code.
        "tooling/browser-cases/**",
        "tooling/browser-regressions/**",
        "tooling/fixtures/**",
      ],
      reporter: ["text-summary", "json-summary"],
    },
  },
});
