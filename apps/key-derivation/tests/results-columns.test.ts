// The Basic results table's columns come from every row, so that a first row without an address
// (a Zcash Sapling index without one) hides no address; such a row shows its note across them.
// The key tables of a row with key groups put every value under its own field's heading.
// Public test data only: the phrases "abandon … about", "legal winner … yellow", DIP-14's
// "birth kingdom …" and the Android SDK's test phrase.
import { HDKey } from "@scure/bip32";
import { describe, expect, it } from "vitest";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import {
  paymentAddressField,
  type DerivationResult,
  type DerivedRow,
  type ResultField,
} from "@ckd/core/types.js";
import { zcashDerivation } from "@ckd/coins/zcash/index.js";
import { deriveDashIdentity } from "@ckd/coins/dash/identity.js";
import { deriveDashIdentityFunding } from "@ckd/coins/dash/identity-funding.js";
import { deriveDashMasternode } from "@ckd/coins/dash/masternode.js";
import { deriveMultisigWallet } from "../src/workers/multisig-wallet.js";
import { PassiveQrPage } from "@ckd/test-support/qr-page.js";
import type { RecoveryTestElement } from "./fake-recovery-page.js";
import { renderResults, type ResultsRenderOptions } from "../src/ui/results.js";

const ABANDON_ABOUT =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
/** zcash-android-wallet-sdk's PHRASE (TransparentTest.kt); its index 0 has no Sapling address. */
const ANDROID_PHRASE =
  "deputy visa gentle among clean scout farm drive comfort patch skin salt ranch cool ramp warrior drink narrow normal lunch behind salt deal person";
/** Its Sapling address at j = 1, which the SDK declares as its zAddr. */
const ANDROID_ZS = "zs1yc4sgtfwwzz6xfsy2xsradzr6m4aypgxhfw2vcn3hatrh5ryqsr08sgpemlg39vdh9kfupx20py";

/** The shielded rows of `phrase`, account 0, from diversifier index `start`. */
function sapling(phrase: string, start: number, count: number): DerivationResult {
  const derive = zcashDerivation("zcash-shielded");
  if (derive === undefined) throw new Error("Zcash's Sapling variant is not derived.");
  const seed = mnemonicToSeed(phrase, "");
  try {
    return derive({ seed, network: "mainnet", account: 0, branch: 0, start, count });
  } finally {
    seed.fill(0);
  }
}

/** A synthetic result of these rows. */
function synthetic(rows: DerivedRow[]): DerivationResult {
  const result = { id: "synthetic", title: "Public fixture", networkLabel: "mainnet" };
  return { ...result, pathTemplate: "m/i", basicSummary: [], summary: [], notices: [], rows };
}

/** A row with an address and a second payment form of it. */
function addressRow(index: number): DerivedRow {
  return {
    index,
    path: `m/${index}`,
    title: `Address #${index}`,
    basic: [
      paymentAddressField("address", "Address", `synthetic-address-${index}`),
      paymentAddressField("otherAddress", "Other form", `synthetic-other-${index}`),
    ],
    advanced: [],
  };
}

/** A row of an index without the first form, which has the second alone. */
function otherRow(index: number): DerivedRow {
  return {
    index,
    path: `m/${index}`,
    title: `Address #${index} · other form only`,
    basic: [paymentAddressField("otherAddress", "Other form", `synthetic-other-${index}`)],
    advanced: [],
  };
}

/** The text of a missing value in the Basic table. */
const MISSING = "—";

/** How a test shows a result: its BIP38 values, its window and whether private keys are shown. */
interface Shown {
  encryptedBip38?: ReadonlyMap<number, string>;
  /** Whether the host acts on a selection of rows. */
  selection?: boolean;
  window?: { start: number; size: number };
  revealed?: boolean;
}

/** The rendered list of `result` in `mode`. */
function render(
  result: DerivationResult,
  mode: "basic" | "advanced",
  {
    encryptedBip38 = new Map(),
    window = { start: 0, size: 50 },
    revealed = false,
    selection = true,
  }: Shown = {},
): RecoveryTestElement {
  const page = new PassiveQrPage();
  Object.assign(page, {
    createDocumentFragment: () => page.createElement("fragment"),
    createTextNode: (text: string) => {
      const node = page.createElement("text");
      node.textContent = text;
      return node;
    },
  });
  const [summary, list, notices] = [page.add("summary"), page.add("list"), page.add("notices")];
  const options: ResultsRenderOptions = {
    mode,
    secretsRevealed: revealed,
    windowStart: window.start,
    windowSize: window.size,
    canSignMessage: () => false,
    encryptedBip38,
    onSignMessage() {},
    ...(selection ? { selected: new Set<number>(), onSelectionChange() {} } : {}),
    onWindowChange() {},
  };
  const document = page.asDocument();
  renderResults(
    document.querySelector<HTMLElement>(`#${summary.id}`)!,
    document.querySelector<HTMLElement>(`#${list.id}`)!,
    document.querySelector<HTMLElement>(`#${notices.id}`)!,
    result,
    options,
  );
  return list;
}

/** The table's header texts. */
function headers(list: RecoveryTestElement): string[] {
  return list
    .descendants()
    .filter(({ tagName }) => tagName === "th")
    .map(({ textContent }) => textContent);
}

/** Each body row's cells after Use and Path: their texts and column spans. */
function cells(list: RecoveryTestElement): { text: string; span: number }[][] {
  return list
    .descendants()
    .filter(({ tagName }) => tagName === "tr")
    .slice(1)
    .map((row) =>
      row
        .descendants()
        .filter(({ tagName, parentElement }) => tagName === "td" && parentElement === row)
        .slice(2)
        .map((cell) => ({
          // The value, or the "—" of a missing one or the row's note, without the actions' texts.
          text: cell
            .descendants()
            .filter(
              ({ classList }) => classList.contains("value") || classList.contains("table-empty"),
            )
            .map(({ textContent }) => textContent)
            .join(" "),
          span: Number(Reflect.get(cell, "colSpan") ?? 1),
        })),
    );
}

describe("the Basic results table", () => {
  it("takes its columns from later rows when the first row lacks a field, and marks it missing", () => {
    const list = render(synthetic([otherRow(0), addressRow(1)]), "basic");
    expect(headers(list)).toEqual(["Use", "Path", "Address", "Other form"]);
    const [none, first] = cells(list);
    expect(none?.map(({ text }) => text)).toEqual([MISSING, "synthetic-other-0"]);
    expect(first?.map(({ text }) => text)).toEqual(["synthetic-address-1", "synthetic-other-1"]);
  });

  it("offers no selection where the host has no action for one (AUD-044-UI005)", () => {
    const boxes = (list: RecoveryTestElement) => list.querySelectorAll("[data-select-row]").length;
    const rows = () => synthetic([addressRow(0), addressRow(1)]);
    const grouped = () =>
      synthetic([
        {
          ...addressRow(0),
          groups: [{ key: "cosigner-1", title: "Cosigner 1", basic: [], advanced: [] }],
        },
      ]);
    expect([boxes(render(rows(), "basic")), boxes(render(grouped(), "basic"))]).toEqual([2, 1]);
    const list = render(rows(), "basic", { selection: false });
    expect(headers(list)).toEqual(["Path", "Address", "Other form"]);
    for (const [result, mode] of [
      [rows(), "basic"],
      [rows(), "advanced"],
      [grouped(), "basic"],
      [grouped(), "advanced"],
    ] as const) {
      const plain = render(result, mode, { selection: false });
      expect(boxes(plain)).toBe(0);
      expect(plain.text).not.toContain("Select this result");
    }
  });

  it("keeps the columns of rows that share their fields", () => {
    const list = render(synthetic([addressRow(0), addressRow(1)]), "basic");
    expect(headers(list)).toEqual(["Use", "Path", "Address", "Other form"]);
    expect(cells(list).map((row) => row.map(({ text }) => text))).toEqual([
      ["synthetic-address-0", "synthetic-other-0"],
      ["synthetic-address-1", "synthetic-other-1"],
    ]);
  });

  it("shows the Android SDK phrase's Sapling address at j = 1, and j = 0's Orchard-only address", () => {
    const list = render(sapling(ANDROID_PHRASE, 0, 2), "basic");
    expect(headers(list)).toEqual([
      "Use",
      "Path",
      "Unified address (Orchard and Sapling)",
      "Unified address (Orchard only)",
      "Sapling address",
    ]);
    const [none, first] = cells(list);
    expect(none?.[0]?.text).toBe(MISSING);
    expect(none?.[1]?.text).toMatch(/^u1/u);
    expect(none?.[2]?.text).toBe(MISSING);
    expect(first?.[0]?.text).toMatch(/^u1/u);
    expect(first?.[2]?.text).toBe(ANDROID_ZS);
  });

  it("gives the same columns to rows of abandon … about from an index without Sapling as from 0", () => {
    const fromTwo = render(sapling(ABANDON_ABOUT, 2, 2), "basic");
    expect(headers(fromTwo)).toEqual(headers(render(sapling(ABANDON_ABOUT, 0, 2), "basic")));
    expect(cells(fromTwo)[1]?.[2]?.text).toBe(
      "zs1c2wlrsejawrdxcmz4sn84ms5myyhs59ez9dpjfjh5rf674hkpwfqgj8qy95q6euj6p82w33psvr",
    );
  });
});

describe("the Basic results table's pages", () => {
  const rows = [addressRow(0), addressRow(1), otherRow(2), otherRow(3)];

  it("keep every page's columns when a page holds only rows without the first form", () => {
    const first = render(synthetic(rows), "basic", { window: { start: 0, size: 2 } });
    const second = render(synthetic(rows), "basic", { window: { start: 2, size: 2 } });
    expect(headers(second)).toEqual(headers(first));
    expect(headers(second)).toEqual(["Use", "Path", "Address", "Other form"]);
  });
});

const LEGAL = "legal winner thank year wave sausage worth useful legal winner thank yellow";
const BIRTH = "birth kingdom trash renew flavor utility donkey gasp regular alert pave layer";

/** `derive` over two indexes of `phrase`'s seed, which is wiped afterwards. */
function fromSeed(
  phrase: string,
  derive: (options: Parameters<typeof deriveDashMasternode>[0]) => DerivationResult,
): DerivationResult {
  const seed = mnemonicToSeed(phrase, "");
  try {
    return derive({ seed, network: "mainnet", account: 0, branch: 0, start: 0, count: 2 });
  } finally {
    seed.fill(0);
  }
}

/**
 * A 2-of-3 P2WSH wallet whose first cosigner is the "legal winner" account xpub, so it has no
 * private key, and whose others are recovery phrases with private keys.
 */
function mixedMultisig(): DerivationResult {
  const legal = mnemonicToSeed(LEGAL, "");
  const xpub = HDKey.fromMasterSeed(legal).derive("m/48'/0'/0'/2'").publicExtendedKey;
  legal.fill(0);
  return deriveMultisigWallet([mnemonicToSeed(ABANDON_ABOUT, ""), mnemonicToSeed(BIRTH, "")], {
    schemeId: "bitcoin-p2wsh",
    network: "mainnet",
    required: 2,
    order: "sorted",
    pathId: "bip48-2",
    account: 0,
    branch: 0,
    start: 0,
    count: 2,
    cosigners: [{ key: xpub }, { seed: 0 }, { seed: 1 }],
  });
}

const GROUPED: Record<string, () => DerivationResult> = {
  masternode: () => fromSeed(ABANDON_ABOUT, deriveDashMasternode),
  identity: () => fromSeed(ABANDON_ABOUT, deriveDashIdentity),
  "identity funding": () => fromSeed(ABANDON_ABOUT, deriveDashIdentityFunding),
  "mixed multisig": mixedMultisig,
};

/** The field of `result`'s row `index` with `key`, wherever the row keeps it. */
function rowField(result: DerivationResult, index: number, key: string): ResultField {
  const row = result.rows.find((candidate) => candidate.index === index);
  const field = [
    ...(row?.basic ?? []),
    ...(row?.advanced ?? []),
    ...(row?.groups ?? []).flatMap((group) => [...group.basic, ...group.advanced]),
  ].find((candidate) => candidate.key === key);
  if (field === undefined) throw new Error(`Row ${index} has no field ${key}.`);
  return field;
}

/** The element children of `node`, without its text. */
function elements(node: RecoveryTestElement): RecoveryTestElement[] {
  return node.children.filter((child): child is RecoveryTestElement => typeof child !== "string");
}

/** Each copy button in a table cell: its field, the heading over its cell and its disclosure. */
function tableCells(list: RecoveryTestElement) {
  return list.querySelectorAll("td [data-copy-field]").map((button) => {
    const cell = button.closest("td")!;
    const column = elements(cell.parentElement!).indexOf(cell);
    const head = cell.closest("table")!.querySelector("thead tr")!;
    return {
      row: Number(button.dataset.copyRow),
      key: button.dataset.copyField!,
      heading: elements(head)[column]?.textContent,
      copyDisabled: button.disabled,
      concealed: cell.querySelector(".value")!.classList.contains("secret-value"),
    };
  });
}

/** The number of fields that `result`'s key groups show in Simple mode. */
function groupFieldCount(result: DerivationResult): number {
  return result.rows
    .flatMap((row) => row.groups ?? [])
    .reduce((count, group) => count + group.basic.length, 0);
}

describe("the key tables of a result with key groups", () => {
  it.each(Object.keys(GROUPED))(
    "put every %s value under its own field's heading, concealed until shown",
    (name) => {
      const result = GROUPED[name]!();
      for (const revealed of [false, true]) {
        const cells = tableCells(render(result, "basic", { revealed }));
        expect(cells).toHaveLength(groupFieldCount(result));
        for (const cell of cells) {
          const field = rowField(result, cell.row, cell.key);
          expect({ key: cell.key, heading: cell.heading }).toEqual({
            key: cell.key,
            heading: field.label,
          });
          expect(cell.concealed).toBe(field.secret);
          expect(cell.copyDisabled).toBe(field.secret && !revealed);
          if (field.secret) expect(cell.heading).toMatch(/private|secret/iu);
          else expect(cell.heading).not.toMatch(/private|secret/iu);
        }
      }
    },
  );

  it.each(Object.keys(GROUPED))("label every %s field of an Advanced card itself", (name) => {
    const result = GROUPED[name]!();
    const list = render(result, "advanced", { revealed: true });
    const buttons = list.querySelectorAll(".row [data-copy-field]");
    expect(buttons.length).toBeGreaterThan(groupFieldCount(result));
    for (const button of buttons) {
      const label = button.closest(".row")!.querySelector(".row-label")!.textContent;
      const field = rowField(result, Number(button.dataset.copyRow), button.dataset.copyField!);
      expect(label).toBe(field.label);
    }
  });

  it("give a masternode's owner and voting keys one table, and its BLS and Ed25519 keys their own", () => {
    const list = render(GROUPED.masternode!(), "basic", { revealed: true });
    const card = list.querySelector(".grouped-result-card")!;
    expect(card.querySelectorAll("table").map((table) => headers(table))).toEqual([
      [
        "Key",
        "Address (protx register)",
        "Key ID · HASH160(public key)",
        "Compressed public key",
        "Private key (Dash WIF)",
      ],
      [
        "Key",
        "BLS public key (basic encoding)",
        "BLS public key (legacy encoding)",
        "BLS secret key (32-byte hex)",
      ],
      [
        "Key",
        "Platform node ID",
        "Ed25519 public key (32-byte hex)",
        "Ed25519 private key (32-byte hex)",
      ],
    ]);
  });

  it("leave the private key cell of a cosigner given by its xpub empty", () => {
    const list = render(mixedMultisig(), "basic");
    const table = list.querySelector("table")!;
    expect(headers(table)).toEqual(["Key", "Child public key", "Child private key (WIF)"]);
    const lines = table
      .querySelectorAll("tbody tr")
      .map((line) => elements(line).map((cell) => cell.querySelector(".table-empty")?.textContent));
    expect(lines).toEqual([
      [undefined, undefined, MISSING],
      [undefined, undefined, undefined],
      [undefined, undefined, undefined],
    ]);
  });
});
