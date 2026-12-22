import { describe, expect, it } from "vitest";
import { getAdapterFamilyId, getCoinAdapter } from "@ckd/coins/registry.js";
import type { DerivationControlValues } from "../src/ui/inputs.js";
import { AdapterSettingsStore } from "../src/ui/adapter-settings.js";

describe("adapter settings ownership", () => {
  it("snapshots entered settings and returns independent control values", () => {
    const owner = new AdapterSettingsStore(getAdapterFamilyId);
    const adapter = getCoinAdapter("bitcoin-taproot");
    const entered: DerivationControlValues = {
      network: "testnet",
      account: 2,
      branch: 1,
      start: 20,
      count: 25,
      includeChange: true,
      includeCoinJoin: false,
    };
    owner.remember(adapter, entered);
    entered.account = 99;
    entered.count = 1;
    const first = owner.controlsFor(adapter);
    expect(first.values.account).toBe(2);
    expect(first.values.count).toBe(25);
    first.values.count = 100;
    expect(owner.controlsFor(adapter).values.count).toBe(25);
  });

  it("forgets variant preferences on Clear", () => {
    const owner = new AdapterSettingsStore(getAdapterFamilyId);
    const adapter = getCoinAdapter("bitcoin-taproot");
    owner.selectVariant(adapter);
    expect(owner.variantForFamily(getAdapterFamilyId(adapter))).toBe(adapter.id);
    owner.clear();
    expect(owner.variantForFamily(getAdapterFamilyId(adapter))).toBeUndefined();
  });
});

it("returns an independent shared range that cannot mutate future remembered settings", () => {
  const owner = new AdapterSettingsStore(getAdapterFamilyId);
  const adapter = getCoinAdapter("bitcoin-taproot");
  owner.remember(adapter, {
    ...adapter.defaults,
    account: 7,
    start: 20,
    count: 25,
    includeChange: true,
    includeCoinJoin: false,
  });
  const first = owner.controlsFor(adapter).shared;
  expect(first).toBeDefined();
  if (first === undefined) throw new Error("A remembered range must have shared settings.");
  first.account = 99;
  first.start = 999;
  first.count = 1;
  expect(owner.controlsFor(getCoinAdapter("bitcoin-native-segwit")).shared).toEqual({
    network: "mainnet",
    account: 7,
    start: 20,
    count: 25,
  });
});

it("keeps a coin's shared range when a variant of one key is remembered", () => {
  const owner = new AdapterSettingsStore(getAdapterFamilyId);
  const trust = getCoinAdapter("ton-trust");
  owner.remember(trust, {
    ...trust.defaults,
    start: 5,
    count: 30,
    includeChange: false,
    includeCoinJoin: false,
  });
  // The Telegram wallet's one key: start 0, one result.
  const telegram = getCoinAdapter("ton");
  owner.remember(telegram, { ...telegram.defaults, includeChange: false, includeCoinJoin: false });
  expect(owner.controlsFor(getCoinAdapter("ton-ledger")).shared).toMatchObject({
    start: 5,
    count: 30,
  });
});

// Dash's Identity and Masternode types have no account: a visit to one carries over the network and
// range chosen there, and leaves the account chosen on another type (AUD-044-UI001).
it.each(["dash-identity", "dash-masternode"])(
  "keeps the account chosen on Dash Core through a visit to %s",
  (accountless) => {
    const owner = new AdapterSettingsStore(getAdapterFamilyId);
    const core = getCoinAdapter("dash-core");
    const visited = getCoinAdapter(accountless);
    const options = { includeChange: false, includeCoinJoin: false };
    owner.remember(core, {
      ...core.defaults,
      network: "testnet",
      account: 7,
      start: 4,
      count: 1,
      ...options,
    });
    owner.remember(visited, {
      ...visited.defaults,
      network: "testnet",
      start: 5,
      count: 2,
      ...options,
    });
    expect(owner.controlsFor(core).shared).toEqual({
      network: "testnet",
      account: 7,
      start: 5,
      count: 2,
    });
    // An account that a person then edits is the one kept.
    owner.remember(core, { ...core.defaults, network: "testnet", account: 0, ...options });
    owner.remember(visited, { ...visited.defaults, network: "testnet", ...options });
    expect(owner.controlsFor(core).shared).toMatchObject({ network: "testnet", account: 0 });
  },
);

it("shares no account of a type that has none", () => {
  const owner = new AdapterSettingsStore(getAdapterFamilyId);
  const identity = getCoinAdapter("dash-identity");
  owner.remember(identity, { ...identity.defaults, includeChange: false, includeCoinJoin: false });
  expect(owner.controlsFor(getCoinAdapter("dash-core")).shared).not.toHaveProperty("account");
});
