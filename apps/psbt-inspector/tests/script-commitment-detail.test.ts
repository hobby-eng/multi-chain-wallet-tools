// A passed script commitment check names only what it compared (AUD-037-FUN001).
import { describe, expect, it } from "vitest";
import { hash160, sha256 } from "@ckd/core/crypto.js";
import type { PsbtPair } from "../src/psbt-binary.js";
import { scriptCommitmentDetail, scriptCommitmentFailure } from "../src/psbt-utxo.js";
import type { SuppliedUtxo } from "../src/psbt-types.js";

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

function detail(map: readonly PsbtPair[], anchor: SuppliedUtxo): string {
  // Only an input whose metadata passed the check gets the detail.
  expect(scriptCommitmentFailure(map, anchor, "bitcoin")).toBeNull();
  return scriptCommitmentDetail(map, anchor, "bitcoin");
}

describe("scriptCommitmentDetail", () => {
  it("claims only the HASH160 for a legacy redeemScript", () => {
    const text = detail([pair(REDEEM, OP_TRUE)], utxo(p2sh(OP_TRUE)));
    expect(text).toContain("redeemScript's HASH160 matched");
    expect(text).toContain("legacy redeemScript");
    expect(text).not.toMatch(/SHA256|nested/u);
  });

  it("names a nested P2WPKH program, which no script commits further", () => {
    const program = Uint8Array.of(0x00, 0x14, ...new Uint8Array(20).fill(7));
    const text = detail([pair(REDEEM, program)], utxo(p2sh(program)));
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
});
