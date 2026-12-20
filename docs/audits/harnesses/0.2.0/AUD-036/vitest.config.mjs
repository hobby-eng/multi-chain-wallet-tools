import { defineConfig } from "vitest/config";
import base from "../../../../../vitest.config.ts";

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: ["docs/audits/harnesses/0.2.0/AUD-036/*.{test.mjs,test.ts}"],
    maxWorkers: 1,
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
