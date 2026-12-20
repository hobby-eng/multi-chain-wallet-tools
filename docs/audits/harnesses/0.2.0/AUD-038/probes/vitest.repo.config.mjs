// Scratch config: runs the AUD-038 replays that must sit inside the repository tree (WebAssembly
// glue resolves from there). Files live in test-results/aud038-probes, an ignored output folder.
import base from "/home/user/Documents/bip_tools/multi-chain-wallet-tools/vitest.config.ts";

export default {
  ...base,
  root: "/home/user/Documents/bip_tools/multi-chain-wallet-tools",
  test: {
    ...base.test,
    include: ["test-results/aud038-probes/*.test.mjs"],
    maxWorkers: 1,
    fileParallelism: false,
    testTimeout: 60000,
  },
};
