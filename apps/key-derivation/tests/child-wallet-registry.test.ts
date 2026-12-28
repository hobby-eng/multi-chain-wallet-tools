// The coins of a BIP85 child wallet: those of BIP39's seed, the stablecoins' entries included, so
// that the child wallet offers USDT and USDC with their Network picker as the main panel does.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as multiChainRegistry from "@ckd/coins/registry.js";
import * as dashCommunityRegistry from "@ckd/coins/dash-registry.js";
import { isTokenFamily, tokenNetworks } from "@ckd/coins/registry-base.js";
import { getRuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";
import { clearDerivationResult } from "@ckd/core/secrets.js";
import { CompleteIdPage } from "@ckd/test-support/complete-id-page.js";
import { installBip85ChildWallet } from "../src/ui/bip85-child-wallet-feature.js";
import { childWalletRegistry } from "../src/ui/child-wallet-registry.js";
import { createKeyDerivationView } from "../src/ui/view.js";

describe("the child wallet's coins", () => {
  const child = childWalletRegistry(multiChainRegistry.COIN_FAMILIES);
  const family = (id: string) => child.coinFamilies.find((candidate) => candidate.id === id);

  it("keep USDT and USDC on every network, each on the variants of BIP39's seed", () => {
    expect(child.coinFamilies.filter(isTokenFamily).map(({ id }) => id)).toEqual([
      "usdc",
      "usdt-tether",
    ]);
    const usdt = family("usdt-tether");
    if (usdt === undefined) throw new Error("USDT is missing.");
    expect(tokenNetworks(usdt).map(({ network }) => network)).toEqual([
      "ethereum",
      "avalanche",
      "tron",
      "solana",
      "near",
      "ton",
      "bnb-chain",
    ]);
    // TON's Telegram wallet reads a TON phrase, which a child's BIP39 phrase is not.
    expect(
      usdt.adapters.filter(({ token }) => token?.network === "ton").map(({ id }) => id),
    ).toEqual(["usdt.ton.ton-trust", "usdt.ton.ton-ledger"]);
    expect(usdt.adapters.every(({ seedSource }) => seedSource === undefined)).toBe(true);
    expect(child.getDefaultCoinAdapter("usdt-tether").id).toBe("usdt.ethereum.ethereum");
  });

  it("offer the new EVM coins and Avalanche's three chains", () => {
    expect(family("avalanche")?.adapters.map(({ id }) => id)).toEqual([
      "avalanche-c-chain",
      "avalanche-x-chain",
      "avalanche-p-chain",
    ]);
    expect(family("bnb-smart-chain")?.adapters).toHaveLength(1);
    expect(family("polygon")?.adapters).toHaveLength(1);
    expect(family("cardano")?.adapters.map(({ id }) => id)).toEqual(["cardano-ledger"]);
  });
});

// The Dash derivation types each wallet shows as tabs (AUD-043-DOC001): the original wallet with
// "Show legacy mobile Core addresses" ticked, and a BIP85 child wallet, whose panel has neither that
// box nor the identity ID fields of DashPay. The help and the guide name the tabs it leaves out.
type EditionRegistry = typeof multiChainRegistry | typeof dashCommunityRegistry;

/** The ids of the Derivation type tabs in `tabs`, in their order. */
const tabIds = (tabs: HTMLElement): string[] =>
  [...tabs.querySelectorAll<HTMLButtonElement>("[data-adapter-id]")].flatMap(
    (button) => button.dataset.adapterId ?? [],
  );

/** The original wallet's Dash tabs, legacy mobile addresses shown. */
function originalWalletDashTabs(registry: EditionRegistry): string[] {
  const view = createKeyDerivationView(new CompleteIdPage().asDocument(), registry);
  view.controls.includeLegacyMobile.checked = true;
  view.configureControls(registry.getDefaultCoinAdapter("dash"));
  return tabIds(view.controls.protocolTabs);
}

/** The Dash tabs of a child wallet, as the controller installs it, after Dash is chosen. */
function childWalletDashTabs(registry: EditionRegistry): string[] {
  const unused = (): never => {
    throw new Error("Choosing a coin derives nothing.");
  };
  const child = installBip85ChildWallet({
    document: new CompleteIdPage().asDocument(),
    ...childWalletRegistry(registry.COIN_FAMILIES),
    getAdapterFamilyId: registry.getAdapterFamilyId,
    getCoinAdapter: registry.getCoinAdapter,
    mnemonic: () => null,
    cryptoReady: () => false,
    secretsRevealed: () => false,
    setSecretsRevealed: unused,
    mnemonicToSeed: unused,
    createWorker: unused,
    copyText: unused,
    copyBulkFrom: unused,
    downloadRowsFrom: unused,
    downloadText: unused,
    showError: unused,
    showStatus: unused,
  });
  child.initialize();
  const controls = child.controls();
  if (controls === null) throw new Error("The child wallet has no derivation controls.");
  controls.coin.value = "dash";
  controls.coin.dispatchEvent(new Event("change"));
  return tabIds(controls.protocolTabs);
}

/** The text of the help section that the anchor line of `anchor` opens, up to the next one. */
function helpSection(anchor: string): string {
  const help = readFileSync(
    new URL("../../../docs/derivation-tool/HELP.md", import.meta.url),
    "utf8",
  );
  const start = help.indexOf(`<a id="${anchor}"></a>`);
  if (start < 0) throw new Error(`docs/derivation-tool/HELP.md has no section #${anchor}.`);
  return help.slice(start, help.indexOf('<a id="', start + 1)).replaceAll(/\s+/gu, " ");
}

/** The guide's paragraph on BIP85 child wallets. */
function guideChildWallet(): string {
  const guide = readFileSync(
    new URL("../../../docs/derivation-tool/GUIDE.md", import.meta.url),
    "utf8",
  );
  const paragraph = guide.split("\n\n").find((text) => text.startsWith("**Child wallet limits.**"));
  if (paragraph === undefined) throw new Error("The guide has no paragraph on child wallets.");
  return paragraph.replaceAll(/\s+/gu, " ");
}

describe("Dash's derivation types in a BIP85 child wallet", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["Multi-Chain", multiChainRegistry],
    ["Dash Community", dashCommunityRegistry],
  ] as const)(
    "are eight of the original wallet's ten in the %s Edition, and the documents name the other two",
    (_edition, registry) => {
      const original = originalWalletDashTabs(registry);
      expect(original).toEqual([
        "dash-core",
        "dash-multisig-p2sh",
        "dash-multisig-core-pkh",
        "dash-legacy-mobile",
        "dash-platform",
        "dash-identity",
        "dash-identity-funding",
        "dash-dashpay",
        "dash-masternode",
        "dash-shielded",
      ]);
      const child = childWalletDashTabs(registry);
      expect(child).toEqual(
        original.filter((id) => id !== "dash-legacy-mobile" && id !== "dash-dashpay"),
      );
      // The tab's own name, the first line of its label: "Legacy mobile", "DashPay".
      const missing = original
        .filter((id) => !child.includes(id))
        .map((id) => registry.getCoinAdapter(id).variantLabel.split("\n")[0]);
      expect(missing).toEqual(["Legacy mobile", "DashPay"]);
      for (const text of [helpSection("deriver-bip85-wallet-controls"), guideChildWallet()])
        for (const name of missing) expect(text).toContain(name);
    },
  );
});

/** Those of `ids` whose results carry the two account descriptors of the Account export dialog. */
async function withAccountExport(ids: readonly string[]): Promise<string[]> {
  const exporting: string[] = [];
  for (const id of ids) {
    // Synthetic seed bytes: only the presence of the descriptors is read.
    const seed = new Uint8Array(64).fill(1);
    const range = { network: "mainnet", account: 0, branch: 0, start: 0, count: 1 } as const;
    const result = await getRuntimeCoinAdapter(id).derive({ ...range, seed });
    if (result.accountDescriptors !== undefined) exporting.push(id);
    clearDerivationResult(result);
  }
  return exporting;
}

// Which types have the Account export in each wallet, and that the help says so (AUD-044-DOC001).
describe("Account export in the original and the child wallet", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["Multi-Chain", multiChainRegistry],
    ["Dash Community", dashCommunityRegistry],
  ] as const)(
    "differs by Dash's legacy mobile alone in the %s Edition",
    async (_name, registry) => {
      // Neither DashPay nor Shielded has a P2PKH account: one needs identity IDs, one its module.
      const accounts = (ids: readonly string[]) =>
        ids.filter((id) => id !== "dash-dashpay" && id !== "dash-shielded");
      const original = await withAccountExport(accounts(originalWalletDashTabs(registry)));
      expect(original).toEqual(["dash-core", "dash-legacy-mobile"]);
      const child = await withAccountExport(accounts(childWalletDashTabs(registry)));
      expect(child).toEqual(["dash-core"]);
      // The CoinJoin tab stands beside Dash Core in both wallets.
      expect(await withAccountExport(["dash-core-coinjoin"])).toHaveLength(1);
    },
  );

  it("covers Bitcoin's four types in both wallets", async () => {
    const child = childWalletRegistry(multiChainRegistry.COIN_FAMILIES).coinFamilies;
    for (const families of [multiChainRegistry.COIN_FAMILIES, child]) {
      const types = families.find(({ id }) => id === "bitcoin")?.adapters.map(({ id }) => id) ?? [];
      expect(types).toHaveLength(4);
      expect(await withAccountExport(types)).toEqual(types);
    }
  });

  it("is what the help says of each wallet", () => {
    const [original, child] = helpSection("deriver-account-export").split("A BIP85 child wallet");
    expect(original).toContain(
      "Bitcoin's four address types and Dash's Core, legacy mobile and CoinJoin",
    );
    expect(child).toMatch(/^ has it for the same types except legacy mobile/u);
  });
});
