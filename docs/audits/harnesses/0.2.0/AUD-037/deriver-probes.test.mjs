import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { deriveMultisigWallet } from "../../../../../apps/key-derivation/src/workers/multisig-wallet.ts";
import { clearDerivationResult } from "../../../../../packages/crypto-core/src/secrets.ts";
import { startDerivationWorker } from "../../../../../apps/key-derivation/src/workers/worker-runtime.ts";
import {
  decode_codex32_seed,
  initSync,
} from "../../../../../packages/recovery-codex32-wasm/generated/recovery_codex32_wasm.js";

const options = (overrides) => ({
  schemeId: "bitcoin-p2wsh",
  network: "mainnet",
  required: 2,
  order: "sorted",
  pathId: "bip48-2",
  account: 0,
  branch: 0,
  start: 0,
  count: 1,
  cosigners: [{ seed: 0 }, { seed: 1 }],
  ...overrides,
});
function expectMultisigRefusal(choice) {
  let result;
  let refused = false;
  try {
    result = deriveMultisigWallet(
      [new Uint8Array(64).fill(0x11), new Uint8Array(64).fill(0x22)],
      options(choice),
    );
  } catch {
    refused = true;
  } finally {
    if (result !== undefined) clearDerivationResult(result);
  }
  expect(refused).toBe(true);
}
function findBytes(haystack, needle) {
  outer: for (let offset = 0; offset <= haystack.length - needle.length; offset += 1) {
    for (let index = 0; index < needle.length; index += 1)
      if (haystack[offset + index] !== needle[index]) continue outer;
    return offset;
  }
  return -1;
}

describe("AUD-037 Deriver production probes", () => {
  it("rejects an unknown multisig key order before derivation", () => {
    expectMultisigRefusal({ order: "unexpected-order" });
  });

  it("rejects a multisig branch outside receive and change", () => {
    expectMultisigRefusal({ branch: 2 });
  });

  it("rejects an unknown worker request type without calling derive", async () => {
    let listener;
    const messages = [];
    vi.stubGlobal("self", {
      addEventListener: (_type, callback) => {
        listener = callback;
      },
      postMessage: (message) => messages.push(message),
    });
    const derive = vi.fn(async () => ({
      basicSummary: [],
      advancedSummary: [],
      summary: [],
      rows: [],
    }));
    try {
      startDerivationWorker({
        getRuntimeCoinAdapter: () => ({ derive }),
        runDerivationSelfTest: vi.fn(),
      });
      const seed = new Uint8Array(64).fill(7);
      listener({
        data: {
          id: 42,
          type: "not-a-request",
          adapterId: "synthetic",
          input: { seed, network: "mainnet", account: 0, branch: 0, start: 0, count: 1 },
        },
      });
      await vi.waitFor(() => expect(messages.some(({ id }) => id === 42)).toBe(true));
      expect(derive).not.toHaveBeenCalled();
      expect(messages.find(({ id }) => id === 42)?.ok).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("leaves no recovered Codex32 seed in freed WASM linear memory", () => {
    const bytes = readFileSync(
      "packages/recovery-codex32-wasm/generated/recovery_codex32_wasm_bg.wasm",
    );
    const exports = initSync({ module: bytes });
    const seed = Uint8Array.from(Buffer.from("318c6318c6318c6318c6318c6318c631", "hex"));
    expect(findBytes(new Uint8Array(exports.memory.buffer), seed)).toBe(-1);
    const recovered = decode_codex32_seed("ms10testsxxxxxxxxxxxxxxxxxxxxxxxxxx4nzvca9cmczlw");
    expect(recovered).toEqual(seed);
    recovered.fill(0);
    expect(findBytes(new Uint8Array(exports.memory.buffer), seed)).toBe(-1);
  });
});
