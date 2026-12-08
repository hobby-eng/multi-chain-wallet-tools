import repositoryConfig from "../../../../../vitest.config.ts";

export default {
  ...repositoryConfig,
  test: {
    ...repositoryConfig.test,
    include: ["docs/audits/harnesses/0.1.5/AUD-022/crypto-protocols.audit.test.ts"],
    maxWorkers: 1,
    fileParallelism: false,
    testTimeout: 5_000,
  },
};
