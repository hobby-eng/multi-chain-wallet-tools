import { describe, expect, it } from "vitest";
import { bytesToHex } from "@ckd/core/crypto.js";
import { parsePsbt } from "../src/psbt.js";
import { pairName } from "../src/psbt-presentation.js";
import { analyzeInputSigning } from "../src/signing-commitments.js";
import { readRpcPsbtCorpus } from "./rpc-psbt-corpus.js";

// Exact upstream fixtures:
// https://github.com/litecoin-project/litecoin/blob/ec1b6489a900d09cf5991e220dce089c77a232a2/test/functional/data/rpc_psbt.json
// (Litecoin Core v0.21.5.8) and
// https://gitlab.com/bitcoin-cash-node/bitcoin-cash-node/-/blob/07576013c91ff4a3a74acd85f189c69121cdad1b/test/functional/data/rpc_psbt.json
// (Bitcoin Cash Node v29.2.0).
const FIXTURES = [
  {
    chain: "litecoin",
    file: "litecoin-core-rpc-psbt.json",
    sha256: "30a98434024db0427eada085185c8b44d8402208c368a370a0e8b7a5fb0ba8e7",
    counts: [28, 27],
  },
  {
    chain: "bitcoin-cash",
    file: "bitcoin-cash-node-rpc-psbt.json",
    sha256: "3ce10f4630208b1e9f5d83a5817d1a903159336b97f8eaac867f1b8c037e4395",
    counts: [29, 14],
  },
] as const;

describe.each(FIXTURES)("$file conformance", ({ chain, file, sha256, counts }) => {
  const corpus = readRpcPsbtCorpus(new URL(`./upstream/${file}`, import.meta.url));

  it("reads the pinned fixture byte for byte", () => {
    expect(corpus.sha256).toBe(sha256);
    expect([corpus.accepted.length, corpus.refused.length]).toEqual(counts);
  });

  it.each(corpus.accepted)("decodes official %s", (_label, value) => {
    expect(() => parsePsbt(value, chain)).not.toThrow();
  });

  it.each(corpus.refused)("refuses official %s", (_label, value) => {
    expect(() => parsePsbt(value, chain)).toThrow();
  });
});

describe("Litecoin Core's PSBT fields", () => {
  const corpus = readRpcPsbtCorpus(
    new URL("./upstream/litecoin-core-rpc-psbt.json", import.meta.url),
  );

  it("reads a witness UTXO and names a global xpub, which Litecoin Core leaves unknown", () => {
    const parsed = parsePsbt(corpus.fixture.valid[4]!, "litecoin");
    expect(parsed.inputUtxos[0]?.binding).toBe("witness-only");
    expect(pairName("global", 0x01n, "litecoin")).toBe(
      "Unknown / passthrough Litecoin field · type 0x01",
    );
    expect(pairName("input", 0x13n, "litecoin")).toBe(
      "Unknown / passthrough Litecoin field · type 0x13",
    );
  });
});

describe("Bitcoin Cash Node's PSBT fields", () => {
  const corpus = readRpcPsbtCorpus(
    new URL("./upstream/bitcoin-cash-node-rpc-psbt.json", import.meta.url),
  );

  it("reads the input UTXO record as one output that cannot be bound to the prevout", () => {
    const parsed = parsePsbt(corpus.fixture.valid[0]!, "bitcoin-cash");
    expect(parsed.inputUtxos[0]).toMatchObject({ value: 200_000_000n, binding: "output-only" });
    expect(parsed.inputUtxos[0]?.previousTransaction).toBeNull();
    expect(parsed.fee).toBe(301n);
    expect(parsed.inputVerification[0]?.find((row) => row.relationship === "UTXO binding")).toEqual(
      {
        relationship: "UTXO binding",
        status: "not-verified",
        detail:
          "A UTXO amount and script were supplied, but this offline file cannot prove they match the referenced blockchain output.",
      },
    );
    expect(pairName("input", 0n, "bitcoin-cash")).toBe("UTXO (amount and script)");
  });

  it("keeps the witness types of Bitcoin's format as unknown records", () => {
    // valid[4] carries a witness script under 0x05, which Bitcoin Cash Node does not define.
    const parsed = parsePsbt(corpus.fixture.valid[4]!, "bitcoin-cash");
    const witnessScript = parsed.inputs[0]?.find(({ type }) => type === 0x05n);
    expect(witnessScript).toBeDefined();
    expect(pairName("input", 0x05n, "bitcoin-cash")).toBe(
      "Unknown / passthrough Bitcoin Cash field · type 0x05",
    );
    expect(bytesToHex(witnessScript!.value).startsWith("5221")).toBe(true);
  });

  it("names SIGHASH_FORKID and the Bitcoin Cash replacement rule in the signing analysis", () => {
    const analysis = analyzeInputSigning(parsePsbt(corpus.fixture.valid[2]!, "bitcoin-cash"), 0);
    expect(analysis.protocol).toBe("Bitcoin Cash · SIGHASH_FORKID / BIP143 digest");
    expect(analysis.sighash).toMatchObject({
      label: "SIGHASH_ALL | FORKID",
      known: true,
      currentInputAmount: "Committed",
    });
    // Its sequence 0xfffffffe enables the lock time without signalling replacement.
    expect(analysis.rbf).toBe("Not supported by Bitcoin Cash Node");
  });
});
