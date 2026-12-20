// AUD-038 coordinator probe for reviewer candidate API002 (API/FUN, low): one hash written in two
// cases is one lookup and one row. Positive control: an exact repeat is one row.
import { describe, expect, it } from "/home/user/Documents/bip_tools/multi-chain-wallet-tools/node_modules/vitest/dist/index.js";
import { distinctViewerBatchInputs } from "../../../multi-chain-wallet-tools/apps/activity-viewer/src/batch.ts";

describe("API002: case variants of one hash are one batch row (API/FUN, low)", () => {
  it("positive control: an exact repeat is one row", () => {
    expect(distinctViewerBatchInputs("abcd\nabcd")).toHaveLength(1);
  });
  it("one txid written in lower and upper case is one row", () => {
    const hash = "ab".repeat(32);
    expect(distinctViewerBatchInputs(`${hash}\n${hash.toUpperCase()}`)).toHaveLength(1);
  });
});
