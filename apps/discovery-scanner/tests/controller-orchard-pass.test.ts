// A Discovery Scanner seed batch's shared Orchard pass stops at Cancel before the next phrase's key.
import { controllerDependencies, settle, snapshot, testView } from "./controller-fixture.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assertValidMnemonic as assertBip39Mnemonic } from "@ckd/core/bip39.js";
import type { RecoveryNetworkApi } from "@ckd/network-boundary/protocol.js";
import { DASH_SEED_RECOVERY_ADAPTER } from "../src/coins/dash/seed.js";
import { createDiscoveryScannerController } from "../src/controller.js";

// Counts each Orchard key's derivation and page check of the real engine in a seed batch, keeps
// each derived key to see it wiped, and lets a test press Cancel at one of them (R66 M-1).
const keyWork = vi.hoisted(() => ({
  derived: 0,
  checked: 0,
  keys: [] as Array<{ hex: string }>,
  onDerive: undefined as (() => void) | undefined,
  onCheck: undefined as (() => void) | undefined,
}));
vi.mock("@ckd/coins/dash/shielded.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ckd/coins/dash/shielded.js")>();
  return {
    ...actual,
    deriveDashShielded: (...args: Parameters<typeof actual.deriveDashShielded>) => {
      keyWork.derived += 1;
      keyWork.onDerive?.();
      return actual.deriveDashShielded(...args);
    },
  };
});
vi.mock("@ckd/dash-network/orchard-scanner.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ckd/dash-network/orchard-scanner.js")>();
  return {
    ...actual,
    assertCanonicalViewingKey: (key: Parameters<typeof actual.assertCanonicalViewingKey>[0]) => {
      keyWork.keys.push(key);
      actual.assertCanonicalViewingKey(key);
    },
    scanEncryptedPage: (...args: Parameters<typeof actual.scanEncryptedPage>) => {
      keyWork.checked += 1;
      keyWork.onCheck?.();
      return actual.scanEncryptedPage(...args);
    },
  };
});

describe("a seed batch's shared Orchard pass", () => {
  beforeEach(() => {
    keyWork.derived = keyWork.checked = 0;
    keyWork.keys = [];
    keyWork.onDerive = keyWork.onCheck = undefined;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    ["at its first key derivation", "onDerive", [1, 0]],
    ["at its first page check", "onCheck", [3, 1]],
    ["before it starts", "beforePass", [0, 0]],
  ] as const)(
    "stops at a Cancel %s, before the next phrase's key (R66 M-1)",
    async (_step, hook, work) => {
      vi.stubGlobal("window", { addEventListener: vi.fn() });
      const { view, controls, runEnd } = testView();
      // Three public BIP39 test vectors, with the Orchard pool alone.
      vi.mocked(view.readInputs).mockImplementation(() => ({
        ...snapshot(),
        batchMnemonics: [
          "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
          "legal winner thank year wave sausage worth useful legal winner thank yellow",
          "letter advice cage absurd amount doctor acoustic avoid letter advice cage above",
        ].join("\n"),
        batchPassphrases: "",
        scanCore: false,
        coreReceiveCount: "0",
        coreChangeCount: "0",
        scanShieldedPool: true,
      }));
      if (hook !== "beforePass") keyWork[hook] = () => controls.cancelButton.click();
      // One synthetic all-zero action at pool position 0, at a steady proof height.
      const networkApi = {
        ping: async () => "isolated-network-worker-v1",
        shieldedPage: async (_network: string, start: string) => ({
          notes:
            start === "0"
              ? [
                  {
                    cmx: new Uint8Array(32),
                    nullifier: new Uint8Array(32).fill(1),
                    cvNet: new Uint8Array(32),
                    encryptedNote: new Uint8Array(216),
                  },
                ]
              : [],
          metadata: { height: "10", coreChainLockedHeight: 1, protocolVersion: 1, timeMs: "1" },
        }),
      } as unknown as RecoveryNetworkApi;
      const dependencies = controllerDependencies(undefined, {
        assertValidMnemonic: assertBip39Mnemonic,
        getRecoveryCoin: () => DASH_SEED_RECOVERY_ADAPTER,
        listRecoveryCoins: () => [DASH_SEED_RECOVERY_ADAPTER],
        // The run's own call, after the startup check's, may press Cancel while it starts.
        recoveryNetworkApi: vi.fn(async () => networkApi),
      });
      createDiscoveryScannerController(view, dependencies).start();
      await settle();
      if (hook === "beforePass")
        vi.mocked(dependencies.recoveryNetworkApi).mockImplementationOnce(async () => {
          controls.cancelButton.click();
          return networkApi;
        });
      controls.batchMode.click();
      const ended = runEnd();
      controls.startButton.click();
      await ended;
      expect(view.setStatus).toHaveBeenCalledWith(expect.stringContaining("Scan cancelled"));
      // A pass that no phrase's scan awaits outlives the run by its first turn; it stops there.
      for (let turn = 0; turn < 3; turn += 1) await settle();
      expect([keyWork.derived, keyWork.checked]).toEqual(work);
      expect(keyWork.keys.map((key) => key.hex)).toEqual(Array(work[0]).fill(""));
      expect(view.showError).not.toHaveBeenCalled();
    },
  );
});
