import writeExcelFile, { type SheetData } from "write-excel-file/universal";
import { encodeCsv, type CsvValue } from "@ckd/export/csv.js";
import type { PublicDataNetwork } from "@ckd/public-data-providers/types.js";
import type { AddressResult } from "./external-activity.js";
import { exactJson, fileStamp } from "./export-common.js";
import {
  PublicReportFormat,
  type PublicReportFileFormat,
} from "@ckd/export/public-report-format.js";

/** Normalized public address activity; decimals interpret the asset's atomic monetary units. */
export interface PublicActivityExport {
  coin: string;
  asset: string;
  decimals: number;
  network: PublicDataNetwork;
  mode: "single" | "batch";
  results: readonly AddressResult[];
}

/** `rows` as a sheet with a bold header; exact integers as text, which a sheet keeps exact. */
function sheetData(rows: readonly (readonly CsvValue[])[]): SheetData {
  return rows.map((row, index) =>
    row.map((value) => ({
      value: typeof value === "bigint" ? value.toString() : (value ?? ""),
      ...(index === 0 ? { fontWeight: "bold" as const } : {}),
    })),
  );
}

/** Serializes adapter-independent public address history to admitted report formats. */
export class PublicActivityReport {
  /** Returns normalized public record columns without converting atomic amounts to floats. */
  static rows(state: PublicActivityExport): (string | number | null)[][] {
    return [
      [
        "coin",
        "network",
        "address",
        "asset",
        "decimals",
        "balance_atomic",
        "nonce",
        "block_height",
        "history_status",
        "transactions",
        "pending_transactions",
        "received_atomic",
        "sent_atomic",
        "fees_atomic",
        "first_seen",
        "last_seen",
        "source",
        "note",
        "account_ids",
        "assets",
        "included_in",
        "token_network",
        "token_id",
        "deleted_account_ids",
      ],
      ...state.results.map((result) => [
        state.coin,
        state.network,
        result.address,
        state.asset,
        // A stablecoin's network writes it with its own places (decimals of its result).
        result.decimals ?? state.decimals,
        result.balanceAtomic?.toString() ?? null,
        result.nonce?.toString() ?? null,
        result.blockHeight?.toString() ?? null,
        result.history.status,
        result.history.transactionCount,
        result.history.pendingTransactionCount,
        result.history.totalReceivedAtomic,
        result.history.totalSentAtomic,
        result.history.totalFeesAtomic,
        result.history.firstSeen,
        result.history.lastSeen,
        result.history.source,
        result.history.note,
        // The accounts a Hedera lookup found, by number; null where the coin has none apart from
        // the address.
        result.accounts?.map(({ id }) => id).join(" ") ?? null,
        // The count of native assets held, where the coin has them (Cardano); each unit with its
        // exact quantity is in the JSON's assets.
        result.assetCount ?? null,
        // The value whose lookup counts this row's balance and totals too (a Cardano address's
        // stake address): a row whose included_in is another row's address is in that row's sums,
        // as the screen counts it, and is left out of a total (0.1.5 Viewer review L-2).
        result.includedIn ?? null,
        // A stablecoin's result: its network, and its contract, mint, issuer or token ID there.
        result.token?.network ?? null,
        result.token?.id ?? null,
        // The deleted accounts a Hedera lookup found: a live and a deleted read of one account
        // disagree, and the screen then shows no sum (AUD-048-FUN015).
        result.deletedAccounts?.join(" ") ?? null,
      ]),
    ];
  }

  /**
   * The transaction records of the results that have them (Cardano's addresses), each as the
   * looked-up address saw it; null when no result has any. Amounts stay exact integers, the net a
   * signed one.
   */
  static transactionRows(state: PublicActivityExport): CsvValue[][] | null {
    const rows = state.results.flatMap(({ address, transactions = [] }) =>
      transactions.map((transaction): CsvValue[] => [
        state.coin,
        state.network,
        address,
        transaction.hash,
        transaction.height,
        transaction.time,
        transaction.direction,
        transaction.valid,
        BigInt(transaction.receivedAtomic),
        BigInt(transaction.sentAtomic),
        BigInt(transaction.netAtomic),
        transaction.feeAtomic === null ? null : BigInt(transaction.feeAtomic),
        transaction.assetsMoved,
      ]),
    );
    if (rows.length === 0) return null;
    const header = [
      "coin",
      "network",
      "address",
      "transaction",
      "block_height",
      "time",
      "direction",
      "valid",
      "received_atomic",
      "sent_atomic",
      "net_atomic",
      "fee_atomic",
      "assets_moved",
    ];
    return [header, ...rows];
  }

  /** Creates a local file; unsupported format choices never select a fallback branch. */
  static async create(
    state: PublicActivityExport,
    format: PublicReportFileFormat,
    date = new Date(),
  ) {
    PublicReportFormat.file(format);
    const filename = `wallet-activity-${state.coin}-${state.mode}-${fileStamp(date)}.${format}`;
    if (format === "json")
      return {
        filename,
        blob: new Blob(
          [
            JSON.stringify(
              { schemaVersion: 1, generatedAt: date.toISOString(), ...state },
              exactJson,
              2,
            ),
          ],
          {
            type: "application/json",
          },
        ),
      };
    const rows = PublicActivityReport.rows(state);
    const transactions = PublicActivityReport.transactionRows(state);
    if (format === "csv") {
      // The transaction records follow the addresses' as a second table, after an empty line.
      const text = encodeCsv(transactions === null ? rows : [...rows, [], ...transactions]);
      return { filename, blob: new Blob([text], { type: "text/csv;charset=utf-8" }) };
    }
    const sheets = [{ data: sheetData(rows), sheet: "Addresses", stickyRowsCount: 1 }];
    if (transactions !== null)
      sheets.push({ data: sheetData(transactions), sheet: "Transactions", stickyRowsCount: 1 });
    const blob = await writeExcelFile(sheets).toBlob();
    return { filename, blob };
  }
}

/** Compatibility entry point for normalized public report records. */
export function publicActivityRows(state: PublicActivityExport): (string | number | null)[][] {
  return PublicActivityReport.rows(state);
}

/** Compatibility entry point for public address activity files. */
export function createPublicActivityExport(
  state: PublicActivityExport,
  format: PublicReportFileFormat,
  date = new Date(),
) {
  return PublicActivityReport.create(state, format, date);
}
