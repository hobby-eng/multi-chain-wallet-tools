import { describe, expect, it } from "vitest";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { injectiveDerivation } from "@ckd/coins/injective/index.js";
import { getCoinAdapter } from "@ckd/coins/registry.js";
import { getRuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";
import { zcashDerivation } from "@ckd/coins/zcash/index.js";
import type { DerivationResult } from "@ckd/core/types.js";
import { field } from "@ckd/core/types.js";
import {
  displayedFields,
  formatSelectedRows,
  inspectSelectedRows,
  iterateSelectedRows,
} from "../src/formatter.js";

const result: DerivationResult = {
  id: "bitcoin-taproot",
  title: "Export fixture",
  networkLabel: "Bitcoin mainnet",
  pathTemplate: "m/86'/0'/0'/0/*",
  basicSummary: [],
  summary: [],
  notices: [],
  rows: [0, 1].map((index) => ({
    index,
    path: `m/86'/0'/0'/0/${index}`,
    title: `Address ${index}`,
    basic: [
      field("address", "Address", `bc1p-address-${index}`),
      field("privateKey", "BIP32 child WIF", `secret-wif-${index}`, true),
    ],
    advanced: [
      field("tapTweak", "TapTweak", `tweak-${index}`),
      field("taprootOutputPrivateKey", "Tweaked output key", `secret-tweaked-${index}`, true),
    ],
  })),
};
const adapter = getCoinAdapter("bitcoin-taproot");

describe("generic export formatter", () => {
  it("limits basic mode to basic fields and reports secret presence", () => {
    const output = formatSelectedRows(
      adapter,
      result,
      new Set([0]),
      "basic",
      "allDisplayed",
      "structured",
    );
    expect(output.valueCount).toBe(2);
    expect(output.containsSecret).toBe(true);
    expect(output.text).toContain("bc1p-address-0");
    expect(output.text).not.toContain("tweak-0");
  });

  it("exports only selected address values in plain mode", () => {
    const output = formatSelectedRows(
      adapter,
      result,
      new Set([1]),
      "advanced",
      "addresses",
      "plain",
    );
    expect(output).toEqual({ text: "bc1p-address-1", containsSecret: false, valueCount: 1 });
  });

  it("exports only role-classified private fields and flags them as secret", () => {
    const output = formatSelectedRows(
      adapter,
      result,
      new Set([0, 1]),
      "advanced",
      "privateKeys",
      "plain",
    );
    expect(output.valueCount).toBe(4);
    expect(output.containsSecret).toBe(true);
    expect(output.text).toBe(
      ["secret-wif-0", "secret-tweaked-0", "secret-wif-1", "secret-tweaked-1"].join("\n"),
    );
  });

  it("creates a rectangular TSV for multi-row exports", () => {
    const output = formatSelectedRows(
      adapter,
      result,
      new Set([0, 1]),
      "advanced",
      "selected",
      "tsv",
    );
    const lines = output.text.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe("Index\tPath\tAddress\tBIP32 child WIF\tTapTweak\tTweaked output key");
    expect(lines[1]?.split("\t")).toHaveLength(6);
    expect(lines[2]?.split("\t")).toHaveLength(6);
  });

  it("neutralises spreadsheet formulas in TSV headers and cells", () => {
    const injected: DerivationResult = {
      ...result,
      rows: [
        {
          index: 0,
          path: "m/86'/0'/0'/0/0",
          title: "Address 0",
          basic: [field("address", "=Address", "=cmd|calc")],
          advanced: [],
        },
      ],
    };
    const tsv = formatSelectedRows(adapter, injected, new Set([0]), "basic", "selected", "tsv");
    const lines = tsv.text.split("\n");
    expect(lines[0]).toBe("Index\tPath\t'=Address");
    expect(lines[1]).toContain("'=cmd|calc");
    // Plain text is not opened by a spreadsheet, so values stay verbatim there.
    const plain = formatSelectedRows(
      adapter,
      injected,
      new Set([0]),
      "basic",
      "addresses",
      "plain",
    );
    expect(plain.text).toBe("=cmd|calc");
  });

  it("keeps field visibility protocol-neutral", () => {
    expect(displayedFields(result.rows[0]!, "basic")).toHaveLength(2);
    expect(displayedFields(result.rows[0]!, "advanced")).toHaveLength(4);
  });
});

describe("generic export formatter of grouped fields and chunks", () => {
  it("flattens grouped key fields while retaining their group labels in structured exports", () => {
    const grouped: DerivationResult = {
      id: "dash-identity",
      title: "Identity fixture",
      networkLabel: "Dash mainnet Platform",
      pathTemplate: "m/9'/5'/5'/0'/0'/identity_index'/key_id'",
      basicSummary: [],
      summary: [],
      notices: [],
      rows: [
        {
          index: 0,
          path: "m/9'/5'/5'/0'/0'/0'",
          title: "Identity candidate #0",
          basic: [],
          advanced: [field("identityId", "Identity ID", "Not available until registration")],
          groups: [
            {
              key: "key0",
              title: "Key 0 · MASTER AUTHENTICATION",
              basic: [
                field("key0PublicKey", "Compressed public key", "master-public"),
                field("key0PrivateKeyWif", "Private key (Dash WIF)", "master-private", true),
              ],
              advanced: [field("key0Path", "DIP13 derivation path", "m/9'/5'/5'/0'/0'/0'/0'")],
            },
            {
              key: "key1",
              title: "Key 1 · CRITICAL AUTHENTICATION",
              basic: [
                field("key1PublicKey", "Compressed public key", "critical-public"),
                field("key1PrivateKeyWif", "Private key (Dash WIF)", "critical-private", true),
              ],
              advanced: [field("key1Path", "DIP13 derivation path", "m/9'/5'/5'/0'/0'/0'/1'")],
            },
          ],
        },
      ],
    };
    const identityAdapter = getCoinAdapter("dash-identity");

    expect(displayedFields(grouped.rows[0]!, "basic")).toHaveLength(4);
    const publicKeys = formatSelectedRows(
      identityAdapter,
      grouped,
      new Set([0]),
      "basic",
      "publicKeys",
      "plain",
    );
    expect(publicKeys.text).toBe("master-public\ncritical-public");

    const structured = formatSelectedRows(
      identityAdapter,
      grouped,
      new Set([0]),
      "advanced",
      "allDisplayed",
      "structured",
    );
    expect(structured.text).toContain(
      "Key 0 · MASTER AUTHENTICATION · Compressed public key: master-public",
    );
    expect(structured.text).toContain(
      "Key 1 · CRITICAL AUTHENTICATION · DIP13 derivation path: m/9'/5'/5'/0'/0'/0'/1'",
    );
    expect(structured.containsSecret).toBe(true);
  });

  it("streams the exact same bytes in bounded row-sized chunks", () => {
    const selected = new Set([0, 1]);
    const expected = formatSelectedRows(
      adapter,
      result,
      selected,
      "advanced",
      "selected",
      "structured",
    );
    const chunks = [
      ...iterateSelectedRows(adapter, result, selected, "advanced", "selected", "structured"),
    ];
    expect(chunks.join("")).toBe(expected.text);
    expect(chunks.length).toBeGreaterThan(1);
    expect(Math.max(...chunks.map((chunk) => chunk.length))).toBeLessThan(expected.text.length);
    expect(inspectSelectedRows(adapter, result, selected, "advanced", "selected")).toEqual({
      containsSecret: true,
      valueCount: 8,
      rowCount: 2,
    });
  });
});

describe("the TSV export of Zcash shielded rows, some without a Sapling receiver", () => {
  const saplingAdapter = getCoinAdapter("zcash-shielded");
  // "abandon … about", account 0: index 2 has no Sapling receiver (zcash-shielded.test.ts).
  const seed = mnemonicToSeed(
    "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
    "",
  );
  const derive = zcashDerivation("zcash-shielded");

  /** The TSV lines of every row from `start`, in `mode`. */
  function tsv(start: number, mode: "basic" | "advanced", action: "allDisplayed" | "addresses") {
    if (derive === undefined) throw new Error("Zcash's shielded variant is not derived.");
    const rows = derive({
      seed: seed.slice(),
      network: "mainnet",
      account: 0,
      branch: 0,
      start,
      count: 2,
    });
    const all = new Set(rows.rows.map(({ index }) => index));
    return formatSelectedRows(saplingAdapter, rows, all, mode, action, "tsv").text.split("\n");
  }

  it.each(["basic", "advanced"] as const)(
    "has the same header in %s mode when the first row has no Sapling receiver, each column once",
    (mode) => {
      const [fromTwo, fromZero] = [
        tsv(2, mode, "allDisplayed")[0],
        tsv(0, mode, "allDisplayed")[0],
      ];
      expect(fromTwo).toBe(fromZero);
      const labels = fromTwo?.split("\t") ?? [];
      expect(new Set(labels).size).toBe(labels.length);
    },
  );

  it("writes an Orchard-only row and the next row's forms under their columns", () => {
    const lines = tsv(2, "basic", "allDisplayed");
    expect(lines[0]).toBe(
      "Index\tPath\tUnified address (Orchard and Sapling)\tUnified address (Orchard only)\tSapling address",
    );
    expect(lines).toHaveLength(3);
    const [none, first] = [lines[1]?.split("\t"), lines[2]?.split("\t")];
    expect([none?.[0], none?.[2], none?.[3]?.slice(0, 2), none?.[4]]).toEqual(["2", "", "u1", ""]);
    expect(first?.[4]).toBe(
      "zs1c2wlrsejawrdxcmz4sn84ms5myyhs59ez9dpjfjh5rf674hkpwfqgj8qy95q6euj6p82w33psvr",
    );
  });

  it("keeps each Advanced column on its own field, with empty Sapling cells for an Orchard-only index", () => {
    const [header, none, first] = tsv(2, "advanced", "allDisplayed");
    expect(header?.split("\t")).toEqual([
      "Index",
      "Path",
      "Unified address (Orchard and Sapling)",
      "Unified address (Orchard only)",
      "Sapling address",
      "Derivation path",
      "Unified address (Orchard, Sapling and transparent)",
      "Its transparent receiver (t1, m/44'/133'/0'/0/j)",
      "Diversifier index j",
      "Sapling diversifier d (hex)",
    ]);
    const cells = none?.split("\t") ?? [];
    expect([...cells.slice(0, 3), ...cells.slice(4)]).toEqual([
      "2",
      "m/32'/133'/0' · diversifier index 2",
      "",
      "",
      "m/32'/133'/0' · diversifier index 2",
      "",
      "",
      "2",
      "",
    ]);
    expect(first?.split("\t")[7]).toBe("t1M4FWL2VYmWy5qEuPUHrhEEcxsdkZ79xYn");
  });

  it("exports one address kind per column in the addresses TSV", () => {
    const [header, ...rows] = tsv(2, "advanced", "addresses");
    expect(header?.split("\t")).toEqual([
      "Index",
      "Path",
      "Unified address (Orchard and Sapling)",
      "Unified address (Orchard only)",
      "Sapling address",
      "Unified address (Orchard, Sapling and transparent)",
      "Its transparent receiver (t1, m/44'/133'/0'/0/j)",
    ]);
    expect(rows.map((row) => row.split("\t")[0])).toEqual(["2", "3"]);
  });
});

describe("the addresses export of an Injective account", () => {
  // "abandon … about" at m/44'/60'/0'/0/0: Injective's startup vector, and Ethereum's first address.
  const seed = mnemonicToSeed(
    "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
    "",
  );
  const INJ = "inj1npvwllfr9dqr8erajqqr6s0vxnk2ak55re90dz";
  const EVM = "0x9858EfFD232B4033E47d90003D41EC34EcaEda94";

  /** The cells of the addresses TSV of the first row of the type `id`, labelled as the page labels it. */
  function addressCells(id: string, mode: "basic" | "advanced"): string[][] {
    const derive = injectiveDerivation("injective");
    if (derive === undefined) throw new Error("Injective is not derived.");
    const adapter = getCoinAdapter(id);
    const rows = derive({
      seed: seed.slice(),
      network: "mainnet",
      account: 0,
      branch: 0,
      start: 0,
      count: 1,
    });
    adapter.token?.label(rows);
    const { text } = formatSelectedRows(adapter, rows, new Set([0]), mode, "addresses", "tsv");
    return text.split("\n").map((line) => line.split("\t"));
  }

  it("holds the inj1 address and the 0x form of the account wherever the row shows both", () => {
    const both = [
      ["Index", "Path", "Address", "EVM address (EIP-55)"],
      ["0", "m/44'/60'/0'/0/0", INJ, EVM],
    ];
    expect(addressCells("injective", "advanced")).toEqual(both);
    // USDC on Injective shows the 0x form in Basic mode, so its Basic export holds it too.
    expect(addressCells("usdc.injective.injective", "basic")).toEqual(both);
    expect(addressCells("injective", "basic")).toEqual([
      ["Index", "Path", "Address"],
      ["0", "m/44'/60'/0'/0/0", INJ],
    ]);
  });
});

// Copy addresses takes every payment address that the rows show: the other wallet contracts of a
// TON key, which are other destinations, and the older forms of a Bitcoin Cash or Litecoin address,
// which are the same one (AUD-044-API001). Simple mode adds none of the fields it hides.
describe("the addresses export of a row with several payment addresses", () => {
  const seed = mnemonicToSeed(
    "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
    "",
  );
  const TON = ["Address (v4R2)", "Address (W5)", "Address (v3R2)"];

  it.each([
    ["ton-ledger", "ton-ledger", TON],
    ["ton-trust", "ton-trust", TON],
    // The Telegram wallet's key opens with W5, the contract that wallet deploys.
    ["ton", "ton", ["Address (W5)", "Address (v4R2)", "Address (v3R2)"]],
    ["usdt.ton.ton-ledger", "ton-ledger", TON],
    ["bitcoin-cash", "bitcoin-cash", ["Address", "Legacy address (base58)"]],
    [
      "litecoin-nested-segwit",
      "litecoin-nested-segwit",
      ["Address", "Same address in the old 3… form"],
    ],
  ])("holds each one that %s shows, by its own label", async (id, host, labels) => {
    const adapter = getCoinAdapter(id);
    const rows = await getRuntimeCoinAdapter(host).derive({
      seed: seed.slice(),
      network: "mainnet",
      account: 0,
      branch: 0,
      start: 0,
      count: 1,
    });
    adapter.token?.label(rows);
    const shown = displayedFields(rows.rows[0]!, "advanced").filter(({ label }) =>
      labels.includes(label),
    );
    expect(shown.map(({ label }) => label)).toEqual(labels);
    const copied = (mode: "basic" | "advanced", format: "plain" | "structured") =>
      formatSelectedRows(adapter, rows, new Set([0]), mode, "addresses", format).text.split("\n");
    expect(copied("advanced", "plain")).toEqual(shown.map(({ value }) => value));
    expect(copied("advanced", "structured").slice(2)).toEqual(
      shown.map(({ label, value }) => `${label}: ${value}`),
    );
    expect(copied("basic", "plain")).toEqual([shown[0]!.value]);
  });
});
