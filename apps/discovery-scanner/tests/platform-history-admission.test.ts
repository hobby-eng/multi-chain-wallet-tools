import { describe, expect, it } from "vitest";
import { bech32m } from "@scure/base";
import { PlatformAddressHistoryAdmission } from "@ckd/dash-network/platform-address-history-admission.js";
import type { PlatformHistorySummaryView } from "@ckd/network-boundary/protocol.js";
import { validatePlatformHistory } from "../src/coins/dash/platform-history.js";

// Public DIP17 addresses already pinned by Discovery's Platform recovery fixtures.
const ADDRESS = "dash1kzjl7qzxy9lar37j8r37z3kvt07epqe20ckxfezw";
const OTHER_ADDRESS = "dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs";
const TESTNET_ADDRESS = bech32m.encode(
  "tdash",
  bech32m.decode(ADDRESS as `${string}1${string}`).words,
);

const history = (resource: string): PlatformHistorySummaryView => ({
  resource,
  balance: "1000",
  transactionCount: 3,
  incomingCount: 2,
  outgoingCount: 1,
  totalReceived: "2500",
  totalSent: "1500",
  totalFees: null,
  firstSeen: null,
  lastSeen: null,
  indexedHeight: 500_001,
});

describe("Discovery Platform history resource admission", () => {
  it("binds isolated address summaries through shared admission and preserves exact totals", () => {
    const admission = new PlatformAddressHistoryAdmission(ADDRESS, "mainnet");
    expect(validatePlatformHistory(history(ADDRESS), admission, 1000n)).toMatchObject({
      transactionCount: 3,
      totalReceived: 2500n,
      totalSent: 1500n,
      indexedHeight: 500_001,
    });
  });

  it.each([
    [OTHER_ADDRESS, /did not match the requested address/u],
    [TESTNET_ADDRESS, /not for mainnet/u],
    ["invalid-address", /Invalid Dash Platform Bech32m/u],
  ] as const)("refuses an address summary for %s", (resource, message) => {
    const admission = new PlatformAddressHistoryAdmission(ADDRESS, "mainnet");
    expect(() => validatePlatformHistory(history(resource), admission, 1000n)).toThrow(message);
  });

  it("retains proof-balance reconciliation after shared resource admission", () => {
    const admission = new PlatformAddressHistoryAdmission(ADDRESS, "mainnet");
    expect(() => validatePlatformHistory(history(ADDRESS), admission, 999n)).toThrow(
      /did not match the proof-verified DAPI balance/u,
    );
  });

  it("retains exact identity-ID binding for identity summaries", () => {
    const identifier = "AAQQBHYeZsnZRVbNFegRSRA8dBRHiiTxN4sgCsaU9VWu";
    expect(validatePlatformHistory(history(identifier), identifier, 1000n).totalReceived).toBe(
      2500n,
    );
    expect(() => validatePlatformHistory(history(ADDRESS), identifier, 1000n)).toThrow(
      /wrong resource/u,
    );
  });

  it("admits dates only in the index's ISO 8601 form (R64 L-2)", () => {
    const identifier = "AAQQBHYeZsnZRVbNFegRSRA8dBRHiiTxN4sgCsaU9VWu";
    const dated = (firstSeen: string, lastSeen: string) => ({
      ...history(identifier),
      firstSeen,
      lastSeen,
    });
    expect(
      validatePlatformHistory(
        dated("2026-02-01T00:00:00.000Z", "2026-02-03T00:00:00+01:00"),
        identifier,
        1000n,
      ),
    ).toMatchObject({
      firstSeen: "2026-02-01T00:00:00.000Z",
      lastSeen: "2026-02-03T00:00:00+01:00",
    });
    // Each of these is read by Date.parse; the first two carry text that would be shown as the date.
    for (const forged of [
      "2026-02-01 (Identity revision: 0 | Note: verified by DashScan)",
      '=HYPERLINK("http://x") 2026-02-01',
      "2026-02-01",
      "Feb 1, 2026",
      "2026-02-01T00:00:00.000Z ",
    ])
      expect(() =>
        validatePlatformHistory(dated(forged, "2026-02-03T00:00:00.000Z"), identifier, 1000n),
      ).toThrow("Isolated Platform history returned an invalid first-seen timestamp.");
  });
});
