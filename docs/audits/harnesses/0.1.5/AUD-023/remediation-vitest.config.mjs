// AUD-023 remediation reviewer: runs only this reviewer's audit tests, one file at a time, with the
// repository's own aliases and defines (multi-chain edition, as the repository's Vitest runs).
import repositoryConfig from "../../../../../vitest.config.ts";

export default {
  ...repositoryConfig,
  test: {
    ...repositoryConfig.test,
    include: ["docs/audits/harnesses/0.1.5/AUD-023/remediation-*.audit.test.ts"],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
