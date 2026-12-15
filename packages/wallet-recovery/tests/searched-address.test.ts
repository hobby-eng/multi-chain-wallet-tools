import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { COIN_ADAPTERS, getCoinAdapter } from "@ckd/coins/registry.js";
import { getRuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";
import { findDerivedAddresses, rowFields, searchedAddress } from "../src/address-search.js";
import { BITCOIN_MATCHER } from "../src/address-targets.js";
import { BITCOIN_CASH_MATCHER } from "../src/matcher-targets-bitcoin-cash.js";
import { detectMatcherTargets } from "../src/matcher-targets.js";
import { detectMultiChainMatcherTargets } from "../src/matcher-targets-multichain.js";
import type { WalletMatcherTargetDetector } from "../src/matcher-types.js";

vi.mock("@ckd/dash-wasm/dash_shielded_wasm_bg.wasm", async () => ({
  default: readFileSync(
    new URL("../../dash-shielded-wasm/generated/dash_shielded_wasm_bg.wasm", import.meta.url),
  ),
}));

// The Deriver's Find a known address end to end in the library, as AddressSearch runs it: the typed
// text read as the build's recognizers read it for the selected type (searchedAddress), then the
// page's two requests, the payment address and the named address fields, over the first three
// rows of the type the worker derives (a stablecoin entry's host coin). The published BIP39
// zero-entropy phrase; public test vectors only.
const PHRASE = `${"abandon ".repeat(11)}about`;

/** Whether `typed` of the first row's field `key` of the type `pageId` is found. */
async function search(
  pageId: string,
  typed: (value: string) => string,
  key = "address",
  detect: WalletMatcherTargetDetector = detectMultiChainMatcherTargets,
): Promise<boolean> {
  const page = getCoinAdapter(pageId);
  const worker = getRuntimeCoinAdapter(page.token?.hostAdapterId ?? page.id);
  const seed = mnemonicToSeed(PHRASE, "");
  try {
    const derived = await worker.derive({
      seed: seed.slice(),
      network: "mainnet",
      account: 0,
      branch: 0,
      start: 0,
      count: 1,
    });
    const value = rowFields(derived.rows[0]!).find((field) => field.key === key)?.value;
    if (value === undefined) throw new Error(`${pageId} has no field ${key}.`);
    const address = searchedAddress(detect, typed(value), "mainnet", page);
    const found = await findDerivedAddresses(
      worker,
      { seed, network: "mainnet", account: 0, branch: 0 },
      [
        { id: "payment", address },
        { id: "named", address, fieldKeys: page.fieldRoles.addresses },
      ],
      0,
      3,
    );
    return found.length > 0;
  } finally {
    seed.fill(0);
  }
}

/** `text` with the case of its first letter at or after `from` changed. */
function flipOne(text: string, from = 0): string {
  for (let at = from; at < text.length; at += 1) {
    const letter = text[at]!;
    const other = letter === letter.toLowerCase() ? letter.toUpperCase() : letter.toLowerCase();
    if (other !== letter) return text.slice(0, at) + other + text.slice(at + 1);
  }
  return text;
}

const same = (value: string) => value;
const upper = (value: string) => value.toUpperCase();
const lower = (value: string) => value.toLowerCase();

describe("Find a known address, as the Deriver reads the typed text", () => {
  it("finds a Base58 address only letter for letter", async () => {
    expect(await search("dash-core", same)).toBe(true);
    expect(await search("dash-core", (value) => flipOne(value))).toBe(false);
    expect(await search("dash-core", upper)).toBe(false);
    expect(await search("bitcoin-legacy", (value) => flipOne(value, 5))).toBe(false);
    expect(await search("dash-masternode", (value) => flipOne(value, 3), "ownerAddress")).toBe(
      false,
    );
    expect(await search("dash-masternode", same, "ownerAddress")).toBe(true);
    for (const adapterId of ["solana", "tron", "xrp"])
      expect(await search(adapterId, (value) => flipOne(value, 3))).toBe(false);
  });

  it("finds a Bech32 address in capitals, never in mixed case", async () => {
    expect(await search("bitcoin-native-segwit", upper)).toBe(true);
    expect(await search("bitcoin-native-segwit", (value) => flipOne(value, 5))).toBe(false);
  });

  it("finds a Bitcoin Cash CashAddr with or without bitcoincash:, and its legacy form", async () => {
    expect(await search("bitcoin-cash", same)).toBe(true);
    expect(await search("bitcoin-cash", upper)).toBe(true);
    expect(await search("bitcoin-cash", (value) => value.slice(value.indexOf(":") + 1))).toBe(true);
    expect(await search("bitcoin-cash", same, "legacyAddress")).toBe(true);
  });

  it("finds a 0x address in any letter case, by Ethereum's case-free rule", async () => {
    expect(await search("ethereum", lower)).toBe(true);
    expect(await search("ethereum", (value) => flipOne(value, 2))).toBe(true);
  });

  it("reads a Hedera alias in any hex case and refuses a Stellar address in lower case", async () => {
    expect(await search("hedera", upper)).toBe(true);
    expect(
      await search("hedera", (value) => value.slice(0, 30) + value.slice(30).toUpperCase()),
    ).toBe(true);
    // A Stellar account ID is upper-case base32: lower case is no address, as the Matcher says.
    expect(await search("stellar", lower)).toBe(false);
    expect(await search("stellar", same)).toBe(true);
  });

  it("reads a stablecoin entry's address as its host coin's", async () => {
    for (const host of ["injective", "hedera", "near"]) {
      const entry = COIN_ADAPTERS.find(({ token }) => token?.hostAdapterId === host);
      if (entry === undefined) throw new Error(`No stablecoin entry on ${host}.`);
      expect(await search(entry.id, upper)).toBe(true);
    }
  });

  it("finds a Zcash unified address in capitals", async () => {
    expect(await search("zcash-shielded", upper)).toBe(true);
  });

  it("reads the forms in a build of a few coins, with or without the Wallet Matcher", async () => {
    // What tooling/key-derivation-composition.mjs composes for a build of Bitcoin and Bitcoin Cash.
    const few: WalletMatcherTargetDetector = (input, network, force) =>
      detectMatcherTargets(input, network, force, [BITCOIN_MATCHER, BITCOIN_CASH_MATCHER]);
    expect(await search("bitcoin-native-segwit", upper, "address", few)).toBe(true);
    expect(
      await search("bitcoin-cash", (value) => value.slice(value.indexOf(":") + 1), "address", few),
    ).toBe(true);
    expect(await search("dash-core", same, "address", few)).toBe(true);
  });
});
