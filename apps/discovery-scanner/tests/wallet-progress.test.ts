// A scan's progress rows name each section as the row's coin names it (AUD-042-UI003).
import "./recovery-scan-fixture.js";
import { describe, expect, it, vi } from "vitest";
import { ACCOUNT_COIN_RECOVERY_ADAPTERS } from "../src/coins/account-coins.js";
import { BITCOIN_RECOVERY_ADAPTER } from "../src/coins/bitcoin/index.js";
import { DASH_RECOVERY_ADAPTER } from "../src/coins/dash/index.js";
import { ETHEREUM_RECOVERY_ADAPTER } from "../src/coins/ethereum/index.js";
import { progressSectionLabel } from "../src/scanner-progress-view.js";
import { WalletProgressTracker } from "../src/wallet-progress.js";
import type { WalletProgressView } from "../src/view.js";

const SOLANA = ACCOUNT_COIN_RECOVERY_ADAPTERS.find(({ id }) => id === "solana")!;

describe("the stages that a scan's progress rows name", () => {
  it("names a coin's own section, where every coin's once read Dash Core · L1", () => {
    expect(progressSectionLabel(BITCOIN_RECOVERY_ADAPTER, "core")).toBe("Bitcoin addresses");
    expect(progressSectionLabel(SOLANA, "core")).toBe("Solana addresses");
    expect(progressSectionLabel(DASH_RECOVERY_ADAPTER, "core")).toBe("Dash Core · L1");
    // Dash names its other sections as its report does.
    expect(progressSectionLabel(DASH_RECOVERY_ADAPTER, "providerCollateral")).toBe(
      "Dash provider collateral/holdings",
    );
    expect(progressSectionLabel(BITCOIN_RECOVERY_ADAPTER, "prepare")).toBe("Preparing locally");
  });

  it("keeps each row's coin through a run of several seeds and coins", () => {
    let shown: ReadonlyMap<string, WalletProgressView> = new Map();
    const tracker = new WalletProgressTracker({
      renderWalletProgress: (rows) => {
        shown = rows;
      },
      setStatus: vi.fn(),
      showProgress: vi.fn(),
    });
    const rows = [
      { id: "seed-1", label: "Seed phrase #1", coin: BITCOIN_RECOVERY_ADAPTER },
      { id: "seed-2", label: "Seed phrase #2", coin: ETHEREUM_RECOVERY_ADAPTER },
      { id: "seed-3", label: "Seed phrase #3", coin: SOLANA },
      { id: "seed-4", label: "Seed phrase #4", coin: DASH_RECOVERY_ADAPTER },
      // A candidate's check of each coin is a row of its own.
      { id: "seed-1-bitcoin", label: "Candidate 1 · Bitcoin", coin: BITCOIN_RECOVERY_ADAPTER },
      { id: "seed-1-dash", label: "Candidate 1 · Dash", coin: DASH_RECOVERY_ADAPTER },
    ];
    tracker.initialize(rows);
    for (const { id } of rows)
      tracker.update({
        inputId: id,
        section: "core",
        message: "checked 20",
        completed: 20,
        total: null,
      });
    expect(
      [...shown.values()].map(({ stage, sections }) => [stage, [...sections.values()]]),
    ).toEqual(
      [
        "Bitcoin addresses",
        "Ethereum addresses",
        "Solana addresses",
        "Dash Core · L1",
        "Bitcoin addresses",
        "Dash Core · L1",
      ].map((title) => [title, [{ title, message: "checked 20" }]]),
    );
  });
});
