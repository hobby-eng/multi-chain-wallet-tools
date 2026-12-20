import { expect, it } from "vitest";
import { HDKey } from "@scure/bip32";
import { runDrawJob } from "../../../apps/key-derivation/src/workers/wallet-check-draw-job.ts";
import { WatchOnlyFixtures as fixtures } from "../../../apps/discovery-scanner/tests/watch-only-fixtures.ts";
import { ETHEREUM_RECOVERY_ADAPTER } from "../../../apps/discovery-scanner/src/coins/ethereum/index.ts";
import { createRecoveryExport } from "../../../apps/discovery-scanner/src/export.ts";
import { createRecoverySeedInputs } from "../../../apps/discovery-scanner/src/seed-scan-input.ts";
import { typedCandidates } from "../../../apps/discovery-scanner/src/typed-candidates.ts";
import { completenessText } from "../../../apps/activity-viewer/src/external-result-summary.ts";
it("a scheduler pause across warmup and sample does not discard all measured work", async () => {
  let tick = 0;
  const { measured } = await runDrawJob(
    {
      wishes: { wordCount: 24, chosen: [], neverUse: [] },
      passphrase: "public measurement",
      ton: false,
      engine: "javascript",
      measureMilliseconds: 100,
    },
    () => {},
    { now: () => tick++ * 450 },
  );
  console.log("clock sample", measured);
  expect(measured.draws).toBeGreaterThan(0);
});
it("both single entry paths agree for the public 12-word BIP39 example", () => {
  const raw = {
    singleMnemonic: "\n" + "abandon ".repeat(11) + "about",
    singlePassphrase: "TREZOR",
  };
  const one = createRecoverySeedInputs(raw, "single", (s) => s.trim());
  const many = typedCandidates(raw, "single");
  expect(one.length).toBe(1);
  expect(many.length).toBe(1);
  expect(many[0].passphrase === one[0].passphrase).toBe(true);
});
it("EVM watch-only exports identify the range of provider blocks", async () => {
  const extended = HDKey.fromMasterSeed(new Uint8Array(32).fill(7)).derive(
    "m/44'/60'/0'/0",
  ).publicExtendedKey;
  const heights = [];
  const ctx = fixtures.context({
    evmAccounts: async (_coin, _network, addresses) => {
      const blockNumber = String(71000 + heights.length);
      heights.push(blockNumber);
      return {
        chainId: "1",
        blockNumber,
        entries: addresses.map((address) => ({ address, balance: "0", nonce: "0" })),
      };
    },
  });
  const r = await fixtures.scan(ETHEREUM_RECOVERY_ADAPTER, extended, ctx, {
    ...fixtures.config,
    minimumCount: 101,
  });
  const proof = r.sections[0].proof;
  console.log("EVM", heights, proof);
  expect(heights.length).toBeGreaterThan(1);
  for (const text of [
    proof,
    createRecoveryExport([r], "json").text,
    createRecoveryExport([r], "csv").text,
  ]) {
    expect.soft(text.includes(heights[0])).toBe(true);
    expect.soft(text.includes(heights.at(-1))).toBe(true);
  }
});
it("Bitcoin history with complete amounts and partial dates explains both", () => {
  const history = {
    status: "partial",
    transactionCount: 999,
    totalReceivedAtomic: "999",
    totalSentAtomic: "0",
    firstSeen: null,
    lastSpent: null,
  };
  const result = completenessText({}, [{ value: "synthetic", address: "synthetic", history }]);
  console.log("BTC", result);
  expect(result).not.toContain("Lifetime totals and dates are unknown");
});
