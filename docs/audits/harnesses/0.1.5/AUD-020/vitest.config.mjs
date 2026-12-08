import repositoryConfig from "../../../../../vitest.config.ts";

export default {
  ...repositoryConfig,
  test: {
    ...repositoryConfig.test,
    include: ["docs/audits/harnesses/0.1.5/AUD-020/**/*.audit.test.ts"],
  },
};