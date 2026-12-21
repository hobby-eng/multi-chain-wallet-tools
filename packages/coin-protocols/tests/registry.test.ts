import { describe, expect, it } from "vitest";
import { DASH_COMMUNITY_EDITION, MULTI_CHAIN_EDITION } from "../../edition-profiles/src/index.js";
import {
  COIN_ADAPTERS,
  COIN_FAMILIES,
  getAdapterFamilyId,
  getCoinAdapter,
  getDefaultCoinAdapter,
} from "../src/coins/registry.js";
import {
  COIN_ADAPTERS as DASH_COIN_ADAPTERS,
  COIN_FAMILIES as DASH_COIN_FAMILIES,
  getCoinAdapter as getDashCoinAdapter,
} from "../src/coins/dash-registry.js";
import { DASH_COMMUNITY_COIN_ADAPTERS } from "../src/coins/dash-community-registry-profile.js";
import { MULTI_CHAIN_COIN_ADAPTERS } from "../src/coins/multi-chain-registry-profile.js";

/** The coins' own variants; the stablecoins' entries, which follow them, are stablecoins.test.ts's. */
const COIN_VARIANTS = COIN_ADAPTERS.filter(({ token }) => token === undefined);

/** The Multi-Chain Edition's adapters, in the order the registry composes them. */
const MULTI_CHAIN_ADAPTER_IDS = [
  "bitcoin-legacy",
  "bitcoin-nested-segwit",
  "bitcoin-native-segwit",
  "bitcoin-taproot",
  "ethereum",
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
  "litecoin-legacy",
  "litecoin-nested-segwit",
  "litecoin-native-segwit",
  "dogecoin",
  "bitcoin-cash",
  "bitcoin-cash-coin-type-0",
  "zcash",
  "zcash-shielded",
  "xrp",
  "tron",
  "ethereum-classic",
  "avalanche-c-chain",
  "avalanche-x-chain",
  "avalanche-p-chain",
  "bnb-smart-chain",
  "polygon",
  "cosmos",
  "injective",
  "solana",
  "solana-ledger",
  "stellar",
  "near",
  "near-ledger",
  "hedera",
  "hedera-ecdsa",
  "ton",
  "ton-trust",
  "ton-ledger",
  "cardano",
  "cardano-ledger",
  "cardano-icarus-trezor",
];

describe("coin adapter extension contract", () => {
  it("composes static adapter profiles without cross-edition leakage", () => {
    expect(MULTI_CHAIN_COIN_ADAPTERS.map(({ id }) => id)).toEqual(
      COIN_VARIANTS.map(({ id }) => id),
    );
    expect(DASH_COMMUNITY_COIN_ADAPTERS.map(({ id }) => id)).toEqual(
      DASH_COIN_ADAPTERS.map(({ id }) => id),
    );
    expect(DASH_COMMUNITY_COIN_ADAPTERS.every(({ group }) => group === "Dash")).toBe(true);
    expect(
      DASH_COMMUNITY_COIN_ADAPTERS.some(({ group }) => group === "Bitcoin" || group === "Ethereum"),
    ).toBe(false);
    expect(MULTI_CHAIN_EDITION.capabilities.bitcoinSilentPayments).toBe(true);
    expect(DASH_COMMUNITY_EDITION.capabilities.bitcoinSilentPayments).toBe(false);
  });

  it("registers unique, complete adapters without UI-specific branching", () => {
    const ids = COIN_ADAPTERS.map((adapter) => adapter.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(COIN_VARIANTS.map(({ id }) => id)).toEqual(MULTI_CHAIN_ADAPTER_IDS);
    for (const adapter of COIN_VARIANTS) {
      expect(adapter.label.length).toBeGreaterThan(0);
      expect(adapter.variantLabel.length).toBeGreaterThan(0);
      expect(adapter.group.length).toBeGreaterThan(0);
      if (
        adapter.id === "dash-identity" ||
        adapter.id === "dash-multisig-p2sh" ||
        adapter.id === "dash-multisig-core-pkh"
      ) {
        expect(adapter.fieldRoles.addresses).toEqual([]);
        expect(adapter.defaults.count).toBe(adapter.id === "dash-identity" ? 5 : 20);
      } else if (adapter.id === "dash-identity-funding") {
        expect(adapter.fieldRoles.addresses).toContain("registrationAddress");
        expect(adapter.defaults.count).toBe(5);
      } else if (adapter.id === "dash-masternode") {
        expect(adapter.fieldRoles.addresses).toEqual(["ownerAddress", "votingAddress"]);
        expect(adapter.defaults.count).toBe(5);
      } else if (adapter.id === "ton") {
        // The Telegram wallet's one key of a TON phrase: no range and no BIP32 path.
        expect(adapter.fieldRoles.addresses).toContain("address");
        expect(adapter.defaults.count).toBe(1);
        expect(adapter.rangeControl).toBe(false);
        expect(adapter.seedSource).toBe("ton-phrase");
        expect(adapter.pathPreview({ ...adapter.defaults })).toContain("TON default seed");
        expect(() => adapter.pathPreview({ ...adapter.defaults, count: 2 })).toThrow(RangeError);
        expect(getCoinAdapter(adapter.id)).toBe(adapter);
        continue;
      } else {
        expect(adapter.fieldRoles.addresses).toContain("address");
        expect(adapter.defaults.count).toBe(20);
      }
      // Cardano's Icarus variants derive from the CIP-3 root of the phrase, not BIP39's seed.
      expect(adapter.seedSource).toBe(
        adapter.id === "cardano"
          ? "cardano-icarus"
          : adapter.id === "cardano-icarus-trezor"
            ? "cardano-icarus-trezor"
            : undefined,
      );
      expect(adapter.pathPreview({ ...adapter.defaults })).toContain("m/");
      expect(getCoinAdapter(adapter.id)).toBe(adapter);
    }
  });

  it("derives coin dropdown families, Bitcoin first and then alphabetical, and horizontal variants from the adapter registry", () => {
    expect(COIN_FAMILIES.map(({ id, label }) => ({ id, label }))).toEqual([
      { id: "bitcoin", label: "Bitcoin" },
      { id: "avalanche", label: "Avalanche" },
      { id: "bitcoin-cash", label: "Bitcoin Cash" },
      { id: "bnb-smart-chain", label: "BNB Smart Chain" },
      { id: "cardano", label: "Cardano" },
      { id: "cosmos", label: "Cosmos" },
      { id: "dash", label: "Dash" },
      { id: "dogecoin", label: "Dogecoin" },
      { id: "ethereum", label: "Ethereum" },
      { id: "ethereum-classic", label: "Ethereum Classic" },
      { id: "hedera", label: "Hedera" },
      { id: "injective", label: "Injective" },
      { id: "litecoin", label: "Litecoin" },
      { id: "near", label: "NEAR" },
      { id: "polygon", label: "Polygon" },
      { id: "solana", label: "Solana" },
      { id: "stellar", label: "Stellar" },
      { id: "ton", label: "TON" },
      { id: "tron", label: "Tron" },
      { id: "usdc", label: "USDC" },
      { id: "usdt-tether", label: "USDT (Tether)" },
      { id: "xrp", label: "XRP" },
      { id: "zcash", label: "Zcash" },
    ]);
    expect(
      COIN_FAMILIES.find(({ id }) => id === "bitcoin")?.adapters.map(
        ({ variantLabel }) => variantLabel,
      ),
    ).toEqual([
      "Legacy · BIP44",
      "Nested SegWit · BIP49",
      "Native SegWit · BIP84",
      "Taproot · BIP86",
    ]);
    expect(
      COIN_FAMILIES.find(({ id }) => id === "dash")?.adapters.map(
        ({ variantLabel }) => variantLabel,
      ),
    ).toEqual([
      "Core\nBIP44 · P2PKH",
      "Multisig\nPurpose48 · P2SH",
      "Multisig\nCore pkh signer",
      "Legacy mobile\nCore",
      "Platform\nDIP17 · DIP18",
      "Identity\nDIP13",
      "Identity funding\nDIP13",
      "DashPay\nDIP15",
      "Masternode\nDIP9",
      "Shielded Orchard\nZIP-32",
    ]);
    expect(getDefaultCoinAdapter("bitcoin").id).toBe("bitcoin-taproot");
    expect(getDefaultCoinAdapter("dash").id).toBe("dash-core");
    for (const family of COIN_FAMILIES) {
      expect(family.adapters.every((adapter) => getAdapterFamilyId(adapter) === family.id)).toBe(
        true,
      );
      expect(
        family.adapters.filter(({ defaultVariant }) => defaultVariant === true).length,
      ).toBeLessThanOrEqual(1);
    }
  });
});

describe("coin branch and edition contracts", () => {
  it("declares receive/change capability independently from protocol-specific branch controls", () => {
    for (const id of [
      "bitcoin-legacy",
      "bitcoin-nested-segwit",
      "bitcoin-native-segwit",
      "bitcoin-taproot",
      "dash-core",
      "dash-legacy-mobile",
    ]) {
      expect(getCoinAdapter(id).addressBranches).toEqual({ receive: 0, change: 1 });
      expect(getCoinAdapter(id).branchControl).toBeUndefined();
    }
    expect(getCoinAdapter("ethereum").addressBranches).toBeUndefined();
    expect(getCoinAdapter("ethereum").branchControl?.label).toBe("Address branch");
    const platform = getCoinAdapter("dash-platform");
    expect(platform.addressBranches).toMatchObject({ receive: 0, change: 1 });
    expect(platform.branchControl).toBeUndefined();
    for (const network of ["mainnet", "testnet"] as const) {
      const coinType = network === "mainnet" ? 5 : 1;
      for (const branch of [0, 1]) {
        expect(platform.pathPreview({ network, account: 7, branch, start: 2, count: 1 })).toBe(
          `m/9'/${coinType}'/17'/7'/${branch}'/2`,
        );
      }
    }
    expect(getCoinAdapter("dash-identity")).toMatchObject({
      accountControl: false,
      controlLabels: {
        start: "Start Identity index",
        count: "Number of Identity candidates",
      },
    });
    expect(
      getCoinAdapter("dash-identity").pathPreview({
        network: "mainnet",
        account: 0,
        branch: 0,
        start: 1,
        count: 2,
      }),
    ).toBe("m/9'/5'/5'/0'/0'/{1'…2'}/{0'…3'}");
    expect(getCoinAdapter("dash-identity-funding")).toMatchObject({
      controlLabels: {
        account: "Identity index of the bound top-up key",
        start: "Start funding index",
        count: "Number of funding indexes",
      },
    });
    expect(getCoinAdapter("dash-identity-funding").accountControl).toBeUndefined();
    expect(
      getCoinAdapter("dash-identity-funding").pathPreview({
        network: "testnet",
        account: 2,
        branch: 0,
        start: 3,
        count: 4,
      }),
    ).toBe(
      "m/9'/1'/5'/{1'…5'}/3…6 · bound top-up m/9'/1'/5'/2'/2'/3…6 · hardened invitation m/9'/1'/5'/3'/{3'…6'}",
    );
    expect(
      getCoinAdapter("dash-masternode").pathPreview({
        network: "mainnet",
        account: 0,
        branch: 0,
        start: 1,
        count: 3,
      }),
    ).toBe("m/9'/5'/3'/{1'…3'}/1…3 · platform node m/9'/5'/3'/4'/{1'…3'}");
    expect(
      getCoinAdapter("dash-dashpay").pathPreview({
        network: "testnet",
        account: 2,
        branch: 0,
        start: 0,
        count: 20,
      }),
    ).toBe("m/9'/1'/15'/2'/(your ID)/(contact ID)/0…19");
    expect(getCoinAdapter("dash-dashpay").textControls?.map(({ key }) => key)).toEqual([
      "ownIdentityId",
      "contactIdentityId",
    ]);
    const dashMultisig = getCoinAdapter("dash-multisig-p2sh");
    expect(dashMultisig.addressBranches).toMatchObject({ receive: 0, change: 1 });
    expect(
      dashMultisig.pathPreview({
        network: "mainnet",
        account: 0,
        branch: 0,
        start: 0,
        count: 1,
      }),
    ).toBe("m/48'/5'/0'/0'/0/0");
    expect(getCoinAdapter("dash-legacy-mobile").hiddenByDefault).toBe(true);
    expect(
      getCoinAdapter("dash-multisig-core-pkh").pathPreview({
        network: "mainnet",
        account: 0,
        branch: 1,
        start: 0,
        count: 1,
      }),
    ).toBe("m/44'/5'/0'/1/0");
    expect(getCoinAdapter("dash-shielded").addressBranches).toBeUndefined();
  });

  it("keeps the Dash Community registry explicitly Dash-only", () => {
    expect(DASH_COIN_ADAPTERS.map(({ id }) => id)).toEqual([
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
    expect(DASH_COIN_FAMILIES.map(({ id }) => id)).toEqual(["dash"]);
    expect(() => getDashCoinAdapter("bitcoin-taproot")).toThrow(
      expect.objectContaining({ code: "coin.registry.protocol" }),
    );
    expect(() => getDashCoinAdapter("ethereum")).toThrow(
      expect.objectContaining({ code: "coin.registry.protocol" }),
    );
  });
});
