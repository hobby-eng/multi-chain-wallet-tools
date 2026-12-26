// What the Discovery Scanner's recovery scan tests share: the Dash shielded WebAssembly, read from
// disk as the build embeds it; a network that refuses every operation a test does not give; and
// the hook that puts the real clock and globals back. A test file imports this module first, so
// that the WebAssembly mock stands before the scanner's modules load.
import { vi } from "vitest";
import type { RecoveryNetworkApi } from "@ckd/network-boundary/protocol.js";
import { DashCoreReads } from "../src/coins/dash/core-reads.js";
import type { RecoveryNetworkGateway } from "../src/network-gateway.js";
import type { RecoveryNetwork } from "../src/types.js";

vi.mock("@ckd/dash-wasm/dash_shielded_wasm_bg.wasm", async () => {
  const { readFileSync } = await import("node:fs");
  return {
    default: readFileSync(
      new URL(
        "../../../packages/dash-shielded-wasm/generated/dash_shielded_wasm_bg.wasm",
        import.meta.url,
      ),
    ),
  };
});

/** Puts the real clock and globals back after a test that replaced them; each file's afterEach. */
export function restoreTimersAndGlobals(): void {
  vi.useRealTimers();
  vi.unstubAllGlobals();
}

/** A network whose operations all fail, but ping and those that `overrides` give. */
export function mockNetwork(overrides: Partial<RecoveryNetworkApi> = {}): RecoveryNetworkApi {
  const unavailable = async (): Promise<never> => {
    throw new Error("Unexpected mock network operation.");
  };
  return {
    ping: async () => "isolated-network-worker-v1",
    coreStatus: unavailable,
    coreTip: unavailable,
    coreAddressInfo: unavailable,
    coreAddressHistory: unavailable,
    coreTransaction: unavailable,
    platformAddresses: unavailable,
    platformAddressHistory: unavailable,
    platformIdentityByPublicKeyHash: unavailable,
    platformIdentityHistory: unavailable,
    shieldedPage: unavailable,
    addressHistory: unavailable,
    utxoAddresses: unavailable,
    evmAccounts: unavailable,
    accountStates: unavailable,
    ...overrides,
  };
}

/** The Core reads of a scan that a test runs alone, without the wallet's other sections. */
export function coreReads(
  gateway: RecoveryNetworkGateway,
  network: RecoveryNetwork,
): DashCoreReads {
  return new DashCoreReads(gateway, network, new AbortController().signal);
}
