// A public-key run of several keys whose scans end differently, and one that needs many lookups.
import { PUBLIC_KEY, publicHarness, result, settle, snapshot } from "./controller-fixture.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RecoveryWatchOnlyInput } from "../src/types.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const LABELS = ["watch-1-dash", "watch-2-dash", "watch-3-dash"];

/** A run of three Dash keys, of which the scan of `failing` throws, ended and exported. */
async function run(failing: string | undefined) {
  vi.stubGlobal("window", { addEventListener: vi.fn() });
  const h = publicHarness(async (coin, input: RecoveryWatchOnlyInput, config) => {
    if (input.id === failing) throw new Error("Synthetic provider failure.");
    return {
      ...result(),
      inputId: input.id,
      label: input.label,
      coinId: coin,
      network: config.network,
      warnings: [`Own warning of ${input.id}.`],
      sections: [
        {
          id: "core" as const,
          title: "Dash Core · L1",
          description: "fixture",
          state: "complete" as const,
          metrics: [],
          findings: [],
          scanned: 1,
          source: "fixture",
          proof: "fixture",
        },
      ],
    };
  });
  vi.mocked(h.view.readInputs).mockImplementation(() => ({
    ...snapshot(),
    coinId: "dash",
    sourceMode: "public",
    watchOnlyKeys: [PUBLIC_KEY, PUBLIC_KEY, PUBLIC_KEY].join("\n"),
    requestConcurrency: "3",
  }));
  h.controller.start();
  await settle();
  const ended = h.runEnd();
  h.controls.startButton.click();
  await ended;
  const exported: string[] = [];
  for (const button of ["exportJsonButton", "exportCsvButton", "exportXlsxButton"] as const) {
    h.controls[button].click();
    await settle();
    exported.push(String(h.requestRecoveryExport.mock.calls.at(-1)?.[0]));
  }
  const [json, csv] = exported;
  if (json === undefined || csv === undefined) throw new Error("The run exported no report.");
  const { results } = JSON.parse(json) as {
    results: {
      inputId: string;
      warnings: string[];
      sections: { state: string; warning?: string }[];
    }[];
  };
  return { ...h, results, csv };
}

describe("a public-key batch with a key whose scan fails (AUD-047-API002)", () => {
  it.each(LABELS)(
    "keeps %s in its place with the reason, and the others whole",
    async (failing) => {
      const h = await run(failing);
      expect(h.scanKey).toHaveBeenCalledTimes(3);
      expect(h.results.map(({ inputId }) => inputId)).toEqual(LABELS);
      for (const { inputId, sections, warnings } of h.results) {
        if (inputId === failing) {
          expect(sections[0]).toMatchObject({ state: "failed" });
          expect(sections[0]?.warning).toContain("Synthetic provider failure.");
        } else {
          // Another key's failure is no warning of this one.
          expect(warnings).toEqual([`Own warning of ${inputId}.`]);
        }
      }
      for (const line of [1, 2, 3]) expect(h.csv).toContain(`"Public key #${line} · dash"`);
      expect(h.view.setStatus).toHaveBeenCalledWith(
        "Public-key scan incomplete: 1 of 3 coin scans incomplete. Each report names what it left open, and all remain exportable.",
      );
      expect(h.view.showError).toHaveBeenCalledWith(
        expect.stringContaining("Synthetic provider failure."),
      );
    },
  );

  it("reports a complete run as before", async () => {
    const h = await run(undefined);
    expect(h.results.map(({ inputId }) => inputId)).toEqual(LABELS);
    expect(h.view.showError).not.toHaveBeenCalled();
    expect(h.view.setStatus).toHaveBeenCalledWith(
      "Public-key scan complete. Review the results by coin and export the public report.",
    );
  });
});

describe("a public-key scan above the large-scan limit (AUD-047-UI010)", () => {
  it("asks no provider until the warning is confirmed", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    const at = h.adapters.findIndex(({ id }) => id === "dash");
    h.adapters[at] = { ...h.adapters[at]!, minimumWatchOnlyLookups: () => 1_001 };
    const confirmed = (largeScanConfirmed: boolean) =>
      vi.mocked(h.view.readInputs).mockImplementation(() => ({
        ...snapshot(),
        coinId: "dash",
        sourceMode: "public",
        watchOnlyKeys: PUBLIC_KEY,
        largeScanConfirmed,
      }));
    confirmed(false);
    h.controller.start();
    await settle();
    h.recoveryNetworkApi.mockClear();
    h.controls.startButton.click();
    await settle();
    expect(h.scanKey).not.toHaveBeenCalled();
    expect(h.recoveryNetworkApi).not.toHaveBeenCalled();
    expect(h.view.showError).toHaveBeenCalledWith(
      "This scan needs at least 1,001 provider lookups. Confirm the warning above the Start button first.",
    );
    confirmed(true);
    const ended = h.runEnd();
    h.controls.startButton.click();
    await ended;
    expect(h.scanKey).toHaveBeenCalledOnce();
  });
});
