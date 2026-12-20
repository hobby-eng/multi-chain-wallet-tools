import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("@ckd/recovery-envelope-wasm/recovery_envelope_wasm_bg.wasm", async () => ({
  default: readFileSync(
    new URL(
      "../../../../../packages/recovery-envelope-wasm/generated/recovery_envelope_wasm_bg.wasm",
      import.meta.url,
    ),
  ),
}));

import {
  createProtectedGordianSeedEnvelope,
  deriveGordianRecipientKeys,
  recoverProtectedGordianSeedEnvelope,
  recoverProtectedGordianSeedEnvelopeBundle,
} from "../../../../../packages/recovery-backup/src/gordian-envelope.ts";

const entropy = Uint8Array.from({ length: 16 }, (_, index) => index);
const bytes = (value) => Array.from(value);

describe("Gordian Envelope permits and plaintext ownership", () => {
  it("accepts a valid SSKR quorum when an unrelated password field is nonempty", () => {
    const records = createProtectedGordianSeedEnvelope(entropy, "", "", {
      sskrGroupThreshold: 1,
      sskrGroups: [{ threshold: 1, count: 1 }],
    });
    expect(bytes(recoverProtectedGordianSeedEnvelope(records))).toEqual(bytes(entropy));
    expect(bytes(recoverProtectedGordianSeedEnvelope(records, "unrelated"))).toEqual(bytes(entropy));
  });

  it("accepts a correct password when a stale recipient field is nonempty", () => {
    const right = deriveGordianRecipientKeys(new Uint8Array(64).fill(1));
    const wrong = deriveGordianRecipientKeys(new Uint8Array(64).fill(2));
    const records = createProtectedGordianSeedEnvelope(entropy, "", "", {
      password: "correct horse",
      recipientPublicKeys: [right.publicKey],
    });
    expect(bytes(recoverProtectedGordianSeedEnvelope(records, "correct horse"))).toEqual(
      bytes(entropy),
    );
    expect(
      bytes(recoverProtectedGordianSeedEnvelope(records, "correct horse", wrong.privateKey)),
    ).toEqual(bytes(entropy));
  });

  it("wipes the intermediate numeric entropy array when the returned owner is wiped", () => {
    const records = createProtectedGordianSeedEnvelope(entropy, "", "", {});
    const originalParse = JSON.parse;
    let captured;
    try {
      JSON.parse = (...args) => {
        const value = originalParse(...args);
        if (Array.isArray(value?.entropy)) captured = value.entropy;
        return value;
      };
      const bundle = recoverProtectedGordianSeedEnvelopeBundle(records);
      expect(bytes(bundle.entropy)).toEqual(bytes(entropy));
      expect(captured).toEqual(bytes(entropy));
      bundle.entropy.fill(0);
      expect(captured).toEqual(new Array(16).fill(0));
    } finally {
      JSON.parse = originalParse;
    }
  });
});
