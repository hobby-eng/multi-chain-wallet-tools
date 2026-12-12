// The Scanner's public report entry point and the owner of a completed scan's staged reports: an
// unsupported format is refused before any report is made (AUD-034-API006), and the staged files
// pass the export tripwire first (AUD-033-ARC002: its parts are runtime-private).
import { describe, expect, it, vi } from "vitest";
import { createRecoveryExport } from "../src/export.js";
import type { RecoveryExportFormat } from "../src/export.js";
import type { RecoveryWalletResult } from "../src/types.js";
import { ValidatedRecoveryExports } from "../src/validated-exports.js";

/** One synthetic public result with one finding; no wallet material. */
const RESULT: RecoveryWalletResult = {
  inputId: "seed-1",
  label: "Seed phrase #1",
  coinId: "future",
  coinLabel: "Future Coin",
  network: "mainnet",
  startedAt: "2026-01-01T00:00:00.000Z",
  completedAt: "2026-01-01T00:00:01.000Z",
  overview: [],
  warnings: [],
  sections: [
    {
      id: "core",
      title: "Addresses",
      description: "",
      state: "complete",
      metrics: [],
      scanned: 1,
      source: "Provider",
      proof: "Validated response",
      findings: [
        {
          id: "1",
          title: "future-address-1",
          subtitle: "",
          balanceAtomic: 42n,
          balanceLabel: "0.00000042 UNIT",
          balanceUnit: { asset: "UNIT", atomicUnit: "atom", decimals: 8 },
          fields: [],
        },
      ],
    },
  ],
};

const DATE = new Date("2026-01-02T03:04:05Z");

describe("Discovery report entry point", () => {
  it.each(["yaml", "", "xlsx", null, undefined])(
    "refuses the unsupported format %s with its code instead of writing a CSV",
    (format) => {
      expect(() =>
        createRecoveryExport([RESULT], format as unknown as RecoveryExportFormat, DATE),
      ).toThrow(expect.objectContaining({ code: "export.report.format" }));
    },
  );

  it("still writes the CSV and the JSON it admits", () => {
    expect(createRecoveryExport([RESULT], "csv", DATE).filename).toBe(
      "wallet-discovery-report-2026-01-02T03-04-05-000Z.csv",
    );
    expect(createRecoveryExport([RESULT], "json", DATE).mimeType).toBe("application/json");
  });
});

describe("staged reports of a completed scan", () => {
  it("stages the CSV and the JSON once each has passed the tripwire, then clears the guard", () => {
    const guard = { assertPublic: vi.fn(), clear: vi.fn() };
    const exports = new ValidatedRecoveryExports(createRecoveryExport, guard);
    exports.stage([RESULT], DATE);
    expect(guard.assertPublic.mock.calls.map(([, context]) => context)).toEqual([
      "recovery CSV report export",
      "recovery JSON report export",
    ]);
    expect(guard.clear).toHaveBeenCalledOnce();
    expect([...exports.formats()]).toEqual(["csv", "json"]);
    // Its projection and its tripwire are runtime-private: no own property holds either.
    expect(Object.keys(exports)).toEqual([]);
  });

  it("keeps no report when the tripwire refuses one", () => {
    const guard = {
      assertPublic: vi.fn((_text: unknown, context: string) => {
        if (context.includes("JSON")) throw new Error("Secret in report.");
      }),
      clear: vi.fn(),
    };
    const exports = new ValidatedRecoveryExports(createRecoveryExport, guard);
    expect(() => exports.stage([RESULT], DATE)).toThrow("Secret in report.");
    expect(exports.formats().size).toBe(0);
    expect(guard.clear).toHaveBeenCalledOnce();
  });
});
