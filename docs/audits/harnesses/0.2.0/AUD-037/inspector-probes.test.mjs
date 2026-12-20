import { describe, expect, it } from "vitest";
import { hash160 } from "../../../../../packages/crypto-core/src/crypto.ts";
import { parsePsbt } from "../../../../../apps/psbt-inspector/src/psbt.ts";
import { decodeScript } from "../../../../../apps/psbt-inspector/src/script.ts";
import { buildPolicy } from "../../../../../apps/psbt-inspector/src/policy.ts";
import { buildConcreteMultisigWallet } from "../../../../../apps/psbt-inspector/src/multisig-wallet.ts";

const G = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
const G2 = "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5";
const OP_TRUE = Buffer.from([0x51]);
const u32 = (value) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
};
const u64 = (value) => {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64LE(value);
  return bytes;
};
const compact = (value) => Buffer.from([value]);
const field = (type, value) =>
  Buffer.concat([compact(1), Buffer.from([type]), compact(value.length), value]);
const map = (fields) => Buffer.concat([...fields, Buffer.from([0])]);
const txOut = (value, script) => Buffer.concat([u64(value), compact(script.length), script]);
const p2sh = (script) =>
  Buffer.concat([Buffer.from([0xa9, 0x14]), hash160(script), Buffer.from([0x87])]);
function legacyP2shPsbt() {
  return parsePsbt(
    Buffer.concat([
      Buffer.from("70736274ff", "hex"),
      map([
        field(0xfb, u32(2)),
        field(0x02, u32(2)),
        field(0x04, Buffer.from([1])),
        field(0x05, Buffer.from([1])),
      ]),
      map([
        field(0x0e, Buffer.alloc(32)),
        field(0x0f, u32(0)),
        field(0x01, txOut(1000n, p2sh(OP_TRUE))),
        field(0x04, OP_TRUE),
        field(0x03, u32(1)),
      ]),
      map([field(0x03, u64(0n)), field(0x04, OP_TRUE)]),
    ]).toString("base64"),
    "bitcoin",
  );
}
const policy = (overrides) => ({
  chain: "bitcoin",
  network: "mainnet",
  required: 1,
  publicKeys: [G],
  keyOrder: "supplied",
  lockKind: "none",
  lockValue: 0,
  bitcoinWrapper: "p2wsh",
  ...overrides,
});

describe("AUD-037 Inspector production probes", () => {
  it("describes only the HASH160 check for legacy P2SH without a nested witness", () => {
    const check = legacyP2shPsbt().inputVerification[0].find(
      ({ relationship }) => relationship === "Redeem/witness script commitments",
    );
    expect(check.status).toBe("verified");
    expect(check.detail).not.toMatch(/SHA256|nested witness/u);
  });

  it("rejects Dash regtest in the script decoder", () => {
    expect(() => decodeScript("51", "dash", "regtest", "script-pubkey")).toThrow(
      /INVALID_NETWORK|network/iu,
    );
  });

  it("rejects Dash regtest in the policy builder", () => {
    expect(() =>
      buildPolicy(
        policy({ chain: "dash", network: "regtest", bitcoinWrapper: "p2sh" }),
      ),
    ).toThrow(/INVALID_NETWORK|network/iu);
  });

  it("rejects Dash regtest in the concrete multisig builder", () => {
    expect(() =>
      buildConcreteMultisigWallet({
        chain: "dash",
        network: "regtest",
        required: 1,
        keyOrder: "supplied",
        wrapper: "p2sh",
        publicKeys: [G],
      }),
    ).toThrow(/INVALID_NETWORK|network/iu);
  });

  it("rejects a P2WSH wrapper selection beside a Tapscript custom context", () => {
    expect(() =>
      buildPolicy(
        policy({
          mode: "custom-miniscript",
          customMiniscript: "older(1)",
          customContext: "tapscript",
          bitcoinWrapper: "p2wsh",
        }),
      ),
    ).toThrow(/wrapper|context|combination/iu);
  });

  it("rejects a P2SH wrapper selection beside a P2WSH custom context", () => {
    expect(() =>
      buildPolicy(
        policy({
          mode: "custom-miniscript",
          customMiniscript: "older(1)",
          customContext: "p2wsh",
          bitcoinWrapper: "p2sh",
        }),
      ),
    ).toThrow(/wrapper|context|combination/iu);
  });

  it("rejects supplied ordering for BIP327 MuSig output", () => {
    expect(() =>
      buildPolicy(
        policy({
          required: 2,
          publicKeys: [G, G2],
          keyOrder: "supplied",
          bitcoinWrapper: "p2tr-musig2",
        }),
      ),
    ).toThrow(/order|BIP327|BIP67/iu);
  });
});
