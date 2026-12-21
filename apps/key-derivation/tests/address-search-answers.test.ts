// The answers of the Deriver's Find a known address for real coin types, as AddressSearch gives
// them: the page reads the typed text and builds its requests, and the worker's own search
// (findDerivedAddresses) runs them on the rows of the type the worker derives, a stablecoin entry's
// host coin. The published BIP39 zero-entropy phrase, and cardano-serialization-lib's for Cardano;
// public test vectors only.
import { describe, expect, it } from "vitest";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { clearDerivationResult } from "@ckd/core/secrets.js";
import type { PhraseSeedReader } from "@ckd/coins/registry-base.js";
import { getCoinAdapter } from "@ckd/coins/registry.js";
import { getRuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";
import { findDerivedAddresses, rowFields } from "@ckd/recovery/address-search.js";
import { detectMultiChainMatcherTargets } from "@ckd/recovery/matcher-targets-multichain.js";
import { AddressSearch, type AddressSearchViewElements } from "../src/ui/address-search-feature.js";
import { phraseSeedReaders } from "../src/ui/cardano-seed-sources.js";
import type { DerivationControls, DerivationFeatureTab } from "../src/ui/inputs.js";
import type { KeyDerivationView } from "../src/ui/view.js";
import type { DerivationWorkerClient } from "../src/workers/derive-client.js";

const PHRASE = `${"abandon ".repeat(11)}about`;

/** What a search asks: the main derivation's account and branch, and the indexes searched. */
interface Search {
  /** The phrase searched; the zero-entropy phrase when absent. */
  readonly phrase?: string;
  readonly account: number;
  readonly branch: number;
  readonly start: number;
  readonly count: number;
  readonly includeChange?: boolean;
  readonly featureTab?: DerivationFeatureTab;
}

/** The worker's search on the Deriver's own rows, without the worker. */
const WORKER = {
  searchMany: async (adapterId, base, requests, start, count) =>
    await findDerivedAddresses(getRuntimeCoinAdapter(adapterId), base, requests, start, count),
  terminate: () => undefined,
} satisfies Pick<DerivationWorkerClient, "searchMany" | "terminate">;

/** A native text control: the search reads only its value. */
const control = <T extends { value: string }>(value: string) => ({ value }) as T;

/** How the page reads a phrase's seed for the type `id`: BIP39's seed, or its seed source's. */
function seedReader(id: string): PhraseSeedReader {
  const source = getCoinAdapter(id).seedSource;
  if (source === undefined) return mnemonicToSeed;
  const read = source === "ton-phrase" ? undefined : phraseSeedReaders[source];
  if (read === undefined) throw new Error(`No reader of the seed source ${source}.`);
  return read;
}

/** The last line that Find a known address shows for `typed` under the type `id`. */
async function answer(id: string, typed: string, search: Search): Promise<string> {
  const shown: string[] = [];
  let finish = (): void => undefined;
  const finished = new Promise<void>((resolve) => {
    finish = resolve;
  });
  // The view's DOM is the page's edge: only the calls that a search makes are kept.
  const view = {
    document: { defaultView: null },
    clearMessages: () => undefined,
    hideSearchResult: () => undefined,
    showError: (message: string) => shown.push(`Error: ${message}`),
    showSearchResult: (message: string) => shown.push(message),
    setSearchRunning: (running: boolean) => {
      if (!running) finish();
    },
  } as unknown as KeyDerivationView;
  const fields = {
    expectedAddress: control<HTMLInputElement>(typed),
    searchStart: control<HTMLInputElement>(String(search.start)),
    searchCount: control<HTMLInputElement>(String(search.count)),
  } as AddressSearchViewElements;
  using addressSearch = new AddressSearch(detectMultiChainMatcherTargets);
  addressSearch.start({
    adapter: getCoinAdapter(id),
    featureTab: search.featureTab ?? null,
    controls: {} as DerivationControls,
    fields,
    mnemonic: control<HTMLTextAreaElement>(search.phrase ?? PHRASE),
    passphrase: control<HTMLInputElement>(""),
    view,
    readControls: () => ({
      network: "mainnet",
      account: search.account,
      branch: search.branch,
      start: 0,
      count: 1,
      includeChange: search.includeChange ?? false,
      includeCoinJoin: search.featureTab === "coinjoin",
    }),
    seedOf: seedReader(id),
    createWorker: () => WORKER as unknown as DerivationWorkerClient,
  });
  await finished;
  return shown.at(-1) ?? "no answer";
}

/**
 * The field `key` of the first row that the worker type `workerId` derives for `search`, from the
 * seed that `readSeed` reads, BIP39's by default.
 */
async function derived(
  workerId: string,
  key: string,
  search: Search,
  readSeed: PhraseSeedReader = mnemonicToSeed,
): Promise<string> {
  const seed = readSeed(search.phrase ?? PHRASE, "");
  try {
    const result = await getRuntimeCoinAdapter(workerId).derive({
      seed: seed.slice(),
      network: "mainnet",
      account: search.account,
      branch: search.branch,
      start: search.start,
      count: 1,
    });
    try {
      const row = result.rows[0];
      const value = row === undefined ? undefined : rowFields(row).find((f) => f.key === key);
      if (value === undefined) throw new Error(`${workerId} has no field ${key}.`);
      return value.value;
    } finally {
      clearDerivationResult(result);
    }
  } finally {
    seed.fill(0);
  }
}

/** `text` with the case of its first letter at or after `from` changed. */
function flipOne(text: string, from: number): string {
  for (let at = from; at < text.length; at += 1) {
    const letter = text.charAt(at);
    const other = letter === letter.toLowerCase() ? letter.toUpperCase() : letter.toLowerCase();
    if (other !== letter) return text.slice(0, at) + other + text.slice(at + 1);
  }
  return text;
}

/** The 0x form in each letter case that Ethereum's search finds, the EIP-55 one first. */
const hexCases = (evm: string): string[] => [
  evm,
  evm.toLowerCase(),
  `0x${evm.slice(2).toUpperCase()}`,
  flipOne(evm, 2),
];

/** The miss of an address in `range` of the `branches` addresses. */
const notFound = (range: string, branches: string): string =>
  `Not found in indexes ${range} of the ${branches} addresses. Check the derivation type, account and passphrase, or widen the range.`;

// Account 2, address branch 1 and index 3: no zero that a search could find by accident. These
// types have no receive role, so the answer calls the addresses of the branch chosen "selected".
const AT: Search = { account: 2, branch: 1, start: 3, count: 1 };
const FOUND_AT = "Found at index 3 of the selected addresses: m/44'/60'/2'/1/3.";
const MISSED = notFound("0…4", "selected");
const OTHER_ACCOUNT: Search = { ...AT, account: 3, start: 0, count: 5 };

describe("Find a known address on Injective, by either form of the account", () => {
  it.each(["injective", "usdc.injective.injective"])(
    "%s finds the inj1 form and the 0x form in every letter case at their path",
    async (id) => {
      const inj = await derived("injective", "address", AT);
      const evm = await derived("injective", "evmAddress", AT);
      expect(inj).toMatch(/^inj1/u);
      for (const typed of [inj, inj.toUpperCase(), ...hexCases(evm)])
        expect(await answer(id, typed, AT)).toBe(FOUND_AT);
    },
  );

  it.each(["injective", "usdc.injective.injective"])(
    "%s misses both forms in another account",
    async (id) => {
      for (const key of ["address", "evmAddress"])
        expect(await answer(id, await derived("injective", key, AT), OTHER_ACCOUNT)).toBe(MISSED);
    },
  );

  it("still refuses an inj1 form in mixed case, which bech32 forbids", async () => {
    const inj = await derived("injective", "address", AT);
    expect(await answer("injective", flipOne(inj, 4), AT)).toBe(notFound("3…3", "selected"));
  });
});

describe("Find a known address on the EVM coins beside Injective", () => {
  it.each(["ethereum", "usdc.base.ethereum", "polygon", "usdc.polygon.polygon"])(
    "%s finds the same 0x account in every letter case at its path, and misses it in another account",
    async (id) => {
      const evm = await derived("injective", "evmAddress", AT);
      const own = await derived(getCoinAdapter(id).token?.hostAdapterId ?? id, "address", AT);
      // Coin type 60 on every one of them: Injective's 0x form is their address.
      expect(own).toBe(evm);
      for (const typed of hexCases(evm)) expect(await answer(id, typed, AT)).toBe(FOUND_AT);
      expect(await answer(id, evm, OTHER_ACCOUNT)).toBe(MISSED);
    },
  );
});

// cardano-serialization-lib's phrase (rust/src/tests/address.rs), as the Cardano browser case uses it.
const CSL_PHRASE = "test walk nut penalty hip pave soap entry language right filter choice";
const CARDANO_ROLES = [
  [0, "receive"],
  [1, "change"],
  [2, "stake"],
] as const;

describe("Find a known address names the Cardano role it searched", () => {
  it.each(
    ["cardano", "cardano-ledger"].flatMap((id) =>
      CARDANO_ROLES.map(([role, name]): [string, number, string] => [id, role, name]),
    ),
  )("%s calls role %i the %s addresses, found and not found", async (id, role, name) => {
    const at: Search = { phrase: CSL_PHRASE, account: 0, branch: role, start: 0, count: 1 };
    const address = await derived(id, "address", at, seedReader(id));
    expect(await answer(id, address, at)).toBe(
      `Found at index 0 of the ${name} addresses: m/1852'/1815'/0'/${role}/0.`,
    );
    expect(await answer(id, address, { ...at, account: 1 })).toBe(notFound("0…0", name));
  });

  it("finds cardano-serialization-lib's stake address on the Icarus tab as a stake address", async () => {
    const at: Search = { phrase: CSL_PHRASE, account: 0, branch: 2, start: 0, count: 1 };
    expect(
      await answer("cardano", "stake1uyevw2xnsc0pvn9t9r9c7qryfqfeerchgrlm3ea2nefr9hqxdekzz", at),
    ).toBe("Found at index 0 of the stake addresses: m/1852'/1815'/0'/2/0.");
  });
});

describe("Find a known address keeps its answers for receive and change, and for CoinJoin", () => {
  it("names Bitcoin's receive and change addresses", async () => {
    const both: Search = { account: 0, branch: 0, start: 0, count: 1, includeChange: true };
    const id = "bitcoin-native-segwit";
    const receive = await derived(id, "address", both);
    expect(await answer(id, receive, both)).toBe(
      "Found at index 0 of the receive addresses: m/84'/0'/0'/0/0.",
    );
    expect(await answer(id, await derived(id, "address", { ...both, branch: 1 }), both)).toBe(
      "Found at index 0 of the change addresses: m/84'/0'/0'/1/0.",
    );
    expect(await answer(id, receive, { ...both, account: 1 })).toBe(
      notFound("0…0", "receive and change"),
    );
    expect(await answer(id, receive, { ...both, includeChange: false, account: 1 })).toBe(
      notFound("0…0", "receive"),
    );
  });

  it("names Dash's CoinJoin external and internal addresses", async () => {
    const coinJoin: Search = { account: 0, branch: 0, start: 0, count: 1, featureTab: "coinjoin" };
    const worker = "dash-core-coinjoin";
    expect(await answer("dash-core", await derived(worker, "address", coinJoin), coinJoin)).toBe(
      "Found at index 0 of the CoinJoin external addresses: m/9'/5'/4'/0'/0/0.",
    );
    const internal = await derived(worker, "address", { ...coinJoin, branch: 1 });
    expect(await answer("dash-core", internal, coinJoin)).toBe(
      "Found at index 0 of the CoinJoin internal addresses: m/9'/5'/4'/0'/1/0.",
    );
    expect(await answer("dash-core", internal, { ...coinJoin, account: 1 })).toBe(
      notFound("0…0", "CoinJoin external and CoinJoin internal"),
    );
  });
});
