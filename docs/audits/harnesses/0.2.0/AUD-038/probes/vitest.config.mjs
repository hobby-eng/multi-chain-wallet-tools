// Scratch config of the AUD-038 coordinator probes: reuses the repository's own vitest config and
// scans only this folder, so the probes live outside the committed harness folders.
import base from "/home/user/Documents/bip_tools/multi-chain-wallet-tools/vitest.config.ts";

export default {
  ...base,
  root: "/home/user/Documents/bip_tools/multi-chain-wallet-tools",
  test: {
    ...base.test,
    dir: "/home/user/Documents/bip_tools/tmp/aud038/probes",
    include: ["*.test.mjs"],
    maxWorkers: 1,
    fileParallelism: false,
    testTimeout: 60000,
  },
};
