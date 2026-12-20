import base from "../../../vitest.config.ts";
export default {
  ...base,
  test: {
    ...base.test,
    include: ["docs/audits/AUD-039-evidence/*.test.mjs"],
    fileParallelism: false,
    maxWorkers: 1,
  },
};
