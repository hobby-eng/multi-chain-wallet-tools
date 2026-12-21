// The policy builder's locks and recovery presets, over P2WSH, Taproot and MuSig2.
import { describe, expect, it } from "vitest";
import { bytesToHex, secp256k1 } from "@ckd/core/crypto.js";
import { descriptorChecksum } from "../src/descriptor.js";
import { buildPolicy, policyHex } from "../src/policy.js";
import { decodeScript } from "../src/script.js";
describe("policy locks and recovery presets", () => {
  it("places an absolute block lock before the multisig condition", () => {
    const policy = buildPolicy({
      chain: "bitcoin",
      network: "testnet",
      required: 1,
      publicKeys: ["0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"],
      lockKind: "height",
      lockValue: 840_000,
      bitcoinWrapper: "p2wsh",
    });
    expect(policyHex(policy).redeemScript).toMatch(/^0340d10cb16951/u);
    expect(policy.address).toMatch(/^tb1q/u);
  });

  it("uses minimal script-number opcodes for small timelocks", () => {
    const policy = buildPolicy({
      chain: "bitcoin",
      network: "testnet",
      required: 1,
      publicKeys: ["0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"],
      lockKind: "relative-blocks",
      lockValue: 1,
      bitcoinWrapper: "p2wsh",
    });
    expect(policyHex(policy).redeemScript).toMatch(/^51b269/u);
    expect(
      decodeScript(policyHex(policy).redeemScript, "bitcoin", "testnet", "spending").inferredPolicy,
    ).toContain("after relative delay 1 block");
  });

  it("builds and decodes a 4-of-5 or delayed recovery policy", () => {
    const keys = Array.from({ length: 6 }, (_, index) => {
      const secret = new Uint8Array(32);
      secret[31] = index + 1;
      return bytesToHex(secp256k1.getPublicKey(secret, true));
    });
    const policy = buildPolicy({
      chain: "bitcoin",
      network: "testnet",
      required: 4,
      publicKeys: keys.slice(0, 5),
      lockKind: "relative-time",
      lockValue: 30 * 24 * 60 * 60,
      bitcoinWrapper: "p2wsh",
      mode: "delayed-recovery",
      recoveryPublicKey: keys[5]!,
    });
    const decoded = decodeScript(policyHex(policy).redeemScript, "bitcoin", "testnet", "spending");
    expect(decoded.inferredPolicy).toContain("4-of-5 multisig immediately OR one recovery key");
    expect(decoded.inferredPolicy).toContain("relative delay 2592256 seconds");
    expect(decoded.wrappers.some((wrapper) => wrapper.address === policy.address)).toBe(true);
    expect(policy.descriptor).toBe(
      `wsh(${policy.miniscript})#${descriptorChecksum(`wsh(${policy.miniscript})`)}`,
    );
    expect(policy.miniscript).toContain("or_i(multi(4,");
    expect(policy.miniscript).toContain("and_v(v:older(4199367),pk(");
    expect(policy.miniscriptAnalysis).toContain("sane");
    expect(policy.miniscriptAnalysis).not.toContain("duplicate keys detected");
    expect(() =>
      buildPolicy({
        chain: "bitcoin",
        network: "testnet",
        required: 4,
        publicKeys: keys,
        lockKind: "relative-time",
        lockValue: 30 * 24 * 60 * 60,
        bitcoinWrapper: "p2wsh",
        mode: "delayed-recovery",
        recoveryPublicKey: keys[0]!,
        recoveryPublicKeys: [keys[0]!, keys[1]!],
      }),
    ).toThrow(/exactly one recovery key/u);
  });

  it("builds and decodes a delayed R-of-K recovery multisig policy", () => {
    const keys = Array.from({ length: 6 }, (_, index) => {
      const secret = new Uint8Array(32);
      secret[31] = index + 11;
      return bytesToHex(secp256k1.getPublicKey(secret, true));
    });
    const policy = buildPolicy({
      chain: "bitcoin",
      network: "testnet",
      required: 2,
      publicKeys: keys.slice(0, 3),
      keyOrder: "bip67",
      lockKind: "relative-blocks",
      lockValue: 144,
      bitcoinWrapper: "p2wsh",
      mode: "delayed-recovery-multisig",
      recoveryPublicKeys: keys.slice(3),
      recoveryRequired: 2,
    });
    expect(policy.spendingRequirement).toContain("2-of-3 recovery keys");
    expect(policy.policyExpression).toContain("recovery:2-of-3");
    expect(
      decodeScript(policyHex(policy).redeemScript, "bitcoin", "testnet", "spending").inferredPolicy,
    ).toContain("2-of-3 multisig after relative delay 144 blocks");
  });

  it("builds and decodes a backup committee policy", () => {
    const keys = Array.from({ length: 5 }, (_, index) => {
      const secret = new Uint8Array(32);
      secret[31] = index + 21;
      return bytesToHex(secp256k1.getPublicKey(secret, true));
    });
    const policy = buildPolicy({
      chain: "dash",
      network: "testnet",
      required: 2,
      publicKeys: keys.slice(0, 3),
      keyOrder: "bip67",
      lockKind: "height",
      lockValue: 2_000_000,
      bitcoinWrapper: "p2sh",
      mode: "backup-committee",
      recoveryPublicKeys: keys.slice(3),
      recoveryRequired: 1,
    });
    expect(policy.spendingRequirement).toContain("backup committee");
    expect(policy.compatibility).toContain("ADVANCED CUSTOM DASH P2SH");
    expect(
      decodeScript(policyHex(policy).redeemScript, "dash", "testnet", "spending").inferredPolicy,
    ).toContain("1-of-2 multisig after absolute lock 2000000");
  });

  it("builds and decodes escalating timelocked recovery", () => {
    const keys = Array.from({ length: 5 }, (_, index) => {
      const secret = new Uint8Array(32);
      secret[31] = index + 31;
      return bytesToHex(secp256k1.getPublicKey(secret, true));
    });
    const policy = buildPolicy({
      chain: "bitcoin",
      network: "testnet",
      required: 2,
      publicKeys: keys.slice(0, 2),
      keyOrder: "bip67",
      lockKind: "relative-blocks",
      lockValue: 144,
      secondLockKind: "relative-blocks",
      secondLockValue: 1008,
      bitcoinWrapper: "p2wsh",
      mode: "escalating-recovery",
      recoveryPublicKeys: keys.slice(2, 4),
      recoveryRequired: 1,
      emergencyPublicKeys: keys.slice(4),
      emergencyRequired: 1,
    });
    const inferred = decodeScript(
      policyHex(policy).redeemScript,
      "bitcoin",
      "testnet",
      "spending",
    ).inferredPolicy;
    expect(inferred).toContain("1-of-2 multisig after relative delay 144 blocks");
    expect(inferred).toContain("1-of-1 multisig after relative delay 1008 blocks");
  });

  it("builds a decaying multisig preset over P2WSH without repeating a key", () => {
    const keys = Array.from({ length: 4 }, (_, index) => {
      const secret = new Uint8Array(32);
      secret[31] = index + 41;
      return bytesToHex(secp256k1.getPublicKey(secret, true));
    });
    expect(
      buildPolicy({
        chain: "bitcoin",
        network: "testnet",
        required: 3,
        publicKeys: keys,
        keyOrder: "bip67",
        lockKind: "relative-blocks",
        lockValue: 4320,
        bitcoinWrapper: "p2wsh",
        mode: "decaying-multisig",
        recoveryRequired: 2,
      }).miniscript,
    ).toMatch(/^thresh\(3,pk\([0-9a-f]{66}\)(?:,s:pk\([0-9a-f]{66}\)){3},sln:older\(4320\)\)$/u);
  });

  it("builds an expanding multisig preset over P2WSH without repeating a primary key", () => {
    const keys = Array.from({ length: 5 }, (_, index) => {
      const secret = new Uint8Array(32);
      secret[31] = index + 51;
      return bytesToHex(secp256k1.getPublicKey(secret, true));
    });
    expect(
      buildPolicy({
        chain: "bitcoin",
        network: "testnet",
        required: 2,
        publicKeys: keys.slice(0, 3),
        keyOrder: "bip67",
        lockKind: "height",
        lockValue: 2_500_000,
        bitcoinWrapper: "p2wsh",
        mode: "expanding-multisig",
        recoveryPublicKeys: keys.slice(3),
        recoveryRequired: 2,
      }).miniscript,
    ).toMatch(
      /^thresh\(2,pk\([0-9a-f]{66}\)(?:,s:pk\([0-9a-f]{66}\)){2}(?:,anl:and_v\(v:pk\([0-9a-f]{66}\),after\(2500000\)\)){2}\)$/u,
    );
  });

  it("rejects expanding multisig when additional keys duplicate primary signers", () => {
    const keys = Array.from({ length: 3 }, (_, index) => {
      const secret = new Uint8Array(32);
      secret[31] = index + 71;
      return bytesToHex(secp256k1.getPublicKey(secret, true));
    });
    expect(() =>
      buildPolicy({
        chain: "bitcoin",
        network: "testnet",
        required: 2,
        publicKeys: keys.slice(0, 2),
        keyOrder: "bip67",
        lockKind: "relative-blocks",
        lockValue: 144,
        bitcoinWrapper: "p2wsh",
        mode: "expanding-multisig",
        recoveryPublicKeys: [keys[0]!, keys[2]!],
        recoveryRequired: 2,
      }),
    ).toThrow(/duplicates a primary key/u);
  });

  it("builds every preset as a single-leaf Taproot Tapscript policy", () => {
    const keys = Array.from({ length: 8 }, (_, index) => {
      const secret = new Uint8Array(32);
      secret[31] = index + 81;
      return bytesToHex(secp256k1.getPublicKey(secret, true));
    });
    const common = {
      chain: "bitcoin" as const,
      network: "testnet" as const,
      bitcoinWrapper: "p2tr" as const,
      keyOrder: "bip67" as const,
    };
    const policies = [
      buildPolicy({
        ...common,
        mode: "locked-multisig",
        required: 2,
        publicKeys: keys.slice(0, 3),
        lockKind: "none",
        lockValue: 0,
      }),
      buildPolicy({
        ...common,
        mode: "htlc",
        required: 1,
        publicKeys: keys.slice(0, 2),
        lockKind: "relative-blocks",
        lockValue: 144,
        recoveryPublicKeys: keys.slice(2, 4),
        recoveryRequired: 1,
        hashKind: "sha256",
        hashDigest: "11".repeat(32),
      }),
      buildPolicy({
        ...common,
        mode: "staged-recovery",
        required: 1,
        publicKeys: keys.slice(0, 1),
        lockKind: "relative-blocks",
        lockValue: 144,
        recoveryPublicKeys: keys.slice(1, 2),
        secondLockKind: "relative-blocks",
        secondLockValue: 1008,
        emergencyPublicKeys: keys.slice(2, 3),
      }),
      buildPolicy({
        ...common,
        mode: "delayed-recovery",
        required: 2,
        publicKeys: keys.slice(0, 3),
        lockKind: "relative-blocks",
        lockValue: 144,
        recoveryPublicKey: keys[3]!,
        recoveryPublicKeys: keys.slice(3, 4),
      }),
      buildPolicy({
        ...common,
        mode: "delayed-recovery-multisig",
        required: 2,
        publicKeys: keys.slice(0, 3),
        lockKind: "relative-blocks",
        lockValue: 144,
        recoveryPublicKeys: keys.slice(3, 6),
        recoveryRequired: 2,
      }),
      buildPolicy({
        ...common,
        mode: "backup-committee",
        required: 2,
        publicKeys: keys.slice(0, 3),
        lockKind: "height",
        lockValue: 900_000,
        recoveryPublicKeys: keys.slice(3, 6),
        recoveryRequired: 2,
      }),
      buildPolicy({
        ...common,
        mode: "escalating-recovery",
        required: 2,
        publicKeys: keys.slice(0, 3),
        lockKind: "relative-blocks",
        lockValue: 144,
        recoveryPublicKeys: keys.slice(3, 5),
        recoveryRequired: 1,
        secondLockKind: "relative-blocks",
        secondLockValue: 1008,
        emergencyPublicKeys: keys.slice(5, 7),
        emergencyRequired: 1,
      }),
    ];
    for (const policy of policies) {
      expect(policy.address).toMatch(/^tb1p/u);
      expect(policyHex(policy).scriptPubKey).toMatch(/^5120[0-9a-f]{64}$/u);
      expect(policy.descriptor).toMatch(/^tr\([0-9a-f]{64},/u);
      expect(policy.miniscript).not.toContain("multi(");
      expect(policy.miniscript).not.toContain("pkh(");
      expect(policy.compatibility).toContain("unspendable NUMS internal key");
    }
    expect(policies[0]!.miniscript).toContain("multi_a(2,");
    expect(policyHex(policies[0]!).redeemScript).toContain("ba");
  });

  it("builds MuSig2 as a distinct cooperative Taproot key-path output", () => {
    const keys = Array.from({ length: 3 }, (_, index) => {
      const secret = new Uint8Array(32);
      secret[31] = index + 101;
      return bytesToHex(secp256k1.getPublicKey(secret, true));
    });
    const policy = buildPolicy({
      chain: "bitcoin",
      network: "testnet",
      required: 3,
      publicKeys: keys,
      lockKind: "none",
      lockValue: 0,
      bitcoinWrapper: "p2tr-musig2",
    });
    expect(policy.address).toMatch(/^tb1p/u);
    expect(policyHex(policy).scriptPubKey).toMatch(/^5120[0-9a-f]{64}$/u);
    expect(policyHex(policy).redeemScript).toBe("");
    expect(policy.descriptor).toMatch(/^tr\(musig\(/u);
    expect(policy.spendingRequirement).toContain("N-of-N");
    expect(policy.miniscript).toContain("key-path");
    expect(() =>
      buildPolicy({
        chain: "bitcoin",
        network: "testnet",
        required: 2,
        publicKeys: keys,
        lockKind: "none",
        lockValue: 0,
        bitcoinWrapper: "p2tr-musig2",
      }),
    ).toThrow(/requires all 3 participants/u);
    expect(() =>
      buildPolicy({
        chain: "dash",
        network: "testnet",
        required: 3,
        publicKeys: keys,
        lockKind: "none",
        lockValue: 0,
        bitcoinWrapper: "p2tr-musig2",
      }),
    ).toThrow(/Dash policy construction supports Legacy P2SH only/u);
  });

  it("warns that Dash Core cannot automatically sign the custom recovery template", () => {
    const secrets = [1, 2, 3, 4].map((value) => {
      const secret = new Uint8Array(32);
      secret[31] = value;
      return bytesToHex(secp256k1.getPublicKey(secret, true));
    });
    const policy = buildPolicy({
      chain: "dash",
      network: "mainnet",
      required: 2,
      publicKeys: secrets.slice(0, 3),
      lockKind: "relative-blocks",
      lockValue: 20,
      bitcoinWrapper: "p2sh",
      mode: "delayed-recovery",
      recoveryPublicKey: secrets[3]!,
    });
    expect(policy.compatibility).toContain("ADVANCED CUSTOM DASH P2SH");
    expect(policy.compatibility).toContain("not solvable");
    expect(policy.compatibility).toContain("does not automatically satisfy");
    expect(policy.descriptor).toMatch(/^raw\(a914[0-9a-f]{40}87\)#[a-z0-9]{8}$/u);
    expect(policy.descriptor).not.toContain("or_i");
  });
});
