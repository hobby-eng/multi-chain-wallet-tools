import base from "../../../vitest.config.ts";
export default {
  ...base,
  test: {
    ...base.test,
    include: ["docs/audits/AUD-040-evidence/regressions.test.mjs"],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
