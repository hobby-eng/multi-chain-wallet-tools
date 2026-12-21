// A passed script commitment check names only what it compared (AUD-037-FUN001), under the rules of
// the selected chain: a witness program only where the chain has SegWit (AUD-041-FUN002).
import { describe, expect, it } from "vitest";
import { hash160, sha256 } from "@ckd/core/crypto.js";
import type { PsbtPair } from "../src/psbt-binary.js";
import { parsePsbt, type ParsedPsbt, type PsbtChain } from "../src/psbt.js";
import { scriptCommitmentDetail, scriptCommitmentFailure } from "../src/psbt-utxo.js";
import type { SuppliedUtxo } from "../src/psbt-types.js";
import { readRpcPsbtCorpus } from "./rpc-psbt-corpus.js";

const p2sh = (script: Uint8Array) => Uint8Array.of(0xa9, 0x14, ...hash160(script), 0x87);
const p2wsh = (script: Uint8Array) => Uint8Array.of(0x00, 0x20, ...sha256(script));
const pair = (type: bigint, value: Uint8Array): PsbtPair => ({
  type,
  keyData: new Uint8Array(),
  value,
});
const utxo = (script: Uint8Array): SuppliedUtxo => ({
  value: 1000n,
  script,
  binding: "witness-only",
  previousTransaction: null,
});
const REDEEM = 0x04n;
const WITNESS = 0x05n;
const OP_TRUE = Uint8Array.of(0x51);
const P2WPKH_PROGRAM = Uint8Array.of(0x00, 0x14, ...new Uint8Array(20).fill(7));
const MATCHED_HASH160 = "The redeemScript's HASH160 matched the supplied UTXO.";

function detail(
  map: readonly PsbtPair[],
  anchor: SuppliedUtxo,
  chain: PsbtChain = "bitcoin",
): string {
  // Only an input whose metadata passed the check gets the detail.
  expect(scriptCommitmentFailure(map, anchor, chain)).toBeNull();
  return scriptCommitmentDetail(map, anchor, chain);
}

describe("scriptCommitmentDetail", () => {
  it("claims only the HASH160 for a legacy redeemScript", () => {
    const text = detail([pair(REDEEM, OP_TRUE)], utxo(p2sh(OP_TRUE)));
    expect(text).toContain("redeemScript's HASH160 matched");
    expect(text).toContain("legacy redeemScript");
    expect(text).not.toMatch(/SHA256|nested/u);
  });

  it("names a nested P2WPKH program, which no script commits further", () => {
    const text = detail([pair(REDEEM, P2WPKH_PROGRAM)], utxo(p2sh(P2WPKH_PROGRAM)));
    expect(text).toContain("nested P2WPKH");
    expect(text).not.toContain("SHA256");
  });

  it("claims the SHA256 of a nested or native P2WSH witnessScript only when it was given", () => {
    const program = p2wsh(OP_TRUE);
    const nested = detail([pair(REDEEM, program), pair(WITNESS, OP_TRUE)], utxo(p2sh(program)));
    expect(nested).toContain("HASH160 matched");
    expect(nested).toContain("witnessScript's SHA256 matched");
    expect(nested).toContain("nested P2WSH");
    const native = detail([pair(WITNESS, OP_TRUE)], utxo(program));
    expect(native).toContain("native P2WSH");
    expect(native).not.toContain("HASH160");
    // Without the witnessScript, its SHA256 is said not to be checked.
    const missing = detail([pair(REDEEM, program)], utxo(p2sh(program)));
    expect(missing).toContain("was not checked");
    expect(missing).not.toContain("SHA256 matched");
  });

  it("names a nested witness program of another version or length by what BIP141 makes of it", () => {
    // A version 1 program inside P2SH is no Taproot output: no signature hash is defined for it.
    const version1 = Uint8Array.of(0x51, 0x20, ...new Uint8Array(32).fill(9));
    expect(detail([pair(REDEEM, version1)], utxo(p2sh(version1)))).toBe(
      `${MATCHED_HASH160} The redeemScript is a version 1 witness program, for which no signature hash is defined; no script commits further.`,
    );
    const odd = Uint8Array.of(0x00, 0x10, ...new Uint8Array(16).fill(9));
    expect(detail([pair(REDEEM, odd)], utxo(p2sh(odd)))).toBe(
      `${MATCHED_HASH160} The redeemScript is a version 0 witness program of 16 bytes, which no spend can satisfy: BIP141 defines only 20- and 32-byte programs.`,
    );
  });
});

describe("the commitment detail follows the selected chain's rules (AUD-041-FUN002)", () => {
  const core = readRpcPsbtCorpus(
    new URL("./upstream/bitcoin-core-rpc-psbt.json", import.meta.url),
  ).fixture;
  const cashNode = readRpcPsbtCorpus(
    new URL("./upstream/bitcoin-cash-node-rpc-psbt.json", import.meta.url),
  ).fixture;

  /** Input `index`'s script commitment row, as the verification matrix shows it. */
  function commitmentRow(parsed: ParsedPsbt, index: number) {
    const row = parsed.inputVerification[index]?.find(({ relationship }) =>
      relationship.startsWith("Redeem"),
    );
    expect(row, `input ${index}`).toBeDefined();
    return row!;
  }

  it("reads Bitcoin Cash Node's valid[3] redeemScript as ordinary Script, not nested P2WPKH", () => {
    const parsed = parsePsbt(cashNode.valid[3]!, "bitcoin-cash");
    const row = commitmentRow(parsed, 1);
    expect(row.detail).toBe(
      `${MATCHED_HASH160} The redeemScript has the form of a version 0 witness program, but Bitcoin Cash has no SegWit: it runs as ordinary Script.`,
    );
    expect([row.relationship, row.status]).toEqual(["Redeem script commitment", "verified"]);
    // The amounts of the vector's two UTXO records (0x00), in sat.
    expect(parsed.inputValues).toEqual([200_000_000n, 100_000_000n]);
  });

  it("reads Bitcoin Cash Node's valid[4] redeemScript as ordinary Script, not a P2WSH program", () => {
    const parsed = parsePsbt(cashNode.valid[4]!, "bitcoin-cash");
    const row = commitmentRow(parsed, 0);
    // Its type 0x05 record is no witnessScript on Bitcoin Cash: the detail names none.
    expect(row.detail).toBe(
      `${MATCHED_HASH160} The redeemScript has the form of a version 0 witness program, but Bitcoin Cash has no SegWit: it runs as ordinary Script.`,
    );
    expect([row.relationship, row.status]).toEqual(["Redeem script commitment", "verified"]);
    expect(parsed.inputValues).toEqual([199_909_013n]);
  });

  it("keeps the nested P2WPKH reading of Bitcoin Core's valid[3] in Bitcoin mode", () => {
    const parsed = parsePsbt(core.valid[3]!, "bitcoin");
    const row = commitmentRow(parsed, 1);
    expect(row.detail).toBe(
      `${MATCHED_HASH160} The redeemScript is a P2WPKH witness program (nested P2WPKH); no script commits further.`,
    );
    expect([row.relationship, row.status]).toEqual([
      "Redeem/witness script commitments",
      "verified",
    ]);
    // Input 0 spends output 0 of its previous transaction; input 1 has a witness UTXO.
    expect(parsed.inputValues).toEqual([99_999_699n, 100_000_000n]);
  });

  it.each([
    ["dash", "Dash"],
    ["dogecoin", "Dogecoin"],
    ["bitcoin-cash", "Bitcoin Cash"],
  ] as const)("makes no witness claim on %s, which has no SegWit", (chain, name) => {
    expect(detail([pair(REDEEM, P2WPKH_PROGRAM)], utxo(p2sh(P2WPKH_PROGRAM)), chain)).toBe(
      `${MATCHED_HASH160} The redeemScript has the form of a version 0 witness program, but ${name} has no SegWit: it runs as ordinary Script.`,
    );
    expect(detail([pair(REDEEM, OP_TRUE)], utxo(p2sh(OP_TRUE)), chain)).toBe(
      `${MATCHED_HASH160} ${name} has no SegWit: the redeemScript runs as ordinary Script.`,
    );
  });

  it("keeps the witness readings on Litecoin, which has SegWit", () => {
    expect(detail([pair(REDEEM, P2WPKH_PROGRAM)], utxo(p2sh(P2WPKH_PROGRAM)), "litecoin")).toBe(
      `${MATCHED_HASH160} The redeemScript is a P2WPKH witness program (nested P2WPKH); no script commits further.`,
    );
  });
});
