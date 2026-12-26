import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import type { PublicReportFileFormat } from "@ckd/export/public-report-format.js";
import {
  PublicActivityReport,
  createPublicActivityExport,
  publicActivityRows,
} from "../src/export-public.js";

const state = {
  coin: "future-coin",
  asset: "UNIT",
  decimals: 8,
  network: "mainnet" as const,
  mode: "batch" as const,
  results: [
    {
      coin: "future-coin",
      address: "=unsafe",
      balanceAtomic: 42n,
      nonce: null,
      blockHeight: 100n,
      history: {
        asset: "UNIT",
        atomicUnit: "unit",
        decimals: 8,
        scope: "lifetime",
        firstReceived: null,
        lastReceived: null,
        firstSpent: null,
        lastSpent: null,
        status: "complete" as const,
        transactionCount: 2,
        pendingTransactionCount: 0,
        totalReceivedAtomic: "50",
        totalSentAtomic: "8",
        totalFeesAtomic: null,
        firstSeen: null,
        lastSeen: null,
        source: "test",
        note: "complete",
      },
    },
  ],
};

describe("public activity export", () => {
  it("exports any adapter coin using the shared schema", async () => {
    expect(publicActivityRows(state)[1]?.slice(0, 3)).toEqual([
      "future-coin",
      "mainnet",
      "=unsafe",
    ]);
    const file = await createPublicActivityExport(state, "csv", new Date("2026-01-02T03:04:05Z"));
    expect(file.filename).toBe("wallet-activity-future-coin-batch-20260102T030405Z.csv");
    const text = await file.blob.text();
    expect(text).toContain("' =unsafe".replace(" ", ""));
    expect(text).toContain("42");
  });

  it.each(["yaml", "", "tsv", null, undefined])(
    "refuses the unsupported format %s with its code instead of writing an XLSX",
    async (format) => {
      // AUD-034-API006.
      await expect(
        createPublicActivityExport(state, format as unknown as PublicReportFileFormat),
      ).rejects.toMatchObject({ code: "export.report.format" });
    },
  );

  it("names the Hedera accounts a lookup found in its column, empty for other coins", async () => {
    const [result] = state.results;
    if (result === undefined) throw new Error("No result.");
    const hedera = {
      ...state,
      coin: "hedera",
      results: [
        {
          ...result,
          coin: "hedera",
          address: "0.0.163372",
          accounts: [
            { id: "0.0.163372", balance: 14285n },
            { id: "0.0.629081", balance: 1n },
          ],
        },
      ],
    };
    const rows = publicActivityRows(hedera);
    const column = rows[0]?.indexOf("account_ids") ?? -1;
    expect(rows[1]?.[column]).toBe("0.0.163372 0.0.629081");
    expect(publicActivityRows(state)[1]?.[column]).toBeNull();
    // The native-asset count and the stake address that counts an address are Cardano's only.
    expect(rows[1]?.slice(-2)).toEqual([null, null]);
    const file = await createPublicActivityExport(hedera, "json", new Date("2026-01-02T03:04:05Z"));
    const json = JSON.parse(await file.blob.text()) as {
      results: { accounts?: { id: string; balance: string }[] }[];
    };
    // Exact integers as text, as every other amount of the export.
    expect(json.results[0]?.accounts).toEqual([
      { id: "0.0.163372", balance: "14285" },
      { id: "0.0.629081", balance: "1" },
    ]);
    const csv = await (await createPublicActivityExport(hedera, "csv")).blob.text();
    // The CSV encoder ends its lines with CRLF.
    expect(
      csv
        .split("\r\n")[0]
        ?.endsWith(
          ',"account_ids","assets","included_in","token_network","token_id","deleted_account_ids"',
        ),
    ).toBe(true);
  });

  it("adds the transaction records as a second CSV table and an XLSX sheet", async () => {
    const [result] = state.results;
    if (result === undefined) throw new Error("No result.");
    const record = {
      hash: "93".repeat(32),
      height: 11_500_000,
      time: "2025-02-19T21:20:00.000Z",
      direction: "self" as const,
      valid: false,
      receivedAtomic: "1000000",
      sentAtomic: "3000000",
      netAtomic: "-2000000",
      feeAtomic: "2000000",
      assetsMoved: 0,
    };
    const cardano = { ...state, coin: "cardano", results: [{ ...result, transactions: [record] }] };
    expect(PublicActivityReport.transactionRows(state)).toBeNull();
    const csv = await (await createPublicActivityExport(cardano, "csv")).blob.text();
    const lines = csv.split("\r\n");
    expect(lines[2]).toBe("");
    // Every cell is quoted (R64 M-1).
    expect(lines[3]).toBe(
      '"coin","network","address","transaction","block_height","time","direction","valid","received_atomic","sent_atomic","net_atomic","fee_atomic","assets_moved"',
    );
    // A negative net stays a number: the formula guard is for text only.
    expect(lines[4]).toBe(
      `"cardano","mainnet","'=unsafe","${record.hash}","11500000","2025-02-19T21:20:00.000Z","self","false","1000000","3000000","-2000000","2000000","0"`,
    );
    const workbook = await (await createPublicActivityExport(cardano, "xlsx")).blob.arrayBuffer();
    const names = new TextDecoder("latin1").decode(workbook);
    expect(names).toContain("xl/worksheets/sheet2.xml");
    const single = await (await createPublicActivityExport(state, "xlsx")).blob.arrayBuffer();
    expect(new TextDecoder("latin1").decode(single)).not.toContain("xl/worksheets/sheet2.xml");
    const json = await (await createPublicActivityExport(cardano, "json")).blob.text();
    expect(JSON.parse(json).results[0].transactions).toEqual([record]);
  });

  it("writes text that reads like an XML escape or an object property as that text in XLSX", async () => {
    // write-excel-file 4.1.1 wrote "_x0041_" as it stands, which Excel reads as an escaped "A", and
    // wrote a cell holding "constructor" as the text of a function.
    const [result] = state.results;
    const tricky = {
      ...state,
      results: [
        { ...result!, address: "_x0041_", history: { ...result!.history, note: "constructor" } },
      ],
    };
    const workbook = await (await createPublicActivityExport(tricky, "xlsx")).blob.arrayBuffer();
    const files = unzipSync(new Uint8Array(workbook));
    const strings = strFromU8(files["xl/sharedStrings.xml"]!);
    // ECMA-376 Part 1, 22.9.2.19 (ST_Xstring): "_x005F_" escapes the underscore of a "_xHHHH_".
    expect(strings).toContain("<t>_x005F_x0041_</t>");
    expect(strings).toContain("<t>constructor</t>");
    expect(strFromU8(files["xl/worksheets/sheet1.xml"]!)).not.toContain("native code");
  });
});
