import { describe, expect, it } from "vitest";
import { queryPlatformIdentityHistory } from "@ckd/dash-network/platform-identity-history.js";
import { PlatformIdentityHistoryFixture } from "../../../test/support/platform-identity-history-fixture.js";
import { ActivityViewerFixture } from "../../../test/support/activity-viewer-fixture.js";
import {
  createViewerExport,
  createViewerWorkbookExport,
  type ViewerSingleExportState,
} from "../src/export.js";
import { csvRecords, workbookRecords } from "./export-test-support.js";

async function stateWithWarnings(
  kind: "unknown-total" | "display-limit",
): Promise<Extract<ViewerSingleExportState, { mode: "identity" }>> {
  const fixture = new PlatformIdentityHistoryFixture();
  if (kind === "unknown-total") fixture.tokenTotal = null;
  else {
    fixture.info.totalDocuments = 2;
    fixture.collections.set("documents", [{ identifier: "doc-one" }, { identifier: "doc-two" }]);
  }
  const state = await identityState(fixture, 1);
  expect(state.histories[0]!.history!.historyWarnings).toHaveLength(1);
  return state;
}

/** An Identity export state whose history the production reader took from `fixture`'s answers. */
async function identityState(
  fixture: PlatformIdentityHistoryFixture,
  limit: number,
): Promise<Extract<ViewerSingleExportState, { mode: "identity" }>> {
  const history = await queryPlatformIdentityHistory(
    fixture.identifier,
    "mainnet",
    limit,
    undefined,
    fixture.fetch,
  );
  return {
    mode: "identity",
    network: "mainnet",
    snapshot: {
      kind: "identity",
      network: "mainnet",
      inputKind: "identity-id",
      inputLabel: "Base58 Identity ID",
      lookupValue: fixture.identifier,
      publicKeyHashHex: null,
      resolvedDpnsName: null,
      resolvedDpnsDocumentId: null,
      resolvedRegistrationTransactionHash: null,
      requests: 1,
      identities: [
        {
          identifier: fixture.identifier,
          identifierHex: "00".repeat(31) + "01",
          balanceCredits: 50n,
          revision: 1n,
          nonce: null,
          dpnsNames: [],
          publicKeys: [],
        },
      ],
      proofs: [],
    },
    histories: [{ identifier: fixture.identifier, history, error: null }],
  };
}

const generatedAt = new Date("2026-09-01T00:00:00.000Z");

describe("Identity export qualifications", () => {
  it("retains qualifications and a failed neighbor in a mixed batch", async () => {
    const state = await stateWithWarnings("unknown-total");
    const warning = state.histories[0]!.history!.historyWarnings![0]!;
    const batch = {
      batch: true as const,
      mode: "mixed" as const,
      network: "mainnet" as const,
      items: [{ id: "query-1", line: 1, label: "1 · IDENTITY · synthetic", state }],
      errors: [
        {
          id: "query-2",
          line: 2,
          label: "2 · CORE · invalid input",
          message: "Lookup failed.",
          mode: "core" as const,
        },
      ],
    };
    const json = createViewerExport(batch, "json", generatedAt).text;
    expect(JSON.parse(json)).toMatchObject({
      data: {
        batch: { succeeded: 1, failed: 1 },
        results: [{ data: { identities: [{ history: { historyWarnings: [warning] } }] } }],
        errors: [{ message: "Lookup failed." }],
      },
    });
    const csv = csvRecords(createViewerExport(batch, "csv", generatedAt).text);
    expect(csv.find((row) => row.record_type === "identity")!.metadata).toContain(warning);
    expect(csv.find((row) => row.record_type === "error")!.status).toBe("failed");
    const workbook = await createViewerWorkbookExport(batch, generatedAt);
    expect((await workbookRecords(workbook.blob, 1))[0]!.history_warnings).toContain(warning);
    expect(
      (await workbookRecords(workbook.blob, 2)).find((row) => row.record_type === "identity")!
        .metadata,
    ).toContain(warning);
    expect((await workbookRecords(workbook.blob, 3))[0]!.status).toBe("failed");
  });

  it("writes provider-chosen names as text cells that no spreadsheet reads as formulas (R64 M-1)", async () => {
    // Names Platform Explorer may return: a formula behind a NUL, which LibreOffice drops before it
    // reads the cell, and formulas after a ";" or a tab, where a spreadsheet that also splits on
    // those would start a new cell.
    const fixture = new PlatformIdentityHistoryFixture();
    fixture.info.totalDataContracts = 3;
    fixture.tokenTotal = 1;
    fixture.collections.set("dataContracts", [
      { identifier: "contract-one", name: "\u0000=1+1", description: "plain" },
      { identifier: "contract-two", name: "ab;=2+2;", description: "plain" },
      { identifier: "contract-three", name: "cd\t=3+3\t", description: "plain" },
    ]);
    fixture.collections.set("tokens", [
      { identifier: "token-one", localizations: { en: { singularForm: " @SUM(1)" } } },
    ]);
    const text = createViewerExport(await identityState(fixture, 10), "csv", generatedAt).text;
    const lines = text.replace(/^\uFEFF/u, "").split("\r\n");
    const cells = (id: string) => lines.find((line) => line.includes(`"${id}"`))!.split('","');
    expect(cells("contract-one")[13]).toBe("'\u0000=1+1");
    expect(cells("contract-two")[13]).toBe("ab;=2+2;");
    expect(cells("contract-three")[13]).toBe("cd\t=3+3\t");
    expect(cells("token-one")[13]).toBe("' @SUM(1)");
    // Every cell of every record is quoted, so ";" and tabs stay inside their cells.
    for (const line of lines.filter((item) => item !== ""))
      expect(line).toMatch(/^"(?:[^"]|"")*"(?:,"(?:[^"]|"")*")*$/u);
  });

  it("writes provider-chosen names with line breaks on one line, so no row starts with a formula (R65 M-1)", async () => {
    // LibreOffice ends a record at a CR or LF inside a quoted cell when ";" or a tab is the
    // separator, so the text after the break would start a row whose first cell is a formula.
    const names = ["ab\n=1+1;", "cd\r=2+2;", "ij\r\n=5+5;", "kl\n=6+6\t"];
    const fixture = new PlatformIdentityHistoryFixture();
    fixture.info.totalDataContracts = names.length;
    fixture.collections.set(
      "dataContracts",
      names.map((name, index) => ({ identifier: `contract-${index}`, name, description: "plain" })),
    );
    fixture.tokenTotal = 1;
    fixture.collections.set("tokens", [
      { identifier: "token-one", localizations: { en: { singularForm: "mn\n@SUM(1)\t" } } },
    ]);
    const state = await identityState(fixture, 10);
    // The reader admits the names as Platform Explorer sent them; the CSV writer folds the breaks.
    expect(state.histories[0]!.history!.dataContracts.map((item) => item.name)).toEqual(names);
    const text = createViewerExport(state, "csv", generatedAt).text;
    expect(text.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/u);
    const lines = text.replace(/^\uFEFF/u, "").split("\r\n");
    const cells = (id: string) => lines.find((line) => line.includes(`"${id}"`))!.split('","');
    expect(names.map((_, index) => cells(`contract-${index}`)[13])).toEqual([
      "ab =1+1;",
      "cd =2+2;",
      "ij =5+5;",
      "kl =6+6\t",
    ]);
    expect(cells("token-one")[13]).toBe("mn @SUM(1)\t");
  });

  for (const kind of ["unknown-total", "display-limit"] as const) {
    it(`shows the ${kind} qualification beside proof state in the real view`, async () => {
      const state = await stateWithWarnings(kind);
      const fixture = new ActivityViewerFixture();
      fixture.view.renderIdentity(state.snapshot, state.histories);
      expect(fixture.page.querySelector("#viewer-completeness")!.text).toContain(
        state.histories[0]!.history!.historyWarnings![0],
      );
      expect(
        fixture.page
          .querySelector("#viewer-completeness")!
          .classList.contains("viewer-completeness-warning"),
      ).toBe(true);
    });
    it(`retains the ${kind} qualification in JSON`, async () => {
      const state = await stateWithWarnings(kind);
      expect(JSON.parse(createViewerExport(state, "json", generatedAt).text)).toMatchObject({
        data: {
          identities: [
            {
              state: { balanceCredits: "50" },
              history: {
                historyWarnings: state.histories[0]!.history!.historyWarnings,
                historyCoverage: "limited-or-unverified",
              },
            },
          ],
        },
      });
    });
    it(`retains the ${kind} qualification in CSV`, async () => {
      const state = await stateWithWarnings(kind);
      const row = csvRecords(createViewerExport(state, "csv", generatedAt).text).find(
        (item) => item.record_type === "identity",
      )!;
      expect(row.status).toBe("verified");
      expect(row.amount_atomic).toBe("50");
      expect(row.metadata).toContain("history_coverage=limited-or-unverified");
      expect(row.metadata).toContain(state.histories[0]!.history!.historyWarnings![0]);
    });
    it(`retains the ${kind} qualification in XLSX summary and detail without changing proof balance`, async () => {
      const state = await stateWithWarnings(kind);
      const workbook = await createViewerWorkbookExport(state, generatedAt);
      const summary = (await workbookRecords(workbook.blob, 1))[0]!;
      const row = (await workbookRecords(workbook.blob, 2)).find(
        (item) => item.record_type === "identity",
      )!;
      expect(summary.status).toBe("verified");
      expect(summary.balance_atomic).toBe("50");
      expect(summary.history_coverage).toBe("limited-or-unverified");
      expect(summary.history_warnings).toContain(state.histories[0]!.history!.historyWarnings![0]);
      expect(row.metadata).toContain("history_coverage=limited-or-unverified");
      expect(row.metadata).toContain(state.histories[0]!.history!.historyWarnings![0]);
    });
  }
});
