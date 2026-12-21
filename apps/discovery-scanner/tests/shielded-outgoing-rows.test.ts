// A complete full-key Orchard scan that recovered an unspent 1 DASH note and a 0.5 DASH output sent
// from the account: the output's row adds a known zero to the balance, so the section, the Dash
// overview, the candidate summary and the exports say 1 DASH whether history rows are shown or
// hidden (AUD-042-FUN001). An incomplete scan, an unknown spend state and a one-sided key keep the
// row's balance unknown. Synthetic note views only; no key or WebAssembly is involved.
import { describe, expect, it } from "vitest";
import { ShieldedActivityLedger } from "@ckd/dash-network/activity.js";
import type { ScannedMatch, ShieldedPage, ViewerKeyKind } from "@ckd/dash-network/types.js";
import { candidateSummary } from "../src/candidate-scan.js";
import { sectionFromLedger } from "../src/coins/dash/shielded-section.js";
import { summarizeDashSections } from "../src/coins/dash/summary.js";
import { createRecoveryExport } from "../src/export.js";
import type { RecoverySection, RecoveryWalletResult } from "../src/types.js";

const ONE_DASH = 100_000_000_000n;

function note(value: bigint, noteNullifier?: string) {
  return {
    value,
    addressRaw: "00",
    address: "dash1zsynthetic",
    memoHex: "",
    memo: "",
    ...(noteNullifier === undefined ? {} : { noteNullifier }),
  };
}

/** Two pool actions whose nullifiers spend no note the ledger holds. */
function page(): ShieldedPage {
  return {
    notes: [1, 2].map((byte) => ({
      cmx: new Uint8Array(32),
      nullifier: new Uint8Array(32).fill(byte),
      cvNet: new Uint8Array(32),
      encryptedNote: new Uint8Array(216),
    })),
    proofHeight: 120n,
    coreChainLockedHeight: 7,
    timeMs: 1n,
    protocolVersion: 11,
  };
}

const RECEIVED: ScannedMatch = {
  position: 0n,
  cmx: "01",
  actionNullifier: "0101",
  incoming: note(ONE_DASH, "aa".repeat(32)),
};
const SENT: ScannedMatch = {
  position: 1n,
  cmx: "02",
  actionNullifier: "0202",
  outgoing: note(ONE_DASH / 2n),
};

/** The wallet result of one Orchard scan by a key of `keyKind` that recovered `matches`. */
function wallet(
  keyKind: ViewerKeyKind,
  matches: ScannedMatch[],
  complete: boolean,
  includeHistory: boolean,
): RecoveryWalletResult {
  const ledger = new ShieldedActivityLedger(keyKind);
  ledger.applyPage(0n, page(), matches);
  const sections: RecoverySection[] = [
    sectionFromLedger(
      ledger,
      { includeUsedZeroBalance: includeHistory, accountPathLabel: "synthetic" },
      { complete, pageCount: 3, terminalPosition: 2048n },
      false,
      () => {},
    ),
  ];
  return {
    inputId: "seed-1",
    label: "Seed 1",
    coinId: "dash",
    coinLabel: "Dash",
    network: "mainnet",
    startedAt: "",
    completedAt: "",
    overview: summarizeDashSections(sections),
    warnings: [],
    sections,
  };
}

/** The value of the overview metric `label`. */
function overview(result: RecoveryWalletResult, label: string): string | undefined {
  return result.overview.find((metric) => metric.label === label)?.value;
}

/** Each exported finding's balance in atomic units, in JSON and in the CSV. */
function exportedBalances(result: RecoveryWalletResult): { json: unknown[]; csv: string[] } {
  const json = JSON.parse(createRecoveryExport([result], "json").text) as {
    results: Array<{ sections: Array<{ findings: Array<{ balanceAtomic: unknown }> }> }>;
  };
  const lines = createRecoveryExport([result], "csv").text.trim().split("\r\n");
  const cells = (line: string): string[] =>
    [...line.matchAll(/"((?:[^"]|"")*)"/gu)].map((match) => match[1]!.replaceAll('""', '"'));
  const column = cells(lines[0]!).indexOf("balance_atomic");
  return {
    json: json.results[0]!.sections[0]!.findings.map(({ balanceAtomic }) => balanceAtomic),
    csv: lines.slice(1).map((line) => cells(line)[column]!),
  };
}

describe("an Orchard output sent from a fully scanned account", () => {
  it.each([false, true])(
    "keeps the known 1 DASH balance with history rows shown = %s",
    (includeHistory) => {
      const result = wallet("full", [RECEIVED, SENT], true, includeHistory);
      const rows = result.sections[0]!.findings.map(({ balanceAtomic, balanceLabel }) => [
        balanceAtomic,
        balanceLabel,
      ]);
      expect(rows).toEqual([
        [ONE_DASH, "1 DASH"],
        ...(includeHistory ? [[0n, "0 DASH · outgoing from this account"]] : []),
      ]);
      expect(overview(result, "Shielded spendable")).toBe("1 DASH");
      expect(overview(result, "Total located value")).toBe("1 DASH");
      expect(result.overview[1]?.label).toBe("Funded resources");
      expect(candidateSummary(result)).toBe("1 funded resource found");
      expect(exportedBalances(result)).toEqual({
        json: ["100000000000", ...(includeHistory ? ["0"] : [])],
        csv: ["100000000000", ...(includeHistory ? ["0"] : [])],
      });
    },
  );

  it.each([
    ["an incomplete full-key scan", wallet("full", [RECEIVED, SENT], false, true), 2],
    [
      "an incoming-only key, which cannot know a spend",
      wallet("incoming", [{ ...RECEIVED, incoming: note(ONE_DASH) }], true, true),
      1,
    ],
    ["an outgoing-only key", wallet("outgoing", [SENT], true, true), 1],
  ] as const)("leaves every row's balance unknown for %s", (_case, result, rows) => {
    expect(result.sections[0]!.findings.map(({ balanceAtomic }) => balanceAtomic)).toEqual(
      Array(rows).fill(null),
    );
    expect(overview(result, "Shielded spendable")).toBe("Unavailable");
    expect(candidateSummary(result)).toMatch(/ · incomplete check$/u);
    expect(exportedBalances(result)).toEqual({
      json: Array(rows).fill(null),
      csv: Array(rows).fill(""),
    });
  });

  it("labels an outgoing-only key's row as having no current balance", () => {
    const [row] = wallet("outgoing", [SENT], true, true).sections[0]!.findings;
    expect(row?.balanceLabel).toBe("Current balance unavailable · outgoing view only");
  });
});
