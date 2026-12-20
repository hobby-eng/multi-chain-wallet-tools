// AUD-038 coordinator replays: the AUD-035/036 probes that failed at HEAD, rewritten with their
// current contract expectations. Each test keeps a positive control beside the corrected assertion.
import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { describe, expect, it } from "/home/user/Documents/bip_tools/multi-chain-wallet-tools/node_modules/vitest/dist/index.js";
import { secp256k1 } from "/home/user/Documents/bip_tools/multi-chain-wallet-tools/node_modules/@noble/curves/secp256k1.js";
import { bytesToHex } from "../../../multi-chain-wallet-tools/packages/crypto-core/src/crypto.ts";
import { createProtectedGordianSeedEnvelope, recoverProtectedGordianSeedEnvelopeBundle } from "../../../multi-chain-wallet-tools/packages/recovery-backup/src/gordian-envelope.ts";
import { readTransaction } from "../../../multi-chain-wallet-tools/apps/psbt-inspector/src/transaction.ts";
import { calculatePhrasePreimage } from "../../../multi-chain-wallet-tools/apps/psbt-inspector/src/preimage.ts";
import { requestedArtifact } from "../../../multi-chain-wallet-tools/tooling/tool-feature-options.mjs";
import { buildPolicy } from "../../../multi-chain-wallet-tools/apps/psbt-inspector/src/policy.ts";
import { decodeDescriptor } from "../../../multi-chain-wallet-tools/apps/psbt-inspector/src/descriptor.ts";

const entropy = Uint8Array.from({ length: 16 }, (_, index) => index);
const bytes = (value) => Array.from(value);

describe("AUD-035 envelope: the intermediate entropy array (replay with the wiped-immediately contract)", () => {
  it("positive control: the owner returns the entropy", () => {
    const records = createProtectedGordianSeedEnvelope(entropy, "", "", {});
    expect(bytes(recoverProtectedGordianSeedEnvelopeBundle(records).entropy)).toEqual(bytes(entropy));
  });
  it("the intermediate JSON entropy array is zero once recovery returns", () => {
    const records = createProtectedGordianSeedEnvelope(entropy, "", "", {});
    const originalParse = JSON.parse;
    let captured;
    try {
      JSON.parse = (...args) => {
        const value = originalParse(...args);
        if (Array.isArray(value?.entropy)) captured = value.entropy;
        return value;
      };
      recoverProtectedGordianSeedEnvelopeBundle(records);
      expect(captured).toEqual(new Array(16).fill(0));
    } finally {
      JSON.parse = originalParse;
    }
  });
});

describe("AUD-035 inspector: Dash version display and the phrase buffer (replay)", () => {
  it("displayVersion is signed; version stays unsigned", () => {
    const parsed = readTransaction(
      Buffer.from(
        "ffff00000100000000000000000000000000000000000000000000000000000000000000000000000000ffffffff010000000000000000015100000000",
        "hex",
      ),
      "dash",
    );
    expect(parsed.displayVersion).toBe(-1);
    expect(parsed.version).toBe(65535);
  });
  it("the temporary UTF-8 phrase buffer is zero after the preimage (22 bytes, not 23)", () => {
    const original = TextEncoder.prototype.encode;
    let captured;
    try {
      TextEncoder.prototype.encode = function (...args) {
        captured = original.apply(this, args);
        return captured;
      };
      const result = calculatePhrasePreimage("synthetic audit phrase");
      expect(result.rawUtf8Hex).toBe("73796e74686574696320617564697420706872617365");
      expect(captured.length).toBe(22);
      expect(bytes(captured)).toEqual(new Array(22).fill(0));
    } finally {
      TextEncoder.prototype.encode = original;
    }
  });
});

describe("AUD-035 tooling: a custom output symlink is refused before any write (replay)", () => {
  it("refuses the symlink and leaves the canonical bytes as they were", () => {
    const sandbox = "/home/user/Documents/bip_tools/tmp/aud038/symlink-sandbox";
    rmSync(sandbox, { recursive: true, force: true });
    const canonical = resolve(sandbox, "dist/multi-chain-edition/activity-viewer/Wallet_Activity_Viewer.html");
    mkdirSync(dirname(canonical), { recursive: true });
    writeFileSync(canonical, "original canonical bytes");
    const custom = resolve(sandbox, "dist/custom-builds/viewer.html");
    mkdirSync(dirname(custom), { recursive: true });
    symlinkSync(relative(dirname(custom), canonical), custom);
    try {
      expect(() => requestedArtifact(sandbox, custom)).toThrow(/symbolic link/);
      expect(readFileSync(canonical, "utf8")).toBe("original canonical bytes");
    } finally {
      rmSync(sandbox, { recursive: true, force: true });
    }
  });
});

describe("AUD-036 staged policy: descriptor keys that derive the address keys (replay)", () => {
  const publicKey = (n) => secp256k1.getPublicKey(new Uint8Array(32).fill(n), true);
  const hexKey = (n) => bytesToHex(publicKey(n));
  it("the address and the descriptor share one script when the staged keys match the address keys", () => {
    const policy = buildPolicy({
      chain: "bitcoin",
      network: "mainnet",
      required: 1,
      publicKeys: [hexKey(1)],
      keyOrder: "supplied",
      lockKind: "relative-blocks",
      lockValue: 100,
      bitcoinWrapper: "p2wsh",
      mode: "staged-recovery",
      recoveryPublicKey: hexKey(2),
      recoveryPublicKeys: [hexKey(2)],
      recoveryRequired: 1,
      secondLockKind: "relative-blocks",
      secondLockValue: 200,
      emergencyPublicKeys: [hexKey(3)],
      emergencyRequired: 1,
      stagedDescriptorKeys: { primary: hexKey(1), recovery: hexKey(2), emergency: hexKey(3) },
    });
    const decoded = decodeDescriptor(policy.descriptor, { network: "mainnet" });
    expect(decoded.compiledOutput?.rows.find(({ label }) => label === "scriptPubKey")?.value).toBe(
      bytesToHex(policy.scriptPubKey),
    );
  });
});
