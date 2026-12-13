// The coin-neutral refusals of command-line wallet keys: Bech32 secret-key prefixes that end in
// "_sk" or "_xsk" (CIP-5's convention) and the legacy xprv1…, key files whose type names a signing
// key or whose cborHex holds a key's CBOR, and BIP32-Ed25519 extended private keys in hex. Values:
// gitmachtl/cardano-signer @3cc4a7448d57f87dc01227f56ecbe04ea4c72a94 README.md's 128-byte signing
// keys (packages/coin-protocols/tests/cardano.test.ts), CIP-5's prefixes, and the Orchard full
// viewing keys of zcash/zcash-test-vectors and of Dash's own test, which must pass. Public test
// data only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ed25519 } from "@noble/curves/ed25519.js";
import { bytesToNumberLE } from "@noble/curves/utils.js";
import { bytesToHex, hexToBytes } from "@ckd/core/crypto.js";
import {
  assertPublicBatchLookupInput,
  assertPublicLookupInput,
  PrivateMaterialError,
} from "../src/public-input-guard.js";

/** cardano-signer's address keys, kL ‖ kR ‖ A ‖ cc, as cardano-cli's extended .skey holds them. */
const SIGNING_KEYS = [
  "60f0a79e0776b4063d7bff8ada6a37b5fb79168d5e844b51e45fa5088eac6558f858251fdfd2fc55488fceb448c5d8f5d1c93cea5505df05efed86efd90ded6d4db6843876f0154e7d5ab14ddec3dacb353b44d38b9a5a03bde142b5cedf52479eeb435bd154d50e80b2980900ac2d8237408ae373daf68d19b6013f5fcd2ef2",
  "f80ad0a24e08aaa39136ae52ab007b0e3b9d1d593b3d170fcaa61a322fcdb95d5e3a846ea94ebbf22ac5ab64abd7583404762bb3850f4c3362a46226ee92eec94c0ffded554c9a6eda379450af9f38640f87aff455129f679996e056697d4190a00c5bcb331ad60daf8b5b0a3fe6dfa2ec48c546f6290a9787cadd566807eb91",
] as const;
/** The same keys without A: kL ‖ kR ‖ cc, 96 bytes. */
const EXTENDED_KEYS = SIGNING_KEYS.map((key) => key.slice(0, 128) + key.slice(192));

const fixture = (name: string): string[][] =>
  (
    JSON.parse(
      readFileSync(
        new URL(`../../../test/fixtures/zcash-test-vectors/${name}`, import.meta.url),
        "utf8",
      ),
    ) as string[][]
  ).slice(2);
/** Every Orchard full viewing key of the repository's vectors, ak ‖ nk ‖ rivk, 96 bytes. */
const ORCHARD_FVKS = [
  ...fixture("orchard_key_components.json").map(([, , ak, nk, rivk]) => `${ak}${nk}${rivk}`),
  ...fixture("unified_full_viewing_keys.json").flatMap((row) =>
    typeof row[2] === "string" ? [row[2]] : [],
  ),
  // packages/dash-network/tests/dash-shielded.test.ts, Dash's own vector.
  "4c66f3082f8300045544e392f9c83394ab80180a3146eee090506544b414e12feb9db9dc54b0110925d7e7f11948d8dd0cc775c588f4ce22e17046f4d338e81073eab1a0268a2b75beef1d23230b8eccc28baa08eebd6abfc78627271f428608",
];

const refused = (value: string): boolean => {
  try {
    assertPublicLookupInput(value);
    return false;
  } catch (error) {
    if (!(error instanceof PrivateMaterialError)) throw error;
    return true;
  }
};
const refusedBatch = (value: string): boolean => {
  try {
    assertPublicBatchLookupInput(value);
    return false;
  } catch (error) {
    if (!(error instanceof PrivateMaterialError)) throw error;
    return true;
  }
};
/** `text` in groups of four characters joined by `separator`. */
const grouped = (text: string, separator: string): string =>
  (text.match(/.{1,4}/gu) ?? []).join(separator);

describe("Bech32 secret-key prefixes", () => {
  const body = "1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq";
  it.each([
    "xsk",
    "root_xsk",
    "acct_xsk",
    "addr_xsk",
    "stake_xsk",
    "addr_shared_xsk",
    "addr_sk",
    "stake_sk",
    "policy_sk",
    "drep_sk",
    "cc_cold_sk",
    "cc_hot_sk",
    "kes_sk",
    "vrf_sk",
    "ed25519_sk",
    "ed25519e_sk",
  ])("refuses a key text of the prefix %s, in every form the guard reads", (prefix) => {
    const text = `${prefix}${body}`;
    for (const form of [
      text,
      text.toUpperCase(),
      grouped(text, " "),
      grouped(text, "-"),
      `  ${text}  `,
    ])
      expect(refused(form), form).toBe(true);
    expect(refusedBatch(`XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5\n${text}`)).toBe(true);
    // The prefix wrapped over lines.
    expect(refusedBatch(`${text.slice(0, 3)}\n${text.slice(3)}`)).toBe(true);
  });

  it("refuses the legacy xprv1…, in upper case only where it is longer than an address", () => {
    const legacy = `xprv1${"q".repeat(160)}`;
    expect(refused(legacy)).toBe(true);
    expect(refused(legacy.toUpperCase())).toBe(true);
    expect(refused(grouped(legacy, "-"))).toBe(true);
    expect(refusedBatch(`xpr\nv1${"q".repeat(40)}`)).toBe(true);
    // A base58 address may start so in another case.
    expect(refused("XPRV1abcdefghijkmnopqrstuvwxyz123")).toBe(false);
  });

  it("refuses a bare prefix in upper case wrapped over lines, and never one in mixed case", () => {
    for (const prefix of ["XSK1", "XPRV1"]) {
      const key = `${prefix}${"QPZRY9X8GF2TVDW0S3JN54KHCE6MUA7L".repeat(5)}`;
      for (const width of [20, 40, 60])
        expect(
          refusedBatch(key.match(new RegExp(`.{1,${width}}`, "gu"))!.join("\n")),
          `${width}`,
        ).toBe(true);
    }
    // A Dash address in its own case: Bech32 is never in mixed case, and base58 is.
    for (const address of [
      "Xsk1abcdefghijkmnopqrstuvwxyz1234",
      "XSK1abcdefghijkmnopqrstuvwxyz1234",
      "XPRV1bcdefghijkmnopqrstuvwxyz1234",
    ]) {
      expect(refused(address), address).toBe(false);
      expect(refusedBatch(`${address}\n${address}`), address).toBe(false);
    }
  });

  it.each([
    "addr_vk1qqqqqqqq",
    "stake_xvk1qqqqqqqq",
    "acct_xvk1qqqqqqqq",
    "addr1qqqqqqqq",
    "stake1qqqqqqqq",
    "addr_test1qqqqqqqq",
    "sk1qqqqqqqq",
    "task1qqqqqqqq",
  ])("passes %s, whose prefix names no secret key", (value) => {
    expect(refused(value)).toBe(false);
  });
});

describe("key files", () => {
  const cbor = `5820${"00".repeat(32)}`;
  it("reads a type field followed by a long run of spaces in one pass", () => {
    const started = performance.now();
    expect(refused(`type:${" ".repeat(65_000)}x`)).toBe(false);
    expect(refusedBatch(`type:${" ".repeat(65_000)}x`)).toBe(false);
    expect(performance.now() - started).toBeLessThan(250);
  });
  it.each([
    `{"type": "PaymentSigningKeyShelley_ed25519", "description": "Payment Signing Key", "cborHex": "${cbor}"}`,
    `{"type": "PaymentExtendedSigningKeyShelley_ed25519_bip32", "description": "", "cborHex": "5880${SIGNING_KEYS[0]}"}`,
    `{"type":"StakeSigningKeyShelley_ed25519"}`,
    `"type": "KesSigningKey_ed25519_kes_2^6",`,
    `"cborHex": "${cbor}"`,
    `"cborHex": "${cbor.toUpperCase()}"`,
    `"cborHex": "5840${"ab".repeat(64)}"`,
    cbor,
    `0x${cbor}`,
    grouped(cbor, " "),
  ])("refuses %s", (value) => {
    expect(refused(value)).toBe(true);
  });

  it("refuses a key file pasted over the lines of a batch, and its CBOR wrapped over lines", () => {
    expect(
      refusedBatch(
        `{\n    "type": "PaymentSigningKeyShelley_ed25519",\n    "description": "Payment Signing Key",\n    "cborHex": "${cbor}"\n}`,
      ),
    ).toBe(true);
    expect(refusedBatch(`{\n"description": "",\n"cborHex": "${cbor}"\n}`)).toBe(true);
    for (const value of [cbor, `5880${SIGNING_KEYS[1]}`, `5840${"ab".repeat(64)}`])
      for (const at of [10, 34, 60])
        expect(refusedBatch(`${value.slice(0, at)}\n${value.slice(at)}`), `${at}`).toBe(true);
  });

  it.each([
    `{"type": "PaymentVerificationKeyShelley_ed25519", "description": "Payment Verification Key"}`,
    `5820${"00".repeat(31)}`,
    `5820${"00".repeat(33)}`,
    `"cborHex": "5830${"00".repeat(48)}"`,
  ])("passes %s", (value) => {
    expect(refused(value)).toBe(false);
  });
});

describe("BIP32-Ed25519 extended private keys in hex", () => {
  it("holds the design's statement: the third 32 bytes are kL·B, kL taken as the scalar itself", () => {
    for (const key of SIGNING_KEYS) {
      const bytes = hexToBytes(key);
      const scalar = bytesToNumberLE(bytes.subarray(0, 32)) % ed25519.Point.Fn.ORDER;
      expect(bytesToHex(ed25519.Point.BASE.multiply(scalar).toBytes())).toBe(key.slice(128, 192));
      // kL's bits: its first byte a multiple of 8, the top two bits of its 32nd byte 01.
      expect((bytes[0] ?? 1) & 7).toBe(0);
      expect((bytes[31] ?? 0) & 0xc0).toBe(0x40);
    }
  });

  it("refuses the 128-byte and 96-byte forms, in every form the guard reads", () => {
    for (const key of [...SIGNING_KEYS, ...EXTENDED_KEYS])
      for (const form of [key, key.toUpperCase(), `0x${key}`, grouped(key, " "), grouped(key, "-")])
        expect(refused(form), form.slice(0, 12)).toBe(true);
  });

  it("refuses them wrapped over lines, the 128-byte key's halves of a viewing key's length included", () => {
    for (const key of [...SIGNING_KEYS, ...EXTENDED_KEYS])
      for (const width of [64, 96, 128, 100])
        expect(refusedBatch(key.match(new RegExp(`.{1,${width}}`, "gu"))?.join("\n") ?? "")).toBe(
          true,
        );
    // In reverse order too, as a key pasted from its last line.
    const [key] = SIGNING_KEYS;
    expect(refusedBatch(`${key.slice(128)}\n${key.slice(0, 128)}`)).toBe(true);
  });

  it("passes 128 bytes whose third quarter is not kL·B, and 96 bytes without kL's bits", () => {
    const [key] = SIGNING_KEYS;
    const changed = `${key.slice(0, 128)}${key.slice(130, 192)}00${key.slice(192)}`;
    expect(refused(changed)).toBe(false);
    expect(refused(`01${(EXTENDED_KEYS[0] ?? "").slice(2)}`)).toBe(false);
    expect(refused("a5".repeat(96))).toBe(false);
  });

  it("passes every Orchard full viewing key of the vectors, alone and as a batch", () => {
    expect(ORCHARD_FVKS).toHaveLength(28);
    for (const fvk of ORCHARD_FVKS) {
      expect(fvk).toMatch(/^[0-9a-f]{192}$/u);
      expect(refused(fvk), fvk.slice(0, 12)).toBe(false);
      expect(refused(fvk.toUpperCase())).toBe(false);
    }
    expect(refusedBatch(ORCHARD_FVKS.join("\n"))).toBe(false);
  });
});
