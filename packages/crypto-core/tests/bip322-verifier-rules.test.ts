import { describe, expect, it } from "vitest";
import { bech32 } from "@scure/base";
import {
  p2tr,
  p2wsh,
  Script,
  SigHash,
  TaprootControlBlock,
  Transaction,
  utils,
} from "@scure/btc-signer";
import { schnorr } from "@noble/curves/secp256k1.js";
import { BIP322_REFUSALS } from "../src/bip322-refusals.js";
import { bip322Library, verifyBip322Message } from "../src/bip322-verifier.js";
import { concatBytes, hash160, numberTo32Bytes, bytesToNumber, secp256k1 } from "../src/crypto.js";

// BIP-322's own rule set, as the real btcutil-js backend (the test WASM alias) applies it since
// 0.5.0: consensus rules with the rules BIP-322 requires and its upgradeable rules, not relay
// policy. Every proof below is built here from the private key 1, a public synthetic value.
const MESSAGE = "offline message fixture";
const KEY = numberTo32Bytes(1n);
const PACKET_OPTIONS = { allowUnknownInputs: true, allowUnknownOutputs: true } as const;
const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** A BIP-322 simple signature: the witness stack of the to_sign input, prefixed "smp". */
async function simpleSignature(witness: Uint8Array[]): Promise<string> {
  const api = await bip322Library();
  return `smp${base64(api.bip322.serializeTxWitness(witness))}`;
}

/** The to_sign transaction that BIP-322 builds for MESSAGE and the address of `script`. */
async function toSign(script: Uint8Array): Promise<Transaction> {
  const api = await bip322Library();
  const packet = api.bip322.buildToSignPacketSimple(MESSAGE, script);
  return Transaction.fromPSBT(fromBase64(packet), PACKET_OPTIONS);
}

/** A P2TR output whose only leaf is `leaf`, and the script-path witness that reveals it. */
function tapscriptProof(leaf: { script: Uint8Array; leafVersion?: number }) {
  const internal = secp256k1.getPublicKey(KEY, true).slice(1);
  const output = p2tr(internal, leaf, undefined, true);
  const [control, scriptWithVersion] = output.tapLeafScript![0]!;
  const witness = [scriptWithVersion.slice(0, -1), TaprootControlBlock.encode(control)];
  return { address: output.address!, witness };
}

/** A key-path P2TR proof of KEY, signed over the BIP-341 message that commits to `annex`. */
async function keyPathProofWithAnnex(annex: Uint8Array) {
  const internal = secp256k1.getPublicKey(KEY, true).slice(1);
  const [tweaked] = utils.taprootTweakPubkey(internal, new Uint8Array());
  const tweak = bytesToNumber(schnorr.utils.taggedHash("TapTweak", internal));
  // KEY's point has an even y, so BIP-341 tweaks the key itself.
  const tweakedKey = numberTo32Bytes((1n + tweak) % secp256k1.Point.Fn.ORDER);
  const script = concatBytes(Uint8Array.of(0x51, 0x20), tweaked);
  const message = (await toSign(script)).preimageWitnessV1(
    0,
    [script],
    SigHash.DEFAULT,
    [0n],
    -1,
    undefined,
    0xc0,
    annex,
  );
  return { address: p2tr(internal).address!, witness: [schnorr.sign(message, tweakedKey), annex] };
}

describe("BIP-322 verification applies BIP-322's rule set, not relay policy", () => {
  it("decides a P2WPKH proof by an uncompressed key: valid", async () => {
    // Relay policy refuses uncompressed keys in SegWit v0; consensus and BIP-322 do not.
    const publicKey = secp256k1.getPublicKey(KEY, false);
    const program = hash160(publicKey);
    const address = bech32.encode("bc", [0, ...bech32.toWords(program)]);
    const scriptCode = Script.encode(["DUP", "HASH160", program, "EQUALVERIFY", "CHECKSIG"]);
    const transaction = await toSign(concatBytes(Uint8Array.of(0x00, 0x14), program));
    const digest = transaction.preimageWitnessV0(0, scriptCode, SigHash.ALL, 0n);
    const signature = secp256k1.sign(digest, KEY, { prehash: false, format: "der" });
    const proof = await simpleSignature([
      concatBytes(signature, Uint8Array.of(SigHash.ALL)),
      publicKey,
    ]);
    expect(await verifyBip322Message(MESSAGE, address, proof, "mainnet")).toMatchObject({
      valid: true,
    });
  });

  it("answers false when a failed CHECKSIG's signature is not empty (NULLFAIL)", async () => {
    // `<key> CHECKSIG NOT` with a signature that is strict DER but no signature (r = 0): without
    // NULLFAIL the failed check pushes false and NOT makes the script succeed.
    const witnessScript = Script.encode([secp256k1.getPublicKey(KEY, true), "CHECKSIG", "NOT"]);
    const { address } = p2wsh({ type: "unknown", script: witnessScript });
    const zeroR = Uint8Array.of(0x30, 0x06, 0x02, 0x01, 0x00, 0x02, 0x01, 0x01, SigHash.ALL);
    const proof = await simpleSignature([zeroR, witnessScript]);
    expect(await verifyBip322Message(MESSAGE, address!, proof, "mainnet")).toEqual({
      valid: false,
    });
  });

  it("refuses a proof over the consensus signature-operation cost, never as valid", async () => {
    // A P2WSH script of 4,001 CHECKMULTISIG counts 80,020 sigops, over the 80,000 of a block: the
    // backend refuses the to_sign in plain text before running it, which no pattern reads as an
    // outcome, so it stays the generic refusal.
    const witnessScript = new Uint8Array(4001).fill(0xae);
    const { address } = p2wsh({ type: "unknown", script: witnessScript });
    const proof = await simpleSignature([witnessScript]);
    await expect(verifyBip322Message(MESSAGE, address!, proof, "mainnet")).rejects.toMatchObject({
      code: "VERIFICATION_UNAVAILABLE",
      message: BIP322_REFUSALS.VERIFICATION_UNAVAILABLE,
    });
  });

  it.each([
    ["an OP_SUCCESS tapscript", () => tapscriptProof({ script: Uint8Array.of(0x50) })],
    [
      "an unknown tapscript leaf version",
      () => tapscriptProof({ script: Uint8Array.of(0x51), leafVersion: 0xc2 }),
    ],
    [
      "a correctly signed key path with an annex",
      () => keyPathProofWithAnnex(Uint8Array.of(0x50, 1)),
    ],
  ])("refuses %s as INCONCLUSIVE, never as valid", async (_name, build) => {
    const { address, witness } = await build();
    const proof = await simpleSignature(witness);
    await expect(verifyBip322Message(MESSAGE, address, proof, "mainnet")).rejects.toMatchObject({
      code: "INCONCLUSIVE",
      message: BIP322_REFUSALS.INCONCLUSIVE,
    });
  });
});
