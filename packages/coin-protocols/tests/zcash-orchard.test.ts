// The TypeScript binding of the Zcash Orchard WebAssembly module (coins/zcash/orchard.ts) and the
// Orchard-only address text (orchard-address.ts), against published values only: the unified
// vectors of zcash/zcash-test-vectors @78321be (test/fixtures/zcash-test-vectors: every Orchard
// receiver, FVK item and IVK item with its seed, account and index), the Android SDK's asserted
// unified address and the Swift SDK's asserted UFVK.
import { describe, expect, it, vi } from "vitest";
import { MAX_BATCH_SIZE } from "@ckd/core/bip32-limits.js";
import { bytesToHex, hexToBytes } from "@ckd/core/crypto.js";
import { MAX_MATCHER_TARGETS } from "../../wallet-recovery/src/matcher-targets.js";
import { ANDROID_ITEMS, ANDROID_UA, bytesOf, own, rows, textOf } from "./zcash-unified-fixtures.js";

const seen = vi.hoisted((): { seeds: Uint8Array[]; calls: number } => ({ seeds: [], calls: 0 }));

vi.mock("@ckd/zcash-orchard-wasm/zcash_orchard_wasm.js", async (original) => {
  const actual = await original<typeof import("@ckd/zcash-orchard-wasm/zcash_orchard_wasm.js")>();
  return {
    ...actual,
    orchard_account: (seed: Uint8Array, ...rest: [number, number, number]) => {
      seen.seeds.push(seed);
      seen.calls += 1;
      return actual.orchard_account(seed, ...rest);
    },
    orchard_owned_indexes: (seed: Uint8Array, account: number, receivers: Uint8Array) => {
      seen.seeds.push(seed);
      seen.calls += 1;
      return actual.orchard_owned_indexes(seed, account, receivers);
    },
  };
});

const { MAX_ORCHARD_RECEIVERS, OrchardAccount, orchardOwnedIndexes, orchardReceiversValid } =
  await import("../src/coins/zcash/orchard.js");
const { orchardAddressText, readOrchardAddress } =
  await import("../src/coins/zcash/orchard-address.js");
const { encodeUnified } = await import("../src/coins/zcash/unified.js");

/** The Android SDK's BIP39 seed ("deputy visa …", TransparentTest.kt @1aaf2c4). */
const ANDROID_SEED = hexToBytes(
  "6ef5f84def6f4b9d38f466586a8380a38593bd47c8cda77f091856176da47f26b5bd1c8d097486e5635df5a66e820d28e1d73346f499801c86228d43f390304f",
);
/** The Swift SDK's BIP39 seed ("still champion …", DerivationToolMainnetTests.swift @01eb750). */
const SWIFT_SEED = hexToBytes(
  "f550d5399659396587a59b6ad446eb89da7741ebb1e42f87c22451d20ece8bb1e09ccb3c19f967f37fbf435367bc295c692c0ce000c52f5b991f1ca91169565e",
);
/** The Orchard item of the Swift SDK's asserted UFVK. */
const SWIFT_ORCHARD_FVK =
  "d4c3f960afb2f822afde5a80d6d192ab5044af0a0c7ede19b9a8dcaaa6df1b035cd40a02bf9eef2f19abe94d3a3dcdfeb4eb879bc1ad670ed668214ccc15c932f7efe2ee773c57d686da41760b5247e2b0c6d5d627b78defb78c485f408c4416";

/** Expects `run` to be refused with zcash.orchard.`code`. */
function expectRefusal(run: () => unknown, code: string): void {
  expect(run).toThrow(expect.objectContaining({ code: `zcash.orchard.${code}` }));
}

const addresses = rows("unified_address").filter((row) => row.orchard_raw_addr !== null);
const viewingKeys = (["unified_full_viewing_keys", "unified_incoming_viewing_keys"] as const)
  .flatMap((file) => rows(file).map((row) => ({ file, row })))
  .filter(
    ({ file, row }) =>
      row[file === "unified_full_viewing_keys" ? "orchard_fvk_bytes" : "orchard_ivk_bytes"] !==
      null,
  );

describe("OrchardAccount against the published vectors", () => {
  it("covers 48 receivers and 17 + 17 viewing key items", () => {
    expect(addresses).toHaveLength(48);
    expect(viewingKeys).toHaveLength(34);
  });

  it.each(addresses.map((row, index) => ({ index, row })))(
    "gives unified_address row $index's Orchard receiver",
    ({ row }) => {
      const j = Number(row.diversifier_index);
      using account = OrchardAccount.derive(
        hexToBytes(textOf(row, "root_seed")),
        Number(row.account),
        j,
        1,
      );
      expect(bytesToHex(account.receiverAt(j))).toBe(textOf(row, "orchard_raw_addr"));
    },
  );

  it.each(viewingKeys.map(({ file, row }) => ({ file, account: Number(row.account), row })))(
    "gives $file's Orchard item of account $account",
    ({ file, row }) => {
      using account = OrchardAccount.derive(
        hexToBytes(textOf(row, "root_seed")),
        Number(row.account),
        0,
        1,
      );
      const full = file === "unified_full_viewing_keys";
      const item = full ? account.fullViewingKeyEncoding() : account.incomingViewingKeyEncoding();
      expect(bytesToHex(item)).toBe(textOf(row, full ? "orchard_fvk_bytes" : "orchard_ivk_bytes"));
    },
  );

  it("gives the Android SDK's Orchard receiver at j = 1 and the Swift SDK's FVK item", () => {
    using android = OrchardAccount.derive(ANDROID_SEED, 0, 0, 2);
    expect(bytesToHex(android.receiverAt(1))).toBe(ANDROID_ITEMS.orchard);
    using swift = OrchardAccount.derive(SWIFT_SEED, 0, 0, 1);
    expect(bytesToHex(swift.fullViewingKeyEncoding())).toBe(SWIFT_ORCHARD_FVK);
  });

  it("refuses a diversifier index outside the derived range", () => {
    using account = OrchardAccount.derive(ANDROID_SEED, 0, 5, 2);
    for (const j of [4, 7, 5.5]) expect(() => account.receiverAt(j)).toThrow(RangeError);
  });
});

describe("the seed", () => {
  it("is not changed for the caller, and the binding's copy is zero after a result and a refusal", () => {
    const seed = ANDROID_SEED.slice();
    seen.seeds.length = 0;
    OrchardAccount.derive(seed, 0, 0, 1).wipe();
    expect(orchardOwnedIndexes(seed, 0, [hexToBytes(ANDROID_ITEMS.orchard)])).toEqual([1n]);
    expectRefusal(() => OrchardAccount.derive(seed.subarray(0, 31), 0, 0, 1), "seed");
    expect(seed).toEqual(ANDROID_SEED);
    expect(seen.seeds).toHaveLength(3);
    for (const copy of seen.seeds) {
      expect(copy).not.toBe(seed);
      expect(copy.every((byte) => byte === 0)).toBe(true);
    }
  });
});

describe("refusals before the module is called", () => {
  const receiver = hexToBytes(ANDROID_ITEMS.orchard);
  const wrapped: readonly unknown[] = [2 ** 32, -1, 0.5, Number.NaN, "0", 1n, Symbol("j")];

  it.each(wrapped.map((value) => ({ value, name: String(value) })))(
    "refuses $name as account, start or count, and as account of the ownership check",
    ({ value }) => {
      const before = seen.calls;
      const number = value as number;
      expectRefusal(() => OrchardAccount.derive(ANDROID_SEED, number, 0, 1), "account");
      expectRefusal(() => OrchardAccount.derive(ANDROID_SEED, 0, number, 1), "range");
      expectRefusal(() => OrchardAccount.derive(ANDROID_SEED, 0, 0, number), "count");
      expectRefusal(() => orchardOwnedIndexes(ANDROID_SEED, number, [receiver]), "account");
      expect(seen.calls).toBe(before);
    },
  );

  it("refuses account 2^31, and counts 0 and MAX_BATCH_SIZE + 1, the module's MAX_ROWS + 1", () => {
    const before = seen.calls;
    expectRefusal(() => OrchardAccount.derive(ANDROID_SEED, 2 ** 31, 0, 1), "account");
    expectRefusal(() => OrchardAccount.derive(ANDROID_SEED, 0, 0, 0), "count");
    expectRefusal(() => OrchardAccount.derive(ANDROID_SEED, 0, 0, MAX_BATCH_SIZE + 1), "count");
    expect(seen.calls).toBe(before);
  });

  it("refuses 0 or MAX_ORCHARD_RECEIVERS + 1 receivers, or one of another length", () => {
    expect(MAX_ORCHARD_RECEIVERS).toBe(MAX_MATCHER_TARGETS);
    const before = seen.calls;
    for (const receivers of [
      [],
      Array.from({ length: MAX_ORCHARD_RECEIVERS + 1 }, () => receiver),
      [receiver.subarray(1)],
    ]) {
      expectRefusal(() => orchardOwnedIndexes(ANDROID_SEED, 0, receivers), "receivers");
      expectRefusal(() => orchardReceiversValid(receivers), "receivers");
    }
    expect(seen.calls).toBe(before);
  });

  it("takes MAX_BATCH_SIZE rows and MAX_ORCHARD_RECEIVERS receivers, the module's own bounds", () => {
    using account = OrchardAccount.derive(ANDROID_SEED, 0, 0, MAX_BATCH_SIZE);
    expect(account.count).toBe(MAX_BATCH_SIZE);
    const many = Array.from({ length: MAX_ORCHARD_RECEIVERS }, () => receiver);
    expect(orchardReceiversValid(many).every(Boolean)).toBe(true);
  });

  it("passes on the module's own refusal of a range past 2^32 − 1 with its code", () => {
    expectRefusal(() => OrchardAccount.derive(ANDROID_SEED, 0, 2 ** 32 - 1, 2), "range");
  });
});

describe("ownership and validity", () => {
  const android = hexToBytes(ANDROID_ITEMS.orchard);
  const forged = hexToBytes(
    "dc17d8d56665a0744ee69f4eab448adbb5a8c0f4d386eeff337e88e6915f6c3ec1b6ea835a88d56612d2bd",
  );
  const ones = Uint8Array.of(...android.subarray(0, 11), ...new Uint8Array(32).fill(0xff));
  const zeros = Uint8Array.of(...android.subarray(0, 11), ...new Uint8Array(32));

  it("finds the Android receiver at j = 1, not in account 1, not forged, and flags invalid bytes", () => {
    expect(orchardOwnedIndexes(ANDROID_SEED, 0, [android, forged, ones, zeros])).toEqual([
      1n,
      null,
      "invalid",
      "invalid",
    ]);
    expect(orchardOwnedIndexes(ANDROID_SEED, 1, [android])).toEqual([null]);
    expect(orchardReceiversValid([android, forged, ones, zeros])).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});

describe("wipe", () => {
  it("zeroes every item and receiver", () => {
    const account = OrchardAccount.derive(ANDROID_SEED, 0, 0, 3);
    account.wipe();
    const parts = [
      account.fullViewingKeyEncoding(),
      account.incomingViewingKeyEncoding(),
      account.receiverAt(0),
      account.receiverAt(2),
    ];
    for (const part of parts) expect(part.every((byte) => byte === 0)).toBe(true);
  });
});

describe("the Orchard-only address text", () => {
  it("writes and reads the Orchard-only address of published receivers", () => {
    const row = rows("unified_address").find(
      (candidate) =>
        candidate.orchard_raw_addr !== null &&
        candidate.sapling_raw_addr === null &&
        candidate.p2pkh_bytes === null &&
        candidate.p2sh_bytes === null &&
        candidate.unknown_bytes === null,
    );
    const raw = row === undefined ? undefined : bytesOf(row, "orchard_raw_addr");
    if (row === undefined || raw === undefined) throw new Error("No Orchard-only address.");
    expect(orchardAddressText(raw)).toBe(textOf(row, "unified_addr"));
    expect(readOrchardAddress(textOf(row, "unified_addr"))).toEqual(raw);
    const android = hexToBytes(ANDROID_ITEMS.orchard);
    expect(orchardAddressText(android)).toBe(own("Android Orchard only"));
    expect(encodeUnified("address", { orchard: android })).toBe(own("Android Orchard only"));
  });

  it("reads nothing from an address with other items, or from text that is no unified address", () => {
    for (const text of [ANDROID_UA, own("Android Orchard and Sapling"), "zs1", "u1qqqq", ""])
      expect(readOrchardAddress(text)).toBeUndefined();
  });
});
