import { afterEach, expect, it, vi } from "vitest";

// The tests replace the engine's classes, so the package's WebAssembly is never compiled; the
// import only needs a value.
vi.mock("@ckd/recovery-mhfe-wasm/runtime/mhfe.wasm", () => ({ default: new Uint8Array() }));
// A build without the Wallet Matcher: its build script gives the MHFE panel no Matcher's search
// (apps/key-derivation/scripts/build-key-derivation-html.mjs), as this stand-in does.
vi.mock("../src/ui/recovery-mhfe-matcher-route-selection.js", () => ({
  mhfeMatcherRoute: undefined,
}));

import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import { MhfeCheckTab } from "../src/ui/recovery-mhfe-check.js";
import { MhfeEngine } from "../src/ui/recovery-mhfe-engine.js";
import { installPage, settle, withPackageValues } from "./fake-mhfe-page.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("offers MHFE's own coins and compares every address inside MHFE in a build without the Matcher", async () => {
  const element = installPage();
  const gate = new RecoveryJobGate();
  gate.setReady(true);
  const engine = new MhfeEngine();
  withPackageValues(engine);
  const check = vi.fn(async () => ({
    matches: false,
    outcome: "does not match",
    path: null,
    withoutPassphrase: false,
    evidence: { builtInCheck: null, otherLengths: [], walletCheck: null },
  }));
  const decrypt = vi.fn();
  engine.repair = (async () => ({
    inspectContainer: async () => ({ reading: "container", wordCount: 24, unreadable: [] }),
  })) as never;
  engine.client = (async () => ({
    readContainer: async (container: string) => ({
      container,
      suiteId: "SYNTHETIC",
      containerFingerprint: "00000000",
      builtInCheckLengths: [],
      offersWalletCheck: false,
    }),
    check,
    decrypt,
  })) as never;
  engine.passwords = (async () => ({
    review: async () => ({
      profile: "MHFE-PASSWORD-CHECK-1",
      reading: "notThisShape",
      correction: null,
      correctionText: null,
      offersCorrection: false,
      repairsFirst: false,
      repairs: [],
    }),
  })) as never;
  engine.wallet = (async () => ({
    describeAddress: async () => ({
      coins: ["bitcoin"],
      type: null,
      search: "m/44'/0'/…",
      addresses: 2000,
      onlyPath: false,
    }),
  })) as never;
  new MhfeCheckTab({ jobs: gate, writeClipboard: async () => undefined } as never, engine);
  element("#mhfe-check-container").value = "synthetic container a";
  element("#mhfe-check-password").value = "synthetic password";
  element("#mhfe-check-reference-kind").value = "address";
  element("#mhfe-check-reference-kind").dispatchEvent(new Event("change"));
  await settle();
  // The list holds MHFE's coins, as its address search names them.
  expect(
    element("#mhfe-check-coin").children.map(
      (option) => (option as never as { value: string }).value,
    ),
  ).toEqual(["from-address", "bitcoin"]);
  element("#mhfe-check-coin").value = "bitcoin";
  element("#mhfe-check-address").value = "1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA";
  element("#mhfe-check").click();
  await settle();
  expect(check).toHaveBeenCalledWith(
    expect.objectContaining({
      reference: { address: "1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA", coin: "bitcoin" },
    }),
  );
  expect(decrypt).not.toHaveBeenCalled();
});
