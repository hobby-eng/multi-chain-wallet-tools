// What the Orchard boundary refuses and keeps when a lookup starts: a key's parts in other forms
// than a plain wrap, base58 keys in parts, lists that hold no key, DPNS names in a batch, and the
// keys of the lookup before.
import { afterEach, describe, expect, it, vi } from "vitest";
import { base58 } from "@scure/base";
import { encodeBase58Check, sha256 } from "@ckd/core/crypto.js";
import { accountLookupForm } from "@ckd/public-data-providers/account-form.js";
import { SOLANA_RPC_FORM } from "@ckd/public-data-providers/account-forms/solana-rpc.js";
import { TRONGRID_FORM } from "@ckd/public-data-providers/account-forms/trongrid.js";
import { BITCOIN_LOOKUP_FORM } from "../src/bitcoin-lookup-form.js";
import { evmLookupForm } from "../src/evm-lookup-form.js";
import {
  boundary,
  closeBoundaries,
  fixture,
  heldBoundary,
  HEX_PRIVATE_KEY,
  holdsPartOf,
  opened,
  PUBLIC_DASH_TYPES,
  transcript,
  view,
  WIF_COMPRESSED,
  WIF_UNCOMPRESSED,
  wrapped,
} from "./orchard-boundary-fixture.js";

afterEach(closeBoundaries);

const FVK = fixture.recipientFullViewingKey!;
/** An IVK's length of hex: the FVK's first 128 characters. */
const IVK = FVK.slice(0, 128);

/** `value` in hyphen groups of `size` characters. */
const grouped = (value: string, size: number): string =>
  (value.match(new RegExp(`.{1,${size}}`, "gu")) ?? []).join("-");
/** `value` with the character at `at` changed. */
const typo = (value: string, at: number): string =>
  `${value.slice(0, at)}${value[at] === "a" ? "b" : "a"}${value.slice(at + 1)}`;
/** The two halves of `key` with `between` on a line of its own. */
const around = (key: string, between: string): string =>
  `${key.slice(0, key.length / 2)}\n${between}\n${key.slice(key.length / 2)}`;

/** A key's parts in forms other than a plain wrap, each of which the boundary refuses at Load. */
const KEY_PART_FORMS: ReadonlyArray<readonly [string, (key: string) => string]> = [
  ["halves around a comment", (key) => around(key, "# key continues")],
  ["halves around a Dash address", (key) => around(key, "yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt")],
  [
    "groups of four, eight a line",
    (key) => (key.match(/.{1,32}/gu) ?? []).map((part) => grouped(part, 4)).join("\n"),
  ],
  ["groups of four wrapped at 59", (key) => wrapped(grouped(key, 4), 59)],
  ["groups of eight wrapped at 62", (key) => wrapped(grouped(key, 8), 62)],
  ["groups of four wrapped at 30", (key) => wrapped(grouped(key, 4), 30)],
];

describe("a key's parts at Load", () => {
  it.each(PUBLIC_DASH_TYPES)(
    "refuses and erases, under the %s type, a key split around other lines or written in groups",
    async (dashType) => {
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "testnet");
      for (const key of [HEX_PRIVATE_KEY, FVK])
        for (const [form, write] of KEY_PART_FORMS) {
          loop.type("batch", write(key));
          await expect(loop.client.prepare("testnet", "none", "batch"), form).rejects.toMatchObject(
            { name: "PrivateMaterialError" },
          );
          expect(text.batch, form).toBe("");
        }
      const all = transcript(loop.messages);
      for (const key of [HEX_PRIVATE_KEY, FVK]) expect(holdsPartOf(all, key)).toBe(false);
    },
  );

  it.each(PUBLIC_DASH_TYPES)(
    "refuses and erases, under the %s type, an IVK wrapped at 88, with or without 0x",
    async (dashType) => {
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "testnet");
      // Lines of 88 and 40 hex: an 88-hex line that does not open as a DER public key is a part.
      for (const batch of [wrapped(IVK, 88), wrapped(`0x${IVK}`, 90)]) {
        loop.type("batch", batch);
        await expect(loop.client.prepare("testnet", "none", "batch")).rejects.toMatchObject({
          name: "PrivateMaterialError",
        });
        expect(text.batch).toBe("");
      }
      expect(holdsPartOf(transcript(loop.messages), IVK)).toBe(false);
    },
  );

  it("refuses and erases, under the Identity type, a labelled FVK wrapped at 150 or 160", async () => {
    const text = { single: "", batch: "" };
    const loop = boundary(text);
    loop.client.selectDashType("identity", "testnet");
    for (const width of [150, 160]) {
      loop.type("batch", wrapped(`orchard-fvk:${FVK}`, width));
      await expect(loop.client.prepare("testnet", "none", "batch")).rejects.toMatchObject({
        name: "PrivateMaterialError",
      });
      expect(text.batch).toBe("");
    }
    expect(holdsPartOf(transcript(loop.messages), FVK)).toBe(false);
  });

  it.each(PUBLIC_DASH_TYPES)(
    "refuses and erases, under the %s type, a WIF with a typo, or a character short or long",
    async (dashType) => {
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "mainnet");
      for (const wif of [WIF_COMPRESSED, WIF_UNCOMPRESSED])
        for (const mistyped of [typo(wif, 20), wif.slice(0, -1), `${wif}a`]) {
          loop.type("single", mistyped);
          await expect(loop.client.prepare("mainnet", "none", "single")).rejects.toMatchObject({
            name: "PrivateMaterialError",
          });
          expect(text.single).toBe("");
        }
      const all = transcript(loop.messages).toLowerCase();
      for (const wif of [WIF_COMPRESSED, WIF_UNCOMPRESSED])
        expect(holdsPartOf(all, wif.toLowerCase())).toBe(false);
    },
  );

  it("refuses the whole batch when its type refuses one line as private material", async () => {
    // A part of a key in groups: the Identity type refuses it as possible key material.
    const text = { single: "", batch: `alice\n${grouped(HEX_PRIVATE_KEY.slice(0, 40), 4)}` };
    const loop = boundary(text);
    loop.client.selectDashType("identity", "mainnet");
    await expect(loop.client.prepare("mainnet", "none", "batch")).rejects.toThrow(
      "A bare hex value of 32 or more digits could be part of a private or viewing key",
    );
    expect(text.batch).toBe("");
  });
});

// Public test secrets in base58: the private key 1 as WIF in the versions of Dash and the testnets
// (Bitcoin's are WIF_COMPRESSED and WIF_UNCOMPRESSED), BIP32's first test vector's master xprv,
// and the Deriver's Solana keypair of the public "abandon … about" phrase.
const BASE58_SECRETS = [
  WIF_COMPRESSED,
  WIF_UNCOMPRESSED,
  "XBHddvWWiMu3nZhhpTXBQWJMmdz5JNKJD85b9fgKAckCT2coW3Y4",
  "91avARGdfge8E4tZfYLoxeJ5sGBdNJQH4kvjJoQFacbgwmaKkrx",
  "cMahea7zqjxrtgAbB7LSGbcQUr1uX1ojuat9jZodMN87JcbXMTcA",
  "xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi",
  "27npWoNE4HfmLeQo1TyWcW7NEA28qnsnDK7kcttDQEWrCWnro83HMJ97rMmpvYYZRwDAvG4KRuB7hTBacvwD7bgi",
];

describe("base58 keys in parts at Load", () => {
  it.each(PUBLIC_DASH_TYPES)(
    "refuses and erases, under the %s type, a WIF, an xprv or a keypair wrapped at every width from 8",
    async (dashType) => {
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "mainnet");
      for (const secret of BASE58_SECRETS)
        for (let width = 8; width < secret.length; width += 1) {
          loop.type("batch", wrapped(secret, width));
          await expect(
            loop.client.prepare("mainnet", "none", "batch"),
            `${width}`,
          ).rejects.toMatchObject({ name: "PrivateMaterialError" });
          expect(text.batch).toBe("");
        }
      const all = transcript(loop.messages);
      for (const secret of BASE58_SECRETS) expect(holdsPartOf(all, secret)).toBe(false);
    },
  );

  it.each(PUBLIC_DASH_TYPES)(
    "refuses and erases, under the %s type, a WIF's halves around another line and a WIF in groups",
    async (dashType) => {
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "mainnet");
      for (const batch of [
        around(WIF_COMPRESSED, "# continued"),
        around(WIF_COMPRESSED, "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5"),
        grouped(BASE58_SECRETS[2] ?? "", 5),
      ]) {
        loop.type("batch", batch);
        await expect(loop.client.prepare("mainnet", "none", "batch")).rejects.toMatchObject({
          name: "PrivateMaterialError",
        });
        expect(text.batch).toBe("");
      }
      expect(holdsPartOf(transcript(loop.messages), WIF_COMPRESSED)).toBe(false);
    },
  );

  it("refuses and erases, under the Solana type, a keypair wrapped at 44 as two addresses", async () => {
    const text = { single: "", batch: "" };
    const loop = boundary(text, [
      accountLookupForm({ id: "solana", label: "Solana" }, SOLANA_RPC_FORM),
    ]);
    loop.client.selectCoin("solana", "mainnet");
    const keypair = BASE58_SECRETS[6] ?? "";
    for (const width of [43, 44]) {
      loop.type("batch", wrapped(keypair, width));
      await expect(loop.client.prepare("mainnet", "none", "batch")).rejects.toMatchObject({
        name: "PrivateMaterialError",
      });
      expect(text.batch).toBe("");
    }
    expect(holdsPartOf(transcript(loop.messages), keypair)).toBe(false);
  });
});

/** Synthetic public values: an address of a 20-byte hash in `version`, or 32 bytes in base58. */
const hashOf = (seed: string): Uint8Array => sha256(new TextEncoder().encode(seed));
const address = (version: number, at: number): string =>
  encodeBase58Check(Uint8Array.from([version, ...hashOf(`${version}:${at}`).subarray(0, 20)]));
const thirtyTwoBytes = (at: number): string => base58.encode(hashOf(`32:${at}`));

describe("lists of base58 values at Load", () => {
  it.each([
    [
      "Dash addresses under Auto detection",
      { dashType: "auto" },
      (at: number) => address(0x4c, at),
    ],
    ["Identity IDs under the Identity type", { dashType: "identity" }, thirtyTwoBytes],
    ["Bitcoin addresses", { coin: "bitcoin" }, (at: number) => address(0x00, at)],
    ["Tron addresses", { coin: "tron" }, (at: number) => address(0x41, at)],
    ["Solana addresses", { coin: "solana" }, thirtyTwoBytes],
  ] as const)("lets a list of 100 %s cross whole", async (_name, route, value) => {
    const lines = Array.from({ length: 100 }, (_, at) => value(at));
    const loop = boundary({ single: "", batch: lines.join("\n") }, [
      BITCOIN_LOOKUP_FORM,
      accountLookupForm({ id: "tron", label: "Tron" }, TRONGRID_FORM),
      accountLookupForm({ id: "solana", label: "Solana" }, SOLANA_RPC_FORM),
    ]);
    if ("coin" in route) loop.client.selectCoin(route.coin, "mainnet");
    else loop.client.selectDashType(route.dashType, "mainnet");
    const { batch } = await loop.client.prepare("mainnet", "none", "batch");
    expect(batch.map(({ kind }) => kind)).toEqual(lines.map(() => "public"));
  });
});

describe("DPNS names in a batch at Load", () => {
  const NAMES = Array.from({ length: 16 }, (_, at) => String(2000 + at));

  it.each(PUBLIC_DASH_TYPES)(
    "refuses, under the %s type, a bare one with the advice to write name.dash, and keeps the rest",
    async (dashType) => {
      const text = { single: "", batch: "1234\nalice\n5678.dash" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "mainnet");
      const { batch } = await loop.client.prepare("mainnet", "none", "batch");
      expect(batch.map(({ kind }) => kind)).toEqual(["refused", "refused", "public"]);
      for (const entry of batch.slice(0, 2))
        expect(entry).toMatchObject({
          privateMaterial: false,
          message: expect.stringContaining("In a batch, write each DPNS name as name.dash."),
        });
      expect(text.batch).not.toBe("");
      for (const name of ["1234", "alice"]) {
        loop.type("single", name);
        expect((await loop.client.prepare("mainnet", "none", "single")).single).toEqual({
          kind: "public",
          value: name,
        });
      }
    },
  );

  it.each(PUBLIC_DASH_TYPES)(
    "lets, under the %s type, sixteen numeric names with .dash cross, and erases them bare with that advice",
    async (dashType) => {
      const text = { single: "", batch: NAMES.map((name) => `${name}.dash`).join("\n") };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "mainnet");
      const { batch } = await loop.client.prepare("mainnet", "none", "batch");
      expect(batch.map(({ kind }) => kind)).toEqual(NAMES.map(() => "public"));
      loop.type("batch", NAMES.join("\n"));
      await expect(loop.client.prepare("mainnet", "none", "batch")).rejects.toThrow(
        "Lines made only of hex digits (0-9 and a-f), consecutive or around single other lines, hold as many digits as a key, as a private or viewing key wrapped over lines would, so they were erased without a network request. Enter a viewing key on one line, and look up other values in smaller batches. In a batch, write each DPNS name as name.dash.",
      );
      expect(text.batch).toBe("");
    },
  );

  it("gives no DPNS advice where the fields are read as another coin's addresses", async () => {
    const text = { single: "", batch: NAMES.join("\n") };
    const loop = boundary(text, [BITCOIN_LOOKUP_FORM]);
    loop.client.selectCoin("bitcoin", "mainnet");
    const failure = await loop.client
      .prepare("mainnet", "none", "batch")
      .catch((cause: Error) => cause);
    expect(failure).toMatchObject({ name: "PrivateMaterialError" });
    expect((failure as Error).message).not.toContain("DPNS");
    expect(text.batch).toBe("");
  });

  it.each(PUBLIC_DASH_TYPES)(
    "keeps, under the %s type, a key's parts of fewer than 32 digits between EVM addresses",
    async (dashType) => {
      const evm = "0x7e5f4552091a69125d5dfcb7b8c2659029395bdf";
      const parts = [
        HEX_PRIVATE_KEY.slice(0, 21),
        HEX_PRIVATE_KEY.slice(21, 42),
        HEX_PRIVATE_KEY.slice(42),
      ];
      const loop = boundary({
        single: "",
        batch: [parts[0], evm, parts[1], evm.toUpperCase().replace("0X", "0x"), parts[2]].join(
          "\n",
        ),
      });
      loop.client.selectDashType(dashType, "mainnet");
      const { batch } = await loop.client.prepare("mainnet", "none", "batch");
      expect(batch.map(({ kind }) => kind)).toEqual([
        "refused",
        "public",
        "refused",
        "public",
        "refused",
      ]);
      expect(holdsPartOf(transcript(loop.messages), HEX_PRIVATE_KEY)).toBe(false);
    },
  );
});

describe("lists that hold no key", () => {
  const EVM = "0x7e5f4552091a69125d5dfcb7b8c2659029395bdf";
  const EVM_CHECKSUM = "0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf";
  const HASH160 = "751e76e8199196d454941c45d1b3a323f1433bd6";
  const COMPRESSED = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";

  it("refuses only the mistyped address of an Ethereum batch, and keeps the list", async () => {
    const text = { single: "", batch: [EVM, EVM_CHECKSUM, EVM.slice(0, -1)].join("\n") };
    const loop = boundary(text, [evmLookupForm("ethereum")]);
    loop.client.selectCoin("ethereum", "mainnet");
    const { batch } = await loop.client.prepare("mainnet", "none", "batch");
    expect(batch.map(({ kind }) => kind)).toEqual(["public", "public", "refused"]);
    expect(batch[2]).toMatchObject({ privateMaterial: false });
    expect(text.batch).not.toBe("");
  });

  it.each([
    ["a public key and a short name", [COMPRESSED], "ada"],
    ["two HASH160s and a short name", [HASH160, HASH160.toUpperCase()], "cafe"],
  ])("lets an Identity batch of %s cross whole, the name as name.dash", async (_, keys, name) => {
    const loop = boundary({ single: "", batch: [...keys, name].join("\n") });
    loop.client.selectDashType("identity", "mainnet");
    // The screen passes the list; the batch's Identity check refuses the bare hex name alone.
    const bare = await loop.client.prepare("mainnet", "none", "batch");
    expect(bare.batch.map(({ kind }) => kind)).toEqual([...keys.map(() => "public"), "refused"]);
    loop.type("batch", [...keys, `${name}.dash`].join("\n"));
    const { batch } = await loop.client.prepare("mainnet", "none", "batch");
    expect(batch.map(({ kind }) => kind)).toEqual([...keys, name].map(() => "public"));
  });

  it("keeps an IVK and lets a short name beside it cross under Auto detection", async () => {
    const loop = boundary({ single: "", batch: `${IVK}\ndeb.dash` });
    loop.client.selectDashType("auto", "testnet");
    const { batch } = await loop.client.prepare("testnet", "none", "batch");
    expect(batch.map(({ kind }) => kind)).toEqual(["orchard", "public"]);
  });
});

describe("the keys of the lookup before", () => {
  it.each([
    ["its screen refuses private material", "single", WIF_COMPRESSED],
    [
      "it is over the batch limit",
      "batch",
      Array.from({ length: 101 }, (_, at) => `name-${at}`).join("\n"),
    ],
  ] as const)(
    "stops a scan still running and drops its key when the next lookup is refused because %s",
    async (_reason, scope, value) => {
      const { loop, resume } = heldBoundary();
      loop.client.selectDashType("auto", "testnet");
      loop.type("single", FVK);
      await loop.client.prepare("testnet", "detected", "single");
      const progress = view();
      let failure: unknown;
      loop.client.scanSingle("testnet", progress).catch((cause: unknown) => (failure = cause));
      await vi.waitFor(() => expect(progress.updateTiming).toHaveBeenCalled());
      loop.type(scope, value);
      await expect(loop.client.prepare("testnet", "none", scope)).rejects.toThrow();
      expect(opened[0]!.hex).toBe("");
      resume();
      await vi.waitFor(() => expect(failure).toMatchObject({ name: "AbortError" }));
    },
  );
});

describe("one scan per key", () => {
  it("refuses a second scan of the key that a scan uses", async () => {
    const { loop, resume } = heldBoundary();
    loop.client.selectDashType("auto", "testnet");
    loop.type("single", FVK);
    await loop.client.prepare("testnet", "detected", "single");
    const progress = view();
    const first = loop.client.scanSingle("testnet", progress);
    await vi.waitFor(() => expect(progress.updateTiming).toHaveBeenCalled());
    await expect(loop.client.scanSingle("testnet", view())).rejects.toThrow(
      "Another scan is using this Orchard viewing key.",
    );
    resume();
    await expect(first).resolves.toBeUndefined();
  });

  it("leaves a batch's keys to its own scan when a released single scan ends meanwhile", async () => {
    // Each turn a scan yields waits until the test resumes it.
    const turns: Array<() => void> = [];
    const loop = boundary(
      { single: "", batch: "" },
      [],
      () => new Promise<void>((resolve) => turns.push(resolve)),
    );
    const drain = async (done: () => boolean): Promise<void> => {
      for (let step = 0; step < 100 && !done(); step += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1));
        for (const turn of turns.splice(0)) turn();
      }
    };
    loop.client.selectDashType("auto", "testnet");
    loop.type("single", FVK);
    await loop.client.prepare("testnet", "detected", "single");
    let single: unknown;
    loop.client.scanSingle("testnet", view()).catch((cause: unknown) => (single = cause));
    await vi.waitFor(() => expect(turns).toHaveLength(1));
    const singleTurn = turns.shift()!;
    loop.client.release();
    loop.client.selectDashType("orchard", "testnet");
    loop.type("batch", FVK.toUpperCase());
    await loop.client.prepare("testnet", "automatic", "batch");
    let batch: unknown;
    void loop.client
      .scanBatch("testnet", true, view(), () => {})
      .then((outcome) => {
        batch = outcome;
      });
    await vi.waitFor(() => expect(turns).toHaveLength(1));
    // The released single scan resumes in the middle of the batch scan, and stops.
    singleTurn();
    await drain(() => batch !== undefined && single !== undefined);
    expect(single).toMatchObject({ name: "AbortError" });
    expect(batch).toMatchObject({ snapshots: [expect.anything()] });
    expect(opened[1]!.hex).toBe("");
    // The batch scan ended with its keys: a scan without a prepare scans no dropped key.
    await expect(loop.client.scanBatch("testnet", true, view(), () => {})).rejects.toThrow(
      "No Orchard viewing key was prepared.",
    );
  });
});
