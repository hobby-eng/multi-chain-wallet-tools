// The Discovery Scanner controller's runs: its startup and full self-test, Cancel and restart with
// each run's input wiped, candidate passes across coins, the large-scan limit, partial reports, and
// one wallet in the Single box. A wait ends with the run (controller-fixture.ts).
import {
  controllerDependencies,
  deferred,
  minimumSeedLookups,
  PUBLIC_KEY,
  publicHarness,
  result,
  SCAN_COMPLETE,
  settle,
  snapshot,
  testView,
} from "./controller-fixture.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertValidMnemonic as assertBip39Mnemonic } from "@ckd/core/bip39.js";
import { createDiscoveryScannerController } from "../src/controller.js";
import { scanCandidates } from "../src/candidate-scan.js";
import type { RecoverySeedInput, RecoveryWalletResult } from "../src/types.js";
import { resultRows } from "@ckd/test-support/full-self-test-page.js";

/**
 * The dependencies of a candidate pass over `coins`, whose seed scan of each coin is `scan`; an
 * invalid phrase is one `assertValidMnemonic` refuses.
 */
function candidateDependencies(
  coins: readonly string[],
  scan: (id: string) => (input: RecoverySeedInput) => Promise<RecoveryWalletResult>,
  assertValidMnemonic: (text: string) => string = (text) => text,
) {
  return controllerDependencies(undefined, {
    scanCandidates,
    assertValidMnemonic,
    getRecoveryCoin: (id: string) => ({
      id,
      label: id,
      networks: ["mainnet"],
      minimumSeedLookups: minimumSeedLookups(id),
      scan: scan(id),
    }),
    listRecoveryCoins: () => coins.map((id) => ({ id })),
    createRecoveryExport: (_results: RecoveryWalletResult[], format: string) => ({
      filename: `report.${format}`,
      mimeType: "text/csv",
      text: "public report",
    }),
    runRecoverySelfTest: async () => ({ checks: [], durationMs: 1 }),
    describeUnknownError: String,
  });
}

describe("Discovery Scanner controller", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("routes automatic Batch through selected coins and keeps invalid candidates in the public report", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const { view, controls, runEnd } = testView();
    const state = {
      ...snapshot(),
      automaticCandidates: true,
      candidateCoinIds: ["bitcoin", "dash"],
      batchMnemonics: "invalid phrase\nvalid candidate",
      batchPassphrases: "\noptional password",
    };
    vi.mocked(view.readInputs).mockImplementation(() => ({ ...state }));
    const calls: string[] = [];
    const dependencies = candidateDependencies(
      ["bitcoin", "dash"],
      (id) => async (input) => {
        calls.push(`${input.id}:${input.mnemonic}:${input.passphrase}`);
        return { ...result(), inputId: input.id, label: input.label, coinId: id, coinLabel: id };
      },
      (text) => {
        if (text === "invalid phrase") throw new Error(text);
        return text;
      },
    );
    createDiscoveryScannerController(view, dependencies).start();
    await settle();
    controls.batchMode.click();
    const ended = runEnd();
    controls.startButton.click();
    await ended;
    expect(view.setStatus).toHaveBeenCalledWith(expect.stringContaining("Candidate pass finished"));
    expect(calls).toEqual([
      "candidate-2-bitcoin:valid candidate:optional password",
      "candidate-2-dash:valid candidate:optional password",
    ]);
    const lastRender = vi.mocked(view.renderResults).mock.calls.at(-1)!;
    const reports = lastRender[0];
    expect(lastRender[1]).toBe("bitcoin");
    lastRender[3]("dash");
    expect(vi.mocked(view.renderResults).mock.calls.at(-1)![1]).toBe("dash");
    expect(reports).toHaveLength(3);
    expect(reports[0]!.coinId).toBe("input");
    expect(JSON.stringify(reports)).not.toContain("invalid phrase");
    expect(view.showError).not.toHaveBeenCalled();
  });

  it("gates startup, resets reveal state on mode changes, and registers listeners once", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const { view, controls, runEnd } = testView();
    const selfTest = deferred<{ checks: string[]; durationMs: number }>();
    const scan = vi.fn(async () => result());
    const runRecoverySelfTest = vi.fn(() => selfTest.promise);
    const dependencies = controllerDependencies(scan, { runRecoverySelfTest });

    const controller = createDiscoveryScannerController(view, dependencies);
    controller.start();
    controller.start();
    controls.startButton.click();
    expect(scan).not.toHaveBeenCalled();
    expect(view.showError).toHaveBeenCalledWith(
      expect.stringContaining("self-test has not passed"),
    );

    controls.revealButton.click();
    controls.batchMode.click();
    expect(view.setMode).toHaveBeenLastCalledWith("batch");
    expect(view.setRevealed).toHaveBeenLastCalledWith(false);

    selfTest.resolve({ checks: ["fixture"], durationMs: 1 });
    await settle();
    controls.singleMode.click();
    const ended = runEnd();
    controls.startButton.click();
    await ended;
    expect(scan).toHaveBeenCalledOnce();
    expect(runRecoverySelfTest).toHaveBeenCalledOnce();
  });

  it("runs the startup checks again as its full self-test, and a failure closes scanning", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const { view, passport, controls } = testView();
    // The results table is drawn through the page's document.
    vi.stubGlobal("document", passport.document);
    const scan = vi.fn(async () => result());
    const rerun = deferred<{ checks: string[]; durationMs: number }>();
    const runRecoverySelfTest = vi
      .fn()
      .mockResolvedValueOnce({ checks: ["BIP39"], durationMs: 1 })
      .mockReturnValueOnce(rerun.promise)
      .mockRejectedValueOnce(new Error("Cryptographic self-test failed: BIP39."));
    const dependencies = controllerDependencies(scan, { runRecoverySelfTest });
    createDiscoveryScannerController(view, dependencies).start();
    await settle();
    const { button, status, summary, result: table } = passport.elements;
    expect(button.disabled).toBe(false);

    button.click();
    await settle();
    expect(summary.textContent).toBe("Full: running…");
    // While it runs, it cannot run twice and no scan starts.
    expect(button.disabled).toBe(true);
    expect(view.setRunning).toHaveBeenLastCalledWith(false, false, false);
    controls.startButton.click();
    expect(scan).not.toHaveBeenCalled();
    rerun.resolve({ checks: ["BIP39"], durationMs: 1 });
    await settle();
    expect(status.textContent).toMatch(/^Every check passed: 2 checks in \d+ ms$/u);
    expect(resultRows(table).map(([check]) => check)).toEqual([
      "✓ BIP39",
      "✓ Isolated Network Worker RPC boundary",
    ]);
    expect(button.disabled).toBe(false);
    expect(view.setRunning).toHaveBeenLastCalledWith(false, true, false);

    // A second run that fails closes scanning, as a failed startup does.
    button.click();
    await settle();
    expect(status.textContent).toBe("Failed: BIP39");
    expect(view.showSelfTestFailed).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Cryptographic self-test failed: BIP39." }),
      false,
    );
    expect(button.disabled).toBe(true);
    expect(view.setRunning).toHaveBeenLastCalledWith(false, false, false);
    controls.startButton.click();
    expect(scan).not.toHaveBeenCalled();
    expect(view.showError).toHaveBeenLastCalledWith(
      expect.stringContaining("self-test has not passed"),
    );
  });

  it("cancels and restarts scans while clearing each run input on cancel, failure, and success", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const { view, controls, runEnd } = testView();
    const capturedInputs: Array<{ mnemonic: string; passphrase: string }> = [];
    const firstScanStarted = deferred<void>();
    let call = 0;
    const scan = vi.fn(async (input, _config, context) => {
      capturedInputs.push(input);
      call += 1;
      if (call === 1) {
        firstScanStarted.resolve();
        await new Promise<never>((_resolve, reject) => {
          context.signal.addEventListener("abort", () =>
            reject(new DOMException("cancelled", "AbortError")),
          );
        });
      }
      if (call === 2) throw new Error("fixture scan failure");
      return result();
    });
    createDiscoveryScannerController(view, controllerDependencies(scan)).start();
    await settle();
    const wiped = expect.objectContaining({ mnemonic: "", passphrase: "" });

    let ended = runEnd();
    controls.startButton.click();
    await firstScanStarted.promise;
    expect(scan).toHaveBeenCalledTimes(1);
    controls.cancelButton.click();
    await ended;
    expect(capturedInputs[0]).toEqual(wiped);

    ended = runEnd();
    controls.startButton.click();
    await ended;
    expect(scan).toHaveBeenCalledTimes(2);
    expect(capturedInputs[1]).toEqual(wiped);
    expect(view.showError).toHaveBeenCalledWith("fixture scan failure");

    ended = runEnd();
    controls.startButton.click();
    await ended;
    expect(scan).toHaveBeenCalledTimes(3);
    expect(capturedInputs[2]).toEqual(wiped);
    expect(view.setStatus).toHaveBeenCalledWith(SCAN_COMPLETE);
  });

  it("is waited for to its end when a scan outlasts a second, as on a busy machine (AUD-038-BLD002)", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const { view, controls, runEnd } = testView();
    // Longer than the one-second deadline of vi.waitFor, which these tests waited with before.
    const SLOW_SCAN_MS = 1_100;
    const scan = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, SLOW_SCAN_MS));
      return result();
    });
    createDiscoveryScannerController(view, controllerDependencies(scan)).start();
    await settle();
    const ended = runEnd();
    controls.startButton.click();
    await ended;
    expect(scan).toHaveBeenCalledOnce();
    expect(view.setStatus).toHaveBeenCalledWith(SCAN_COMPLETE);
  });

  it("keeps a candidate coin's found balance on Cancel before its history and marks it stopped", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const { view, controls, runEnd } = testView();
    const state = {
      ...snapshot(),
      automaticCandidates: true,
      candidateCoinIds: ["bitcoin"],
      batchMnemonics: "valid candidate",
      batchPassphrases: "",
    };
    vi.mocked(view.readInputs).mockImplementation(() => ({ ...state }));
    const dependencies = candidateDependencies(["bitcoin"], (id) => async (input) => {
      // Discovery has finished when Cancel comes: only the finding's history is left.
      controls.cancelButton.click();
      return {
        ...result(),
        inputId: input.id,
        label: input.label,
        coinId: id,
        coinLabel: id,
        sections: [
          {
            id: "core",
            title: "Addresses",
            description: "",
            state: "complete",
            balanceAvailable: true,
            metrics: [],
            findings: [
              {
                id: "funded",
                title: "1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH",
                subtitle: "",
                balanceAtomic: 1n,
                balanceLabel: "0.00000001 BTC",
                fields: [],
              },
            ],
            scanned: 1,
            source: "",
            proof: "",
          },
        ],
      };
    });
    createDiscoveryScannerController(view, dependencies).start();
    await settle();
    controls.batchMode.click();
    const ended = runEnd();
    controls.startButton.click();
    await ended;
    expect(view.setStatus).toHaveBeenCalledWith(expect.stringContaining("Candidate scan stopped"));
    const reports = vi.mocked(view.renderResults).mock.calls.at(-1)![0];
    const bitcoin = reports.find(({ coinId }) => coinId === "bitcoin");
    expect(bitcoin?.sections[0]?.findings[0]?.balanceAtomic).toBe(1n);
    const progress = vi.mocked(view.renderWalletProgress).mock.calls.at(-1)![0];
    expect(progress.get("candidate-1-bitcoin")).toMatchObject({
      state: "failed",
      stage: "Stopped",
    });
  });

  it("refuses a seed scan above the large-scan limit until the warning is confirmed", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    // 30,000 receive addresses in each of four Bitcoin families: 1,200 lookups for one phrase.
    const large = { ...snapshot(), coinId: "bitcoin", coreReceiveCount: "30000" };
    vi.mocked(h.view.readInputs).mockImplementation(() => ({ ...large }));
    h.controller.start();
    await settle();
    h.controls.startButton.click();
    await settle();
    expect(h.scanSeed).not.toHaveBeenCalled();
    expect(h.view.showError).toHaveBeenCalledWith(
      expect.stringContaining("at least 1,204 provider lookups"),
    );
    vi.mocked(h.view.readInputs).mockImplementation(() => ({
      ...large,
      largeScanConfirmed: true,
    }));
    const ended = h.runEnd();
    h.controls.startButton.click();
    await ended;
    expect(h.scanSeed).toHaveBeenCalledOnce();
  });

  it("applies the same limit to automatic candidate batches", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    const phrase = snapshot().singleMnemonic;
    // 200 phrases x 8 Bitcoin lookups at the default 100 + 100 addresses per family.
    vi.mocked(h.view.readInputs).mockImplementation(() => ({
      ...snapshot(),
      automaticCandidates: true,
      candidateCoinIds: ["bitcoin"],
      coreReceiveCount: "100",
      coreChangeCount: "100",
      batchMnemonics: Array.from({ length: 200 }, () => phrase).join("\n"),
    }));
    h.controller.start();
    await settle();
    h.controls.batchMode.click();
    h.controls.startButton.click();
    await settle();
    expect(h.scanSeed).not.toHaveBeenCalled();
    expect(h.view.showError).toHaveBeenCalledWith(
      expect.stringContaining("at least 1,600 provider lookups"),
    );
  });

  it("counts no lookup for a ticked coin that the network does not have (AUD-047-UI011)", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    const at = h.adapters.findIndex(({ id }) => id === "bitcoin");
    h.adapters[at] = { ...h.adapters[at]!, networks: ["mainnet"] };
    // The batch above, 1,600 lookups on mainnet, asks no provider about Bitcoin on testnet.
    vi.mocked(h.view.readInputs).mockImplementation(() => ({
      ...snapshot(),
      network: "testnet",
      automaticCandidates: true,
      candidateCoinIds: ["bitcoin"],
      coreReceiveCount: "100",
      coreChangeCount: "100",
      batchMnemonics: Array.from({ length: 200 }, () => snapshot().singleMnemonic).join("\n"),
    }));
    h.controller.start();
    await settle();
    h.controls.batchMode.click();
    const ended = h.runEnd();
    h.controls.startButton.click();
    await ended;
    expect(h.scanSeed).not.toHaveBeenCalled();
    expect(h.view.showError).not.toHaveBeenCalledWith(expect.stringContaining("provider lookups"));
  });
});

for (const sourceMode of ["seed", "public"] as const)
  it(`reports a partial ${sourceMode} scan as incomplete and keeps its public report exportable`, async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const partial = {
      ...result(),
      sections: [
        {
          id: "shielded" as const,
          title: "Orchard",
          description: "fixture",
          state: "partial" as const,
          balanceAvailable: false,
          metrics: [],
          findings: [],
          scanned: 1n,
          source: "fixture",
          proof: "prefix",
          warning: "Incomplete stream",
        },
      ],
    };
    const h = publicHarness(async () => partial);
    h.scanSeed.mockResolvedValue(partial);
    vi.mocked(h.view.readInputs).mockReturnValue({
      ...snapshot(),
      sourceMode,
      watchOnlyKeys: PUBLIC_KEY,
    });
    h.controller.start();
    await settle();
    const ended = h.runEnd();
    h.controls.startButton.click();
    await ended;
    expect(h.view.setStatus).toHaveBeenCalledWith(expect.stringMatching(/scan incomplete/iu));
    h.controls.exportJsonButton.click();
    await settle();
    expect(h.requestRecoveryExport).toHaveBeenCalledOnce();
    const exported = JSON.parse(h.requestRecoveryExport.mock.calls[0]![0]);
    expect(exported.results[0].sections[0].state).toBe("partial");
    expect(exported.results[0].warnings.join(" ")).toMatch(/incomplete/u);
    vi.unstubAllGlobals();
  });

describe("one wallet in the Single box on both seed routes (AUD-039-FUN003)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  // The public BIP39 example phrase with its published passphrase, as a person may paste it.
  const phrase = `${"abandon ".repeat(11)}about`;
  const forms = {
    "a leading blank line": `\n${phrase}`,
    "a leading Windows line end": `\r\n${phrase}`,
    "a phrase wrapped over two lines": phrase.replace("abandon about", "abandon\nabout"),
  };
  for (const automaticCandidates of [false, true])
    for (const [form, singleMnemonic] of Object.entries(forms))
      it(`scans ${form} as one wallet with its passphrase ${automaticCandidates ? "across coins" : "on one coin"}`, async () => {
        vi.stubGlobal("window", { addEventListener: vi.fn() });
        const h = publicHarness();
        h.assertValidMnemonic.mockImplementation(assertBip39Mnemonic);
        const seen: string[][] = [];
        h.scanSeed.mockImplementation(async (input: RecoverySeedInput) => {
          seen.push([input.mnemonic, input.passphrase]);
          return { ...result(), inputId: input.id, label: input.label };
        });
        vi.mocked(h.view.readInputs).mockImplementation(() => ({
          ...snapshot(),
          coinId: "bitcoin",
          // One phrase needs 604 Bitcoin lookups here; two would pass the large-scan limit.
          coreReceiveCount: "15000",
          singleMnemonic,
          singlePassphrase: "TREZOR",
          ...(automaticCandidates ? { automaticCandidates, candidateCoinIds: ["bitcoin"] } : {}),
        }));
        h.controller.start();
        await settle();
        const ended = h.runEnd();
        h.controls.startButton.click();
        await ended;
        expect(h.scanSeed).toHaveBeenCalledOnce();
        await settle();
        expect(seen).toEqual([[phrase, "TREZOR"]]);
        expect(h.view.showError).not.toHaveBeenCalled();
      });
});
