import { describe, expect, it } from "vitest";
import { parsePsbt } from "../src/psbt.js";
import { pairName } from "../src/psbt-presentation.js";
import { bytesToHex } from "@ckd/core/crypto.js";
import { readRpcPsbtCorpus } from "./rpc-psbt-corpus.js";

const DASH_V0_UNKNOWN_KEY =
  "cHNidP8BAD8CAAAAAf//////////////////////////////////////////AAAAAAD/////AQAAAAAAAAAAA2oBAAAAAAAACg8BAgMEBQYHCAkPAQIDBAUGBwgJCgsMDQ4PAAA=";

// Exact upstream fixture of Dash Core v24.0.6:
// https://github.com/dashpay/dash/blob/9d6000ea41949e24b3b2808d0b1a784a0e6caf4f/test/functional/data/rpc_psbt.json
const FIXTURE_SHA256 = "a504553b20efbee0689ee70321747465056e0bfaabbe225687070919dcb0eaec";
const corpus = readRpcPsbtCorpus(new URL("./upstream/dash-core-rpc-psbt.json", import.meta.url));
const vectors = corpus.fixture;

describe("Dash Core rpc_psbt.json conformance", () => {
  it("reads the pinned fixture byte for byte", () => {
    expect(corpus.sha256).toBe(FIXTURE_SHA256);
    expect([corpus.accepted.length, corpus.refused.length]).toEqual([36, 29]);
  });

  it.each(corpus.accepted)("decodes official %s", (_label, value) => {
    expect(() => parsePsbt(value, "dash")).not.toThrow();
  });

  it.each(corpus.refused)("refuses official %s", (_label, value) => {
    expect(() => parsePsbt(value, "dash")).toThrow();
  });

  it("preserves registered singleton prefixes with extra key data as unknown records", () => {
    const witnessPrefix = parsePsbt(vectors.valid[2]!, "dash");
    expect(witnessPrefix.inputs[0]).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: 1n, keyData: Uint8Array.of(0) })]),
    );
    expect(witnessPrefix.inputUtxos[0]).toBeNull();

    const witnessScriptPrefix = parsePsbt(vectors.valid[3]!, "dash");
    expect(witnessScriptPrefix.inputs[0]).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: 5n, keyData: Uint8Array.of(0) })]),
    );

    const finalWitnessPrefix = parsePsbt(vectors.valid[4]!, "dash");
    expect(finalWitnessPrefix.inputs[1]).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: 8n, keyData: Uint8Array.of(0) })]),
    );
  });

  it("accepts and exposes Dash Core v0 unknown key type 0x0f without treating it as a BIP370 v2 field", () => {
    const parsed = parsePsbt(DASH_V0_UNKNOWN_KEY, "dash");
    expect(parsed.version).toBe(0);
    const unknown = parsed.inputs[0]?.find((item) => item.type === 0x0fn);
    expect(unknown).toBeDefined();
    expect(pairName("input", unknown!.type, "dash")).toBe(
      "Unknown / passthrough Dash field · type 0x0f",
    );
    expect(bytesToHex(unknown!.keyData)).toBe("010203040506070809");
    expect(bytesToHex(unknown!.value)).toBe("0102030405060708090a0b0c0d0e0f");
  });
});
