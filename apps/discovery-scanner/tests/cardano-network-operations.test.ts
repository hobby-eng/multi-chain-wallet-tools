// The development Network Worker's two Cardano operations: admitted only with their exact payload,
// and dispatched with the provider key as a ProviderKey, which no text shows. A visibly fake key.
import { describe, expect, it, vi } from "vitest";
import type { CardanoStakeNetworkApi, RecoveryNetworkApi } from "@ckd/network-boundary/protocol.js";
import {
  executeRecoveryNetworkRequest,
  validateRecoveryNetworkRequest,
} from "../src/network-executor.js";
import { ProviderKey } from "@ckd/public-data-providers/cardano/provider-key.js";

const STAKE = "stake1uywjy7h05jmhx9y3wzy94td6xz4txynuccgam0zfn800v8qq33z29";
const TEST_KEY = "mainnetTESTONLYTESTONLYTESTONLYTESTONLY";

const accounts = (payload: Record<string, unknown> = {}) => ({
  id: "cardano-1",
  operation: "cardano.stake-accounts",
  payload: { network: "mainnet", stakeAddresses: [STAKE], providerKey: TEST_KEY, ...payload },
});
const detail = (payload: Record<string, unknown> = {}) => ({
  id: "cardano-2",
  operation: "cardano.stake-account-detail",
  payload: { network: "mainnet", stakeAddress: STAKE, providerKey: TEST_KEY, ...payload },
});

describe("the development network worker's Cardano operations", () => {
  it("admits their exact payloads", () => {
    expect(validateRecoveryNetworkRequest(accounts())).toEqual(accounts());
    expect(validateRecoveryNetworkRequest(detail())).toEqual(detail());
  });

  it.each([
    ["testnet", accounts({ network: "testnet" })],
    ["a key of another shape", detail({ providerKey: "abandon abandon abandon" })],
    ["a list in the detail", detail({ stakeAddress: [STAKE] })],
    ["a key in another field", accounts({ apiKey: TEST_KEY })],
  ])("refuses %s, naming no value", (_name, request) => {
    let message = "";
    try {
      validateRecoveryNetworkRequest(request);
    } catch (cause) {
      message = (cause as Error).message;
    }
    expect(message).not.toBe("");
    expect(message).not.toContain(TEST_KEY);
    expect(message).not.toContain("abandon");
  });

  it("dispatches with the key as an object whose text and JSON hide it", async () => {
    const cardanoStakeAccounts = vi.fn<CardanoStakeNetworkApi["cardanoStakeAccounts"]>(
      async () => [],
    );
    const cardanoStakeAccountDetail = vi.fn<CardanoStakeNetworkApi["cardanoStakeAccountDetail"]>();
    const service = {
      cardanoStakeAccounts,
      cardanoStakeAccountDetail,
    } as unknown as RecoveryNetworkApi & CardanoStakeNetworkApi;
    const signal = new AbortController().signal;
    await executeRecoveryNetworkRequest(
      service,
      validateRecoveryNetworkRequest(accounts()),
      signal,
    );
    const [network, stakeAddresses, key, passed] = cardanoStakeAccounts.mock.calls[0] ?? [];
    expect([network, stakeAddresses, passed]).toEqual(["mainnet", [STAKE], signal]);
    expect(key).toBeInstanceOf(ProviderKey);
    expect(String(key as ProviderKey)).toBe("[Blockfrost project ID]");
    expect(JSON.stringify({ key })).not.toContain(TEST_KEY);
    expect(key?.reveal()).toBe(TEST_KEY);
    await executeRecoveryNetworkRequest(service, validateRecoveryNetworkRequest(detail()), signal);
    expect(cardanoStakeAccountDetail.mock.calls[0]?.[1]).toBe(STAKE);
  });

  it("refuses them for a service without Cardano", async () => {
    const service = {} as RecoveryNetworkApi;
    await expect(
      executeRecoveryNetworkRequest(service, validateRecoveryNetworkRequest(accounts())),
    ).rejects.toThrow(/unsupported network operation/u);
  });
});
