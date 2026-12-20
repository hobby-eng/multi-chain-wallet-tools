import { describe, expect, it, vi } from "vitest";
import { scanCandidates } from "../../../../../apps/discovery-scanner/src/candidate-scan.ts";
import { CopyFeedback } from "../../../../../packages/shared-ui/src/copy-feedback.ts";
import { CompleteIdPage } from "../../../../../test/support/complete-id-page.js";

describe("AUD-037 Scanner production probes", () => {
  it("does not register an aborted candidate run's phrase in the shared secret guard", async () => {
    const controller = new AbortController();
    controller.abort();
    const sessionSecretGuard = { registerString: vi.fn() };
    const input = {
      id: "candidate-1",
      label: "Candidate 1",
      mnemonic: "synthetic public candidate",
      passphrase: "synthetic passphrase",
    };
    await expect(
      scanCandidates(
        [input],
        [],
        {
          network: "mainnet",
          account: 0,
          scanCore: false,
          scanCustomPath: false,
          includeUsedZeroBalance: false,
        },
        {
          signal: controller.signal,
          networkApi: {},
          onProgress: vi.fn(),
          onFinding: vi.fn(),
          sessionSecretGuard,
        },
        (phrase) => phrase,
        vi.fn(),
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(sessionSecretGuard.registerString).not.toHaveBeenCalled();
  });

  it("suppresses clipboard feedback after its result button has left the page", async () => {
    const page = new CompleteIdPage();
    page.add("copy", "button");
    const document = page.asDocument();
    const button = document.querySelector("#copy");
    const pending = CopyFeedback.after(button, Promise.resolve());
    button.remove();
    await pending;
    expect(document.querySelector("[data-copy-announcer]")?.textContent ?? "").toBe("");
  });
});
