// Restore takes only records that belong to one envelope: an unrelated line, before or after, is
// refused rather than left to decide the wallet, while one envelope's own records still open with
// each permit (AUD-040-FUN005). Synthetic entropy, passwords and recipient seeds only.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("@ckd/recovery-envelope-wasm/recovery_envelope_wasm_bg.wasm", async () => ({
  default: readFileSync(
    new URL(
      "../../recovery-envelope-wasm/generated/recovery_envelope_wasm_bg.wasm",
      import.meta.url,
    ),
  ),
}));

import {
  createProtectedGordianSeedEnvelope,
  deriveGordianRecipientKeys,
  recoverProtectedGordianSeedEnvelope,
  recoverProtectedGordianSeedEnvelopeBundle,
} from "../src/gordian-envelope.js";

const UNRELATED =
  "The records do not all belong to one envelope. Restore one envelope at a time: its record, or its SSKR shares.";
const PASSWORD = "public-example";
const ZEROS = new Uint8Array(16);
const ONES = new Uint8Array(16).fill(0xff);
const recipient = deriveGordianRecipientKeys(new Uint8Array(64).fill(7));

/** The one record of an envelope of `entropy` with `protection`. */
function record(entropy: Uint8Array, protection: Parameters<typeof envelope>[1]): string {
  const [only] = envelope(entropy, protection);
  if (only === undefined) throw new Error("The envelope has no record.");
  return only;
}

function envelope(
  entropy: Uint8Array,
  protection: Parameters<typeof createProtectedGordianSeedEnvelope>[3],
): string[] {
  return createProtectedGordianSeedEnvelope(entropy, "", "", protection);
}

/** Both orders of two records. */
const bothOrders = (first: string, second: string) => [
  [first, second],
  [second, first],
];

describe("records of unrelated envelopes", () => {
  const zeros = record(ZEROS, { password: PASSWORD });
  const ones = record(ONES, { password: PASSWORD });

  it("restores each password envelope alone", () => {
    expect(recoverProtectedGordianSeedEnvelope([zeros], PASSWORD)).toEqual(ZEROS);
    expect(recoverProtectedGordianSeedEnvelopeBundle([ones], PASSWORD)).toEqual({ entropy: ONES });
  });

  it("refuses two envelopes that the same password opens, in either order", () => {
    for (const records of bothOrders(zeros, ones)) {
      expect(() => recoverProtectedGordianSeedEnvelopeBundle(records, PASSWORD)).toThrow(UNRELATED);
      expect(() => recoverProtectedGordianSeedEnvelope(records, PASSWORD)).toThrow(UNRELATED);
    }
  });

  it("refuses an envelope beside another that its password does not open, in either order", () => {
    const other = record(ONES, { password: "another-public-example" });
    for (const records of bothOrders(zeros, other))
      expect(() => recoverProtectedGordianSeedEnvelopeBundle(records, PASSWORD)).toThrow(UNRELATED);
  });

  it("refuses two envelopes locked to the same recipient, in either order", () => {
    const [first, second] = [ZEROS, ONES].map((entropy) =>
      record(entropy, { recipientPublicKeys: [recipient.publicKey] }),
    );
    expect(recoverProtectedGordianSeedEnvelope([first!], "", recipient.privateKey)).toEqual(ZEROS);
    for (const records of bothOrders(first!, second!))
      expect(() =>
        recoverProtectedGordianSeedEnvelopeBundle(records, "", recipient.privateKey),
      ).toThrow(UNRELATED);
  });

  it("refuses an envelope whose included passphrase differs, though its entropy is the same", () => {
    const [plain, other] = ["", "public-passphrase"].map((bip39Passphrase) =>
      record(ZEROS, { password: PASSWORD, bip39Passphrase }),
    );
    for (const records of bothOrders(plain!, other!))
      expect(() => recoverProtectedGordianSeedEnvelopeBundle(records, PASSWORD)).toThrow(UNRELATED);
  });

  it("takes two envelopes of the same seed, which give the same wallet", () => {
    const again = record(ZEROS, { password: PASSWORD });
    expect(recoverProtectedGordianSeedEnvelopeBundle([zeros, again], PASSWORD)).toEqual({
      entropy: ZEROS,
    });
  });
});

describe("SSKR shares", () => {
  const twoOfThree = { sskrGroupThreshold: 1, sskrGroups: [{ threshold: 2, count: 3 }] };
  const zeros = envelope(ZEROS, twoOfThree);
  const ones = envelope(ONES, twoOfThree);

  it("restores a quorum, and all the shares, of one envelope in any order", () => {
    for (const records of [
      zeros.slice(0, 2),
      zeros.slice(1),
      [zeros[2]!, zeros[0]!],
      zeros,
      [...zeros].reverse(),
    ])
      expect(recoverProtectedGordianSeedEnvelope(records)).toEqual(ZEROS);
  });

  it("refuses a share of another envelope beside a quorum, before or after it", () => {
    for (const records of [
      [...zeros.slice(0, 2), ones[0]!],
      [ones[0]!, ...zeros.slice(0, 2)],
      [...zeros.slice(0, 2), ...ones.slice(0, 2)],
      [...ones.slice(0, 2), ...zeros.slice(0, 2)],
    ])
      expect(() => recoverProtectedGordianSeedEnvelopeBundle(records)).toThrow(UNRELATED);
  });

  it("restores shares that carry a password with the password, a wrong one, or none", () => {
    const locked = envelope(ONES, { ...twoOfThree, password: PASSWORD });
    for (const password of [PASSWORD, "wrong-public-example", ""])
      expect(recoverProtectedGordianSeedEnvelopeBundle(locked, password)).toEqual({
        entropy: ONES,
      });
    // One share and its password: the password opens the share's own content key.
    expect(recoverProtectedGordianSeedEnvelope([locked[1]!], PASSWORD)).toEqual(ONES);
  });
});
