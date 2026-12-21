// One 2 DASH note that a wallet sent to itself, as its full key and each one-sided key recover it:
// the full key's totals stay 0 DASH received and sent and 2 DASH self/change, while a one-sided key
// shows the value it sees as a total that may include change, and no external or self/change
// total, in the section and in the CSV (AUD-042-FUN003). Synthetic note views; no key or
// WebAssembly is involved.
import { describe, expect, it } from "vitest";
import { ShieldedActivityLedger } from "@ckd/dash-network/activity.js";
import type { ScannedMatch, ShieldedPage, ViewerKeyKind } from "@ckd/dash-network/types.js";
import { sectionFromLedger } from "../src/coins/dash/shielded-section.js";
import { createRecoveryExport } from "../src/export.js";
import type { RecoverySection, RecoveryWalletResult } from "../src/types.js";

const TWO_DASH = 200_000_000_000n;
const VIEW = {
  value: TWO_DASH,
  addressRaw: "00",
  address: "dash1zsynthetic",
  memoHex: "",
  memo: "",
};

/** The note as a key of `kind` recovers it: both legs with a full key, one leg otherwise. */
function match(kind: ViewerKeyKind): ScannedMatch {
  return {
    position: 0n,
    cmx: "01",
    actionNullifier: "0101",
    ...(kind === "outgoing" ? {} : { incoming: { ...VIEW, noteNullifier: "aa".repeat(32) } }),
    ...(kind === "incoming" ? {} : { outgoing: VIEW }),
  };
}

const PAGE: ShieldedPage = {
  notes: [
    {
      cmx: new Uint8Array(32),
      nullifier: new Uint8Array(32).fill(1),
      cvNet: new Uint8Array(32),
      encryptedNote: new Uint8Array(216),
    },
  ],
  proofHeight: 120n,
  coreChainLockedHeight: 7,
  timeMs: 1n,
  protocolVersion: 11,
};

function section(kind: ViewerKeyKind, complete = true): RecoverySection {
  const ledger = new ShieldedActivityLedger(kind);
  ledger.applyPage(0n, PAGE, [match(kind)]);
  return sectionFromLedger(
    ledger,
    { includeUsedZeroBalance: true, accountPathLabel: "synthetic" },
    { complete, pageCount: 3, terminalPosition: 2048n },
    false,
    () => {},
  );
}

/** The section's metrics that total an amount, by their labels. */
function totals(shown: RecoverySection): Record<string, string> {
  return Object.fromEntries(
    shown.metrics
      .filter(({ label }) => /received|sent|self\/change$|may include change$/iu.test(label))
      .filter(({ label }) => !label.endsWith("notes"))
      .map(({ label, value }) => [label, value]),
  );
}

/** The cells of the CSV row of `shown`, by the header's column names. */
function csvRow(shown: RecoverySection): Record<string, string> {
  const result: RecoveryWalletResult = {
    inputId: "seed-1",
    label: "Seed 1",
    coinId: "dash",
    coinLabel: "Dash",
    network: "testnet",
    startedAt: "",
    completedAt: "",
    overview: [],
    warnings: [],
    sections: [shown],
  };
  const lines = createRecoveryExport([result], "csv").text.trim().split("\r\n");
  const cells = (line: string): string[] =>
    [...line.matchAll(/"((?:[^"]|"")*)"/gu)].map((found) => found[1]!.replaceAll('""', '"'));
  const header = cells(lines[0]!);
  const row = cells(lines[1]!);
  return Object.fromEntries(header.map((name, column) => [name, row[column] ?? ""]));
}

const CSV_TOTALS = [
  "section_lifetime_received_dash",
  "section_lifetime_sent_dash",
  "section_lifetime_self_change_dash",
  "section_visible_received_dash",
  "section_visible_sent_dash",
] as const;

describe("the totals of a note a wallet sent to itself", () => {
  it.each([
    [
      "full",
      {
        "Lifetime received": "0 DASH",
        "Lifetime sent": "0 DASH",
        "Lifetime self/change": "2 DASH",
      },
      ["0", "0", "2", "", ""],
    ],
    ["incoming", { "Received, may include change": "2 DASH" }, ["", "", "", "2", ""]],
    ["outgoing", { "Sent outputs, may include change": "2 DASH" }, ["", "", "", "", "2"]],
  ] as const)("as the %s viewing key sees them", (kind, metrics, csv) => {
    const shown = section(kind);
    expect(totals(shown)).toEqual(metrics);
    const row = csvRow(shown);
    expect(CSV_TOTALS.map((column) => row[column])).toEqual(csv);
  });

  it("keeps a one-sided total unscoped while the scan is partial", () => {
    expect(totals(section("incoming", false))).toEqual({
      "Received, may include change": "2 DASH",
    });
    expect(totals(section("full", false))).toEqual({
      "Observed received": "0 DASH",
      "Observed sent": "0 DASH",
      "Observed self/change": "2 DASH",
    });
  });
});
