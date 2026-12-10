// Zcash in the Wallet Matcher: zs1 addresses, and each receiver of a u1 unified address on its own,
// the Orchard and Sapling ones found by the ownership test of each searched account's keys at any
// diversifier index and the transparent one among the receive rows of the index range; t1
// addresses as before. Values:
// zcash-android-wallet-sdk @1aaf2c4 TransparentTest.kt (its PHRASE and the unified address it
// asserts, whose Sapling receiver is the Sapling row at j = 1, and its declared zAddr), the unified
// addresses of zcash/zcash-test-vectors @78321be unified_address.json (test/fixtures), the oracle's
// "unordered" refusal and the re-encodings of the Android receivers (test/oracles/
// zcash_unified_oracle.py, packages/coin-protocols/tests/zcash-unified-fixtures.ts) and own values of "abandon … about"
// from test/oracles/zcash_sapling_oracle.py (own() and matcher()). Public test data only.
import { readFileSync } from "node:fs";
import { bech32, bech32m } from "@scure/base";
import { describe, expect, it, vi } from "vitest";
import { bytesToHex, hexToBytes } from "@ckd/core/crypto.js";
import { defined } from "@ckd/core/defined.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { getCoinAdapter } from "@ckd/coins/registry.js";
import { createCoinRegistry } from "@ckd/coins/registry-base.js";
import { getRuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";
import { DecodedUnified, f4Jumble } from "@ckd/coins/zcash/unified.js";
import { OrchardAccount } from "@ckd/coins/zcash/orchard.js";
import { orchardAddressText } from "@ckd/coins/zcash/orchard-address.js";
import { zcashTransparentAddress } from "@ckd/coins/zcash/transparent.js";
import { ANDROID_ITEMS, own } from "../../coin-protocols/tests/zcash-unified-fixtures.js";
import { SaplingExtendedSpendingKey } from "../../coin-protocols/src/zip32-sapling.js";
import { findDerivedAddresses } from "../src/address-search.js";
import {
  WalletMatcherPlan,
  type MatcherPlanInput,
  type MatcherWorker,
} from "../src/matcher-plan.js";
import { detectMultiChainMatcherTargets } from "../src/matcher-targets-multichain.js";

const ABOUT = `${"abandon ".repeat(11)}about`;
const ANDROID_PHRASE =
  "deputy visa gentle among clean scout farm drive comfort patch skin salt ranch cool ramp warrior drink narrow normal lunch behind salt deal person";
/** The Android SDK's asserted unified address: P2PKH, Sapling (j = 1) and Orchard receivers. */
const ANDROID_UA =
  "u1t23erzgkn7c6c2jn66rspl4m45lg8rn3f7mn7le4yxk7693wr7sgx472jn95s00x8kx3hct5ej4tf76k59dfhsd809t7mzt9ldzw8f5083fw4xqvxfshl9u7ed2wyv6ypmzny0px0nvszslr5kr7fgk2zgfnlycddzqak4adsqjdzp76y7fl0k4ygamjr43t6rpxsf6xql8g20rdk0h";
const ANDROID_ZS = "zs1yc4sgtfwwzz6xfsy2xsradzr6m4aypgxhfw2vcn3hatrh5ryqsr08sgpemlg39vdh9kfupx20py";
/** "abandon … about", account 0: own values of the oracle at j = 0 and j = 3 (j = 2 has none). */
const OWN = {
  t1: "t1XVXWCvpMgBvUaed4XDqWtgQgJSu1Ghz7F",
  zs0: "zs188wzupg00tqs3y5reyjc758c6vhl8qm2kg4k43mcp533ytrdkwpy8xjdk3zqtek0ng0cv7f0nta",
  saplingOnly0:
    "u1rzu6upvddzeedfl66g2lykaturxws9xxjlc2vdz8hyu2n0qymcfjd4ufrgafp9kxpe8r20wpessjsjf6gpsre6chkvayj53gycuyr55r",
  withTransparent0:
    "u1jl6ww3ud2f6dsu5ekr5cf2myfputgz0s3tqt8ur8zesq3fs6vudh9xyne8p8yha2cd56kzlnrjunc822ue97shduwcnnhyfdlmnh2dzp7jnd0u70tedenafz036flat3jfc273rdj32",
  zs3: "zs1c2wlrsejawrdxcmz4sn84ms5myyhs59ez9dpjfjh5rf674hkpwfqgj8qy95q6euj6p82w33psvr",
  /** The Matcher's own values (the oracle's matcher()): j = 2^31 - 1, j = 2^31, and a forgery. */
  last: "zs198j9j768r6fzetaak6f824ww0a8qctjdfuepdnqdycuuqawgsgsvl2rpr9v67p502u62glumvrn",
  beyond: "zs1wqzggcepa7zfvjn2hjdnkzzlftd6548kmgqsjhfxzvnsrzlp6w8ykfvlt4qz5qh27rj6kttfl6s",
  forged: "zs1yjx25acnu8kzlhg2t63evmvess8l4g2565nl6g550ktp3pqa79ycgzu8ecydflluuw5vz5hczlh",
};
/** Every unified address of unified_address.json, with its Sapling receiver or null. */
const VECTORS = (
  JSON.parse(
    readFileSync(
      new URL("../../../test/fixtures/zcash-test-vectors/unified_address.json", import.meta.url),
      "utf8",
    ),
  ) as (string | number | null)[][]
)
  .slice(2)
  .map((row) => ({
    unified: String(row[6]),
    sapling: typeof row[2] === "string" ? hexToBytes(row[2]) : null,
  }));
/** unified_address.json: account 9 at j = 0, an Orchard receiver alone; account 3, P2PKH and Orchard. */
const ORCHARD_ONLY =
  "u1ddnjsdcpm36r6aq79n3s68shjweksnmwtdltrh046s8m6xcws9ygyawalxx8n6hg6vegk0wh8zjnafxgh6msppjsljvyt0ynece3lvm0";
const TRANSPARENT_AND_ORCHARD =
  "u1snf9yr883aj2hm8pksp9aymnqdwzy42rpzuffevj35hhxeckays5pcpeq7vy2mtgzlcuc4mnh9443qnuyje0yx6h59angywka4v2ap6kchh2j96ezf9w0c0auyz3wwts2lx5gmk2sk9";
/** The oracle's unified address whose typecodes are out of order. */
const UNORDERED =
  "u1rans3uu7cj0xyc7t7wfwqh65pau3aslpksy8jxpay5jf0q4cak9p4masfgl88tsnkh5nr9ly8cp29kv6q2qsdvxcjkc4x78540my82enpg4xv7zpwqeycwvcru38fq4eeqlv5dsfuz6";

const targetsOf = (value: string, network: "mainnet" | "testnet" = "mainnet") =>
  detectMultiChainMatcherTargets(value, network, false);
const targetOf = (value: string, network: "mainnet" | "testnet" = "mainnet") =>
  targetsOf(value, network)[0];
/** The Android receivers as targets: its Orchard-only re-encoding, its zs1 and its t1. */
const ANDROID_ORCHARD = own("Android Orchard only");
const ANDROID_T1 = zcashTransparentAddress(hexToBytes(ANDROID_ITEMS.p2pkh));
/** The worker's refusals of a shielded receiver. */
const NOT_ORCHARD =
  "its Orchard receiver is not an Orchard address: its transmission key is no Pallas point other than the identity.";
const MALFORMED =
  "a malformed Sapling address: its bytes are no diversifier and transmission key of an address.";

/** The raw Sapling receiver of a zs1 text, for texts built here. */
const rawOf = (zs: string): Uint8Array => bech32.decodeToBytes(zs).bytes;

/** A testnet unified address of a Sapling receiver alone (ZIP-316: HRP "utest", its padding). */
function testnetUnified(raw: Uint8Array): string {
  const padding = new Uint8Array(16);
  padding.set(new TextEncoder().encode("utest"));
  const items = Uint8Array.of(0x02, raw.length, ...raw, ...padding);
  return bech32m.encode("utest", bech32m.toWords(f4Jumble(items)), false);
}

describe("Zcash's addresses in the Wallet Matcher's targets", () => {
  it("reads a t1 address under the transparent variant, as before", () => {
    expect(targetOf(OWN.t1)).toEqual({
      id: "address-1",
      line: 1,
      input: OWN.t1,
      network: "mainnet",
      normalized: OWN.t1,
      adapterIds: ["zcash"],
    });
  });

  it("reads a zs1 address under the shielded variant, checked by its worker", () => {
    for (const value of [OWN.zs0, OWN.zs0.toUpperCase()])
      expect(targetOf(value)).toEqual({
        id: "address-1",
        line: 1,
        input: value,
        network: "mainnet",
        normalized: OWN.zs0,
        adapterIds: ["zcash-shielded"],
        ownership: true,
        checkedBy: "zcash-shielded",
      });
  });

  it("reads each receiver of a unified address as a target of its own", () => {
    const shielded = {
      adapterIds: ["zcash-shielded"],
      ownership: true,
      checkedBy: "zcash-shielded",
    };
    const transparent = { adapterIds: ["zcash"], branches: { receive: [0], change: [] } };
    expect(targetsOf(ANDROID_UA)).toMatchObject([
      {
        id: "address-1-orchard",
        line: 1,
        receiver: "Orchard",
        normalized: ANDROID_ORCHARD,
        ...shielded,
      },
      {
        id: "address-1-sapling",
        line: 1,
        receiver: "Sapling",
        normalized: ANDROID_ZS,
        ...shielded,
      },
      {
        id: "address-1-transparent",
        line: 1,
        receiver: "transparent",
        normalized: ANDROID_T1,
        ...transparent,
      },
    ]);
    expect(
      targetsOf(OWN.withTransparent0).map(({ receiver, normalized }) => [receiver, normalized]),
    ).toEqual([
      ["Sapling", OWN.zs0],
      ["transparent", OWN.t1],
    ]);
    expect(targetsOf(OWN.saplingOnly0).map(({ id }) => id)).toEqual(["address-1-sapling"]);
    // Orchard alone, and Orchard with P2PKH, are searched now.
    expect(targetsOf(ORCHARD_ONLY).map(({ id }) => id)).toEqual(["address-1-orchard"]);
    expect(targetsOf(TRANSPARENT_AND_ORCHARD).map(({ id }) => id)).toEqual([
      "address-1-orchard",
      "address-1-transparent",
    ]);
    // A search of every coin keeps each receiver's own variant.
    expect(
      detectMultiChainMatcherTargets(ANDROID_UA, "mainnet", true).map(
        ({ adapterIds }) => adapterIds,
      ),
    ).toEqual([["zcash-shielded"], ["zcash-shielded"], ["zcash"]]);
    expect(targetsOf(ANDROID_UA).every(({ input }) => input === ANDROID_UA)).toBe(true);
  });

  it("counts duplicates per receiver: a line keeps only its new receivers", () => {
    expect(() => targetsOf(`${ANDROID_UA}\n${ANDROID_ORCHARD}`)).toThrow(
      "Address 2 duplicates an earlier address.",
    );
    expect(targetsOf(`${ANDROID_ZS}\n${ANDROID_UA}`).map(({ id }) => id)).toEqual([
      "address-1",
      "address-2-orchard",
      "address-2-transparent",
    ]);
  });

  it("reads every unified address of the vectors, up to 509 characters, and refuses a longer line", () => {
    for (const { unified, sapling } of VECTORS) {
      const targets = targetsOf(unified);
      expect(targets.length).toBeGreaterThan(0);
      const saplingTarget = targets.find(({ receiver }) => receiver === "Sapling");
      expect(saplingTarget?.normalized).toBe(
        sapling === null ? undefined : bech32.encode("zs", bech32.toWords(sapling), false),
      );
    }
    expect(Math.max(...VECTORS.map(({ unified }) => unified.length))).toBe(509);
    expect(() => targetOf(`u1${"q".repeat(511)}`)).toThrow(/longer than any supported address/u);
  });

  it("refuses a unified address that ZIP-316 refuses, and a malformed zs1 address, naming the line", () => {
    expect(() => targetOf(UNORDERED)).toThrow(
      "Address 1: The items of a unified encoding come in ascending order of typecode (ZIP-316).",
    );
    // A zs1 text of the wrong length is refused as it is read; one whose pk_d is no point (0xff…),
    // and an Orchard receiver that is none, by the worker's checks (checkAddresses).
    const raw = rawOf(OWN.zs0);
    const text = (bytes: Uint8Array) => bech32.encode("zs", bech32.toWords(bytes), false);
    expect(() =>
      detectMultiChainMatcherTargets(`${OWN.t1}\n${text(raw.subarray(0, 42))}`, "mainnet", false),
    ).toThrow(`Address 2: ${MALFORMED}`);
    const late = text(Uint8Array.of(...raw.subarray(0, 11), ...new Uint8Array(32).fill(0xff)));
    const checks = getRuntimeCoinAdapter("zcash-shielded").checkAddresses;
    const normalized = (value: string) => targetsOf(value).map((target) => target.normalized);
    expect(
      checks?.([
        late,
        ...normalized(own("Orchard pk_d 0xff")),
        ...normalized(own("Orchard pk_d zero")),
        OWN.zs0,
        ANDROID_ORCHARD,
        ANDROID_ZS,
      ]),
    ).toEqual([MALFORMED, NOT_ORCHARD, NOT_ORCHARD, null, null, null]);
    expect(getRuntimeCoinAdapter("zcash").checkAddresses).toBeUndefined();
  });

  it("reads at most 1,000 address lines", () => {
    const lines = (count: number) => Array.from({ length: count }, () => OWN.t1).join("\n");
    expect(() => targetOf(lines(1001))).toThrow("Enter at most 1,000 known addresses.");
    expect(() => targetOf(lines(1000))).toThrow("Address 2 duplicates an earlier address.");
  });

  it("recognizes no testnet text, no mixed case and no broken checksum", () => {
    const raw = rawOf(OWN.zs0);
    for (const [value, network] of [
      [OWN.zs0, "testnet"],
      [OWN.saplingOnly0, "testnet"],
      [bech32.encode("ztestsapling", bech32.toWords(raw), false), "mainnet"],
      [testnetUnified(raw), "mainnet"],
      [`${OWN.zs0.slice(0, 40)}${OWN.zs0.slice(40).toUpperCase()}`, "mainnet"],
      [`${OWN.zs0.slice(0, -1)}q`, "mainnet"],
      [`${OWN.saplingOnly0.slice(0, -1)}q`, "mainnet"],
    ] as const)
      expect(() => targetOf(value, network)).toThrow(/not recognized/u);
  });
});

/** The Sapling variant's rows and ownership test, as the worker runs them. */
const WORKER: MatcherWorker = {
  searchMany: (adapterId, base, requests, start, count) =>
    findDerivedAddresses(getRuntimeCoinAdapter(adapterId), base, requests, start, count),
  derive: async (adapterId, request) => await getRuntimeCoinAdapter(adapterId).derive(request),
  checkAddresses: async (adapterId, addresses) =>
    getRuntimeCoinAdapter(adapterId).checkAddresses?.(addresses) ?? addresses.map(() => null),
};

function input(overrides: Partial<MatcherPlanInput> = {}): MatcherPlanInput {
  return {
    source: { kind: "lists", phrases: `${ABOUT}\n${ANDROID_PHRASE}`, passphrases: "" },
    targets: [OWN.withTransparent0, ANDROID_UA, OWN.zs3].join("\n"),
    network: "mainnet",
    coin: "zcash",
    allCoins: false,
    change: false,
    accountStart: 0,
    accountEnd: 0,
    indexStart: 0,
    indexCount: 2,
    ...overrides,
  };
}

const SERVICES = {
  registry: createCoinRegistry([getCoinAdapter("zcash"), getCoinAdapter("zcash-shielded")]),
  detectTargets: detectMultiChainMatcherTargets,
  mnemonicToSeed,
};

describe("Zcash's Sapling variant in the Wallet Matcher", () => {
  it("finds each receiver on its own: shielded ones by the account's keys, transparent ones in the range", async () => {
    using plan = new WalletMatcherPlan(input(), SERVICES);
    const outcome = await plan.search(
      WORKER,
      () => true,
      () => undefined,
      async () => undefined,
    );
    if (outcome.kind !== "complete") throw new Error("The search must complete.");
    // The Android address gives three findings at j = 1; j = 3 of "abandon … about" is past the
    // range of two indexes, which only its transparent receivers need.
    expect(
      outcome.findings.map(({ seedNumber, addressNumber, receiver, adapterId, path }) => [
        seedNumber,
        addressNumber,
        receiver,
        adapterId,
        path,
      ]),
    ).toEqual([
      [1, 1, "Sapling", "zcash-shielded", "m/32'/133'/0' · diversifier index 0"],
      [1, 3, undefined, "zcash-shielded", "m/32'/133'/0' · diversifier index 3"],
      [1, 1, "transparent", "zcash", "m/44'/133'/0'/0/0"],
      [2, 2, "Orchard", "zcash-shielded", "m/32'/133'/0' · diversifier index 1"],
      [2, 2, "Sapling", "zcash-shielded", "m/32'/133'/0' · diversifier index 1"],
      [2, 2, "transparent", "zcash", "m/44'/133'/0'/0/1"],
    ]);
    expect(outcome.unmatchedReceivers).toEqual([]);
    expect(WalletMatcherPlan.knownTarget(defined(outcome.findings[3]))).toBe(
      `#2 · ${ANDROID_UA} · its Orchard receiver`,
    );
    // The reveal re-derives the row of each, and gives the account's keys that the Sapling variant
    // names (accountKeyFields), which a row has not.
    const secrets = await plan.privateValues(outcome.findings, WORKER, () => true);
    expect(secrets?.size).toBe(6);
    const fields = secrets?.fields(1) ?? [];
    expect(fields.map(({ key }) => key)).toEqual([
      "unifiedFullViewingKey",
      "saplingFullViewingKey",
      "unifiedIncomingViewingKey",
      "saplingSpendingKey",
    ]);
    expect(fields.find(({ key }) => key === "saplingSpendingKey")?.value).toMatch(
      /^secret-extended-key-main1/u,
    );
    secrets?.wipe();
  });

  it("refuses a malformed receiver while its checks are made, before any seed, naming its line", async () => {
    const raw = rawOf(OWN.zs0);
    const forgedPoint = Uint8Array.of(...raw.subarray(0, 11), ...new Uint8Array(32).fill(0xff));
    const seed = vi.fn(mnemonicToSeed);
    using plan = new WalletMatcherPlan(
      input({
        targets: [OWN.zs3, bech32.encode("zs", bech32.toWords(forgedPoint), false)].join("\n"),
      }),
      { ...SERVICES, mnemonicToSeed: seed },
    );
    const stages: string[] = [];
    await expect(
      plan.search(
        WORKER,
        () => true,
        ({ stage, completed, total }) => stages.push(`${stage} ${completed}/${total}`),
        async () => undefined,
      ),
    ).rejects.toThrow("Address 2: a malformed Sapling address");
    expect(stages).toEqual(["addresses 0/2"]);
    expect(seed).not.toHaveBeenCalled();
  });

  it("finds an owned address up to the rows' last index, 2^31 - 1, and none past it", async () => {
    using plan = new WalletMatcherPlan(
      input({
        source: { kind: "lists", phrases: ABOUT, passphrases: "" },
        targets: [OWN.last, OWN.beyond].join("\n"),
      }),
      SERVICES,
    );
    const outcome = await plan.search(
      WORKER,
      () => true,
      () => undefined,
      async () => undefined,
    );
    if (outcome.kind !== "complete") throw new Error("The search must complete.");
    expect(outcome.findings.map(({ addressNumber, index }) => [addressNumber, index])).toEqual([
      [1, 2 ** 31 - 1],
    ]);
  });

  it("finds no forged address: the account's diversifier with another key's transmission key", async () => {
    // d of "abandon … about"'s account 0 at j = 7, whose FF1 decryption under that account's dk
    // is 7; but pk_d is the Android phrase's ivk times DiversifyHash(d), so that account owns it,
    // at an index past 2^31 - 1 under its own dk, and this one does not.
    const master = SaplingExtendedSpendingKey.fromSeed(mnemonicToSeed(ABOUT, ""));
    const key = master.deriveHardened([32, 133, 0]);
    master.wipe();
    try {
      const forged = rawOf(OWN.forged);
      expect(bytesToHex(forged.subarray(0, 11))).toBe(
        bytesToHex(key.addressAt(7n)?.diversifier ?? new Uint8Array(0)),
      );
      expect(key.diversifierIndexOf(forged.subarray(0, 11))).toBe(7n);
      expect(key.ownsAddress(forged)).toBe(false);
    } finally {
      key.wipe();
    }
    using plan = new WalletMatcherPlan(input({ targets: OWN.forged, indexCount: 1 }), SERVICES);
    expect(
      await plan.search(
        WORKER,
        () => true,
        () => undefined,
        async () => undefined,
      ),
    ).toEqual({ kind: "complete", findings: [], unmatchedReceivers: [] });
  });
});

describe("Zcash's Sapling ownership test in the Wallet Matcher", () => {
  it("finds by ownership only the account that owns the receiver", async () => {
    // Account 1 of "abandon … about" owns none of account 0's receivers.
    using plan = new WalletMatcherPlan(
      input({
        source: { kind: "lists", phrases: ABOUT, passphrases: "" },
        targets: OWN.zs3,
        accountStart: 1,
        accountEnd: 1,
      }),
      SERVICES,
    );
    expect(
      await plan.search(
        WORKER,
        () => true,
        () => undefined,
        async () => undefined,
      ),
    ).toEqual({ kind: "complete", findings: [], unmatchedReceivers: [] });
  });

  it("tests by ownership only a request that asks for it, and only under an adapter that has one", async () => {
    const base = {
      seed: mnemonicToSeed(ABOUT, ""),
      network: "mainnet",
      account: 0,
      branch: 0,
    } as const;
    const request = { id: "address-1", address: OWN.zs3 };
    const sapling = getRuntimeCoinAdapter("zcash-shielded");
    expect(await findDerivedAddresses(sapling, base, [request], 0, 1)).toEqual([]);
    expect(
      await findDerivedAddresses(sapling, base, [{ ...request, ownership: true }], 0, 1),
    ).toEqual([
      { id: "address-1", index: 3, path: "m/32'/133'/0' · diversifier index 3", address: OWN.zs3 },
    ]);
    expect(
      await findDerivedAddresses(
        getRuntimeCoinAdapter("zcash"),
        base,
        [{ ...request, ownership: true }],
        0,
        1,
      ),
    ).toEqual([]);
    expect(base.seed.some((byte) => byte !== 0)).toBe(true);
  });

  it("hands the ownership test its own copy of the seed, wipes it, and wipes the account's keys", async () => {
    const seeds: Uint8Array[] = [];
    const sapling = getRuntimeCoinAdapter("zcash-shielded");
    const adapter = {
      ...sapling,
      ownedAddresses: (
        input: Parameters<NonNullable<typeof sapling.ownedAddresses>>[0],
        addresses: readonly string[],
      ) => {
        seeds.push(input.seed);
        return sapling.ownedAddresses?.(input, addresses) ?? [];
      },
    };
    const deriveHardened = vi.spyOn(SaplingExtendedSpendingKey.prototype, "deriveHardened");
    const base = {
      seed: mnemonicToSeed(ABOUT, ""),
      network: "mainnet",
      account: 0,
      branch: 0,
    } as const;
    const found = await findDerivedAddresses(
      adapter,
      base,
      [
        { id: "address-1", address: OWN.zs3, ownership: true },
        { id: "address-2", address: OWN.last, ownership: true },
      ],
      0,
      1,
    );
    expect(found.map(({ id, index }) => [id, index])).toEqual([
      ["address-1", 3],
      ["address-2", 2 ** 31 - 1],
    ]);
    // One copy for both addresses, wiped; the caller's seed is left as it was.
    expect(seeds).toHaveLength(1);
    expect(seeds[0]).not.toBe(base.seed);
    expect(seeds[0]?.every((byte) => byte === 0)).toBe(true);
    expect(base.seed.some((byte) => byte !== 0)).toBe(true);
    // The account's key, derived once for both, is wiped (and its master, by deriveHardened's rule).
    const keys = deriveHardened.mock.results.map(
      ({ value }) => value as SaplingExtendedSpendingKey,
    );
    // One account key for both ownership tests, and none for rows: no row is derived for a job
    // whose requests are all tested by ownership.
    expect(keys).toHaveLength(1);
    for (const key of keys)
      expect(() => key.bytes()).toThrow(expect.objectContaining({ code: "sapling.key.wiped" }));
    deriveHardened.mockRestore();
  });

  it("wipes the unified address it decodes", () => {
    const wipe = vi.spyOn(DecodedUnified.prototype, "wipe");
    targetOf(ANDROID_UA);
    targetOf(ORCHARD_ONLY);
    expect(wipe).toHaveBeenCalledTimes(2);
    wipe.mockRestore();
  });
});

/** The seed of zcash-test-vectors: the bytes 0 to 31, which a test phrase stands for. */
const VECTOR_SEED = Uint8Array.from({ length: 32 }, (_, at) => at);
const VECTOR_PHRASE = `${"zoo ".repeat(11)}wrong`;

/** A search of `targets` in `phrase`'s account range, its outcome complete. */
async function searched(overrides: Partial<MatcherPlanInput>, seeds = SERVICES) {
  using plan = new WalletMatcherPlan(input(overrides), seeds);
  const outcome = await plan.search(
    WORKER,
    () => true,
    () => undefined,
    async () => undefined,
  );
  if (outcome.kind !== "complete") throw new Error("The search must complete.");
  return outcome;
}

describe("Zcash's Orchard receivers in the Wallet Matcher", () => {
  const android = { kind: "lists", phrases: ANDROID_PHRASE, passphrases: "" } as const;

  it("finds the Android SDK's Orchard receiver, re-encoded alone, at j = 1", async () => {
    const outcome = await searched({ source: android, targets: ANDROID_ORCHARD });
    expect(outcome.findings.map(({ index, path }) => [index, path])).toEqual([
      [1, "m/32'/133'/0' · diversifier index 1"],
    ]);
  });

  it("finds the vectors' Orchard-only address of account 9 by the vectors' seed", async () => {
    const vectorSeed = vi.fn((phrase: string, passphrase = "") =>
      phrase === VECTOR_PHRASE ? VECTOR_SEED.slice() : mnemonicToSeed(phrase, passphrase),
    );
    const outcome = await searched(
      {
        source: { kind: "lists", phrases: VECTOR_PHRASE, passphrases: "" },
        targets: ORCHARD_ONLY,
        accountStart: 8,
        accountEnd: 9,
      },
      { ...SERVICES, mnemonicToSeed: vectorSeed },
    );
    expect(outcome.findings.map(({ account, index }) => [account, index])).toEqual([[9, 0]]);
  });

  it("names the receivers of a found unified address that were not found", async () => {
    // The crafted address: the Android phrase's Sapling and Orchard receivers, another t1.
    const outcome = await searched({ source: android, targets: `${OWN.zs3}\n${own("crafted")}` });
    expect(
      outcome.findings.map(({ addressNumber, receiver }) => [addressNumber, receiver]),
    ).toEqual([
      [2, "Orchard"],
      [2, "Sapling"],
    ]);
    expect(outcome.unmatchedReceivers).toEqual([{ addressNumber: 2, receiver: "transparent" }]);
  });

  it("names a receiver not found that an earlier line already holds", async () => {
    // Line 1 is the crafted address's t1 receiver alone, so line 2 keeps its shielded receivers,
    // and its transparent one, searched as line 1, is still named for it.
    const outcome = await searched({ source: android, targets: `${OWN.t1}\n${own("crafted")}` });
    expect(
      outcome.findings.map(({ addressNumber, receiver }) => [addressNumber, receiver]),
    ).toEqual([
      [2, "Orchard"],
      [2, "Sapling"],
    ]);
    expect(outcome.unmatchedReceivers).toEqual([{ addressNumber: 2, receiver: "transparent" }]);
  });

  it("names the line, not the receiver's place, of an address of another coin than the selected one", () => {
    expect(
      () =>
        new WalletMatcherPlan(
          input({ targets: `${ANDROID_UA}\n1BitcoinEaterAddressDontSendf59kuE` }),
          {
            ...SERVICES,
            detectTargets: (value, network, all) => [
              ...detectMultiChainMatcherTargets(value.split("\n")[0] ?? "", network, all),
              {
                id: "address-2",
                line: 2,
                input: "synthetic",
                normalized: "synthetic",
                network: "mainnet",
                adapterIds: ["bitcoin-legacy"],
              },
            ],
          },
        ),
    ).toThrow(/^Target 2 does not belong to Zcash/u);
  });

  it("refuses an Orchard receiver that is no Orchard address in the worker's checks, naming its line", async () => {
    for (const name of ["Orchard pk_d 0xff", "Orchard pk_d zero"]) {
      const seed = vi.fn(mnemonicToSeed);
      using plan = new WalletMatcherPlan(input({ targets: `${OWN.zs3}\n${own(name)}` }), {
        ...SERVICES,
        mnemonicToSeed: seed,
      });
      await expect(
        plan.search(
          WORKER,
          () => true,
          () => undefined,
          async () => undefined,
        ),
      ).rejects.toThrow(`Address 2: ${NOT_ORCHARD}`);
      expect(seed).not.toHaveBeenCalled();
    }
  });

  it("finds an Orchard receiver at the rows' last index, 2^31 - 1, and none past it", async () => {
    const seed = mnemonicToSeed(ABOUT, "");
    const account = OrchardAccount.derive(seed, 0, 2 ** 31 - 1, 2);
    const [last, beyond] = [2 ** 31 - 1, 2 ** 31].map((j) =>
      orchardAddressText(account.receiverAt(j)),
    );
    account.wipe();
    seed.fill(0);
    const outcome = await searched({
      source: { kind: "lists", phrases: ABOUT, passphrases: "" },
      targets: `${defined(last)}\n${defined(beyond)}`,
    });
    expect(outcome.findings.map(({ addressNumber, index }) => [addressNumber, index])).toEqual([
      [1, 2 ** 31 - 1],
    ]);
  });
});
