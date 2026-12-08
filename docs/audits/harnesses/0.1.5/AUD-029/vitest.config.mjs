import { defineConfig, mergeConfig } from "vitest/config";
import baseline from "../../../../../vitest.config.ts";

// Reuse the original recipient/quorum controls unchanged with production regressions.
export default mergeConfig(
  baseline,
  defineConfig({
    test: {
      include: [...baseline.test.include, "docs/audits/harnesses/0.1.5/AUD-028/envelope-probe.test.ts"],
      maxWorkers: 1,
    },
  }),
);
