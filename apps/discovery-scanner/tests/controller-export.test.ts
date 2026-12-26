// The Discovery Scanner controller's exports: the tripwire before the shell's broker, and broker
// replies that arrive after Clear, after a new scan, or after the vault gave up on them. A wait ends
// with the run or the view call it waits for (controller-fixture.ts).
import {
  controllerDependencies,
  dashCoin,
  deferred,
  result,
  SCAN_COMPLETE,
  settle,
  snapshot,
  testView,
} from "./controller-fixture.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDiscoveryScannerController } from "../src/controller.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import { RECOVERY_EXPORT_LATE_ERROR } from "@ckd/network-boundary/iframe-protocol.js";

describe("Discovery Scanner controller exports", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("blocks a registered mnemonic before export and never calls the shell export broker", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const { view, controls, runEnd } = testView();
    const ordering: string[] = [];
    const originalAssertPublic = SecretEgressGuard.prototype.assertPublic;
    vi.spyOn(SecretEgressGuard.prototype, "assertPublic").mockImplementation(function (
      this: SecretEgressGuard,
      value,
      context,
    ) {
      ordering.push(`tripwire:${context}`);
      originalAssertPublic.call(this, value, context);
    });
    const requestRecoveryExport = vi.fn(
      async (_text: string, _format: "csv" | "json" | "xlsx") => "report.csv",
    );
    const dependencies = controllerDependencies(
      vi.fn(async (input, _config, context) => {
        context.sessionSecretGuard?.registerString("BIP39 mnemonic", input.mnemonic);
        return result();
      }),
      {
        createRecoveryExport: vi.fn((_results, format: "csv" | "json") => {
          ordering.push(`create:${format}`);
          return {
            filename: `report.${format}`,
            mimeType: format === "csv" ? ("text/csv" as const) : ("application/json" as const),
            text: `public heading,alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu`,
          };
        }),
        requestRecoveryExport,
      },
    );

    const controller = createDiscoveryScannerController(view, dependencies);
    controller.start();
    await settle();
    const ended = runEnd();
    controls.startButton.click();
    await ended;
    expect(view.showError).toHaveBeenCalledWith(
      expect.stringContaining("Blocked recovery CSV report export"),
    );

    expect(ordering).toEqual(["create:csv", "tripwire:recovery CSV report export"]);
    const lastRender = vi.mocked(view.renderResults).mock.calls.at(-1);
    expect(lastRender?.[2]).toEqual(new Set());

    controls.exportCsvButton.click();
    await settle();
    expect(requestRecoveryExport).not.toHaveBeenCalled();
    expect(view.showError).toHaveBeenCalledWith(
      "Run and complete a fresh recovery scan before exporting.",
    );
  });

  it("says nothing of an export that the broker answers after Clear (AUD-024-API004)", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const { view, controls, runEnd } = testView();
    const reply = deferred<string>();
    const dependencies = controllerDependencies(
      vi.fn(async () => result()),
      { requestRecoveryExport: vi.fn(() => reply.promise) },
    );
    const controller = createDiscoveryScannerController(view, dependencies);
    controller.start();
    await settle();
    const ended = runEnd();
    controls.startButton.click();
    await ended;
    expect(view.setStatus).toHaveBeenCalledWith(SCAN_COMPLETE);
    controls.exportCsvButton.click();
    await settle();
    expect(dependencies.requestRecoveryExport).toHaveBeenCalledOnce();
    // Clear all (ClearButtons) runs the controller's wipe.
    controller.clear();
    reply.resolve("report.csv");
    await settle();
    expect(view.setStatus).not.toHaveBeenCalledWith(expect.stringMatching(/^Exported/u));
  });

  for (const cleared of [false, true])
    it(`${cleared ? "says nothing of" : "corrects"} an export reported as not completed that the shell saved after all${cleared ? ", after Clear" : ""}`, async () => {
      vi.stubGlobal("window", { addEventListener: vi.fn() });
      const { view, controls, nextCall, runEnd } = testView();
      let savedLate: (filename: string) => void = () => {};
      const dependencies = controllerDependencies(
        vi.fn(async () => result()),
        {
          // The vault gave up on the shell's answer, which then arrives: the file was saved.
          requestRecoveryExport: vi.fn(
            (_text: string, _format: string, late: (filename: string) => void) => {
              savedLate = late;
              return Promise.reject(new Error(RECOVERY_EXPORT_LATE_ERROR));
            },
          ),
        },
      );
      const controller = createDiscoveryScannerController(view, dependencies);
      controller.start();
      await settle();
      const ended = runEnd();
      controls.startButton.click();
      await ended;
      expect(view.setStatus).toHaveBeenCalledWith(SCAN_COMPLETE);
      const refused = nextCall("showError", (message) => message === RECOVERY_EXPORT_LATE_ERROR);
      controls.exportCsvButton.click();
      await refused;
      expect(view.showError).toHaveBeenCalledWith(RECOVERY_EXPORT_LATE_ERROR);
      if (cleared) controller.clear();
      vi.mocked(view.clearError).mockClear();
      savedLate("report.csv");
      const correction =
        "Correction: the export completed after all. Exported report.csv. No recovery phrase or private/viewing/spending key is included.";
      if (cleared) {
        expect(view.clearError).not.toHaveBeenCalled();
        expect(view.setStatus).not.toHaveBeenCalledWith(correction);
      } else {
        expect(view.clearError).toHaveBeenCalledOnce();
        expect(view.setStatus).toHaveBeenLastCalledWith(correction);
      }
    });

  for (const mode of ["seed", "public"] as const) {
    for (const outcome of ["resolve", "reject"] as const) {
      it(`ignores a delayed ${outcome} broker reply after a new normal ${mode} scan`, async () => {
        vi.stubGlobal("window", { addEventListener: vi.fn() });
        const { view, controls, runEnd } = testView();
        let reply!: (value: string) => void;
        let reject!: (cause: Error) => void;
        const broker = new Promise<string>((resolve, fail) => {
          reply = resolve;
          reject = fail;
        });
        const scan = vi.fn(async () => result());
        const adapter = {
          ...dashCoin(scan),
          minimumWatchOnlyLookups: () => 1,
          scanWatchOnly: scan,
        };
        const dependencies = controllerDependencies(scan, {
          createRecoveryExport: (_results: unknown, format: "csv" | "json") => ({
            filename: `report.${format}`,
            mimeType: format === "csv" ? "text/csv" : "application/json",
            text: "public report",
          }),
          getRecoveryCoin: () => adapter,
          listRecoveryCoins: () => [adapter],
          resolveWatchOnlyScanTargets: () => [
            {
              adapter,
              input: {
                id: "public-1",
                label: "Public test address",
                value: "synthetic public input",
              },
            },
          ],
          requestRecoveryExport: vi.fn(() => broker),
        });
        createDiscoveryScannerController(view, dependencies).start();
        await settle();
        let ended = runEnd();
        controls.startButton.click();
        await ended;
        expect(view.setStatus).toHaveBeenCalledWith(SCAN_COMPLETE);
        controls.exportCsvButton.click();
        expect(dependencies.requestRecoveryExport).toHaveBeenCalledOnce();
        vi.mocked(view.readInputs).mockImplementation(() => ({ ...snapshot(), sourceMode: mode }));
        ended = runEnd();
        controls.startButton.click();
        await ended;
        expect(scan).toHaveBeenCalledTimes(2);
        await settle();
        const statusCalls = vi.mocked(view.setStatus).mock.calls.length;
        const errorCalls = vi.mocked(view.showError).mock.calls.length;
        if (outcome === "resolve") reply("old-report.csv");
        else reject(new Error("old broker refusal"));
        await settle();
        expect(view.setStatus).toHaveBeenCalledTimes(statusCalls);
        expect(view.showError).toHaveBeenCalledTimes(errorCalls);
        expect(view.setStatus).not.toHaveBeenCalledWith(expect.stringMatching(/^Exported/u));
      });
    }
  }
});
