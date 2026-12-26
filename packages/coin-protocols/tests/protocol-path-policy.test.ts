import { describe, expect, it, vi } from "vitest";
import { HDKey } from "@scure/bip32";
import { MAX_BIP32_INDEX } from "@ckd/core/bip32-limits.js";
import { clearDerivationResult } from "@ckd/core/secrets.js";
import { getDashNetwork } from "@ckd/core/networks.js";
import type { DerivationResult } from "@ckd/core/types.js";
import * as registry from "../src/coins/registry.js";
import * as dashRegistry from "../src/coins/dash-registry.js";
import { DerivationInput } from "../src/coins/derivation-input.js";
import {
  createCoinRegistry,
  resolveCoinProtocol,
  type CoinAdapter,
} from "../src/coins/registry-base.js";
import { getRuntimeCoinAdapter } from "../src/coins/runtime-registry.js";
import { getRuntimeCoinAdapter as getDashRuntimeCoinAdapter } from "../src/coins/dash-runtime-registry.js";
import { DashRuntimeRegistry } from "../src/coins/dash/runtime.js";
import { deriveDashIdentityAuthenticationKey } from "../src/coins/dash/identity.js";
import { MatcherScope } from "@ckd/recovery/matcher-scope.js";
import type { WalletMatcherTargetDetector } from "@ckd/recovery/matcher-types.js";

// Literal paths follow BIP44/49/84/86 and DIP9/13/17. No expected path is built by a profile.
const PATHS = [
  ["bitcoin-legacy", "m/44'/1'/2147483647'/1", false],
  ["bitcoin-nested-segwit", "m/49'/1'/2147483647'/1", false],
  ["bitcoin-native-segwit", "m/84'/1'/2147483647'/1", false],
  ["bitcoin-taproot", "m/86'/1'/2147483647'/1", false],
  ["ethereum", "m/44'/60'/2147483647'/1", false],
  ["dash-core", "m/44'/1'/2147483647'/1", false],
  ["dash-core-coinjoin", "m/9'/1'/4'/2147483647'/1", false],
  ["dash-legacy-mobile", "m/2147483647'/1", false],
  ["dash-multisig-p2sh", "m/48'/1'/2147483647'/0'/1", false],
  ["dash-multisig-core-pkh", "m/44'/1'/2147483647'/1", false],
  ["dash-platform", "m/9'/1'/17'/2147483647'/1'", true],
] as const;

/** The highest diversifier index of Dash's Orchard tab, a uint32. */
const MAX_DASH_DIVERSIFIER = 0xffff_ffff;

// The tabs that docs/HELP.md's path guide (Account, Branch, Start index and number of results) names
// as leaving BIP44's m/purpose'/coin'/account'/branch/index, each with its highest start index and
// its path of index i on mainnet, account 0 (AUD-043-DOC002). Literal paths from SLIP-10 wallets'
// layouts, DIP9/13/15/17, ZIP-32 and DashSync, as the coins' sections of the guide give them.
const INDEX_PLACES: readonly (readonly [string, number, (index: number) => string])[] = [
  ["near", MAX_BIP32_INDEX, (i) => `m/44'/397'/${i}'`],
  ["solana-ledger", MAX_BIP32_INDEX, (i) => `m/44'/501'/${i}'`],
  ["stellar", MAX_BIP32_INDEX, (i) => `m/44'/148'/${i}'`],
  ["ton-trust", MAX_BIP32_INDEX, (i) => `m/44'/607'/${i}'`],
  ["solana", MAX_BIP32_INDEX, (i) => `m/44'/501'/${i}'/0'`],
  ["hedera", MAX_BIP32_INDEX, (i) => `m/44'/3030'/0'/0'/${i}'`],
  ["near-ledger", MAX_BIP32_INDEX, (i) => `m/44'/397'/0'/0'/${i}'`],
  ["ton-ledger", MAX_BIP32_INDEX, (i) => `m/44'/607'/0'/0'/${i}'/0'`],
  ["dash-identity", MAX_BIP32_INDEX, (i) => `m/9'/5'/5'/0'/0'/${i}'/{0'…3'}`],
  [
    "dash-identity-funding",
    MAX_BIP32_INDEX,
    (i) =>
      `m/9'/5'/5'/{1'…5'}/${i} · bound top-up m/9'/5'/5'/2'/0'/${i} · hardened invitation m/9'/5'/5'/3'/${i}'`,
  ],
  [
    "dash-masternode",
    MAX_BIP32_INDEX,
    (i) => `m/9'/5'/3'/{1'…3'}/${i} · platform node m/9'/5'/3'/4'/${i}'`,
  ],
  ["dash-dashpay", MAX_BIP32_INDEX, (i) => `m/9'/5'/15'/0'/(your ID)/(contact ID)/${i}`],
  ["dash-shielded", MAX_DASH_DIVERSIFIER, (i) => `m/32'/5'/0' · external diversifier ${i}`],
  ["zcash-shielded", MAX_BIP32_INDEX, (i) => `m/32'/133'/0' · diversifier index ${i}`],
  ["dash-legacy-mobile", MAX_BIP32_INDEX, (i) => `m/0'/0/${i}`],
  ["dash-platform", MAX_BIP32_INDEX, (i) => `m/9'/5'/17'/0'/0'/${i}`],
  ["dash-multisig-p2sh", MAX_BIP32_INDEX, (i) => `m/48'/5'/0'/0'/0/${i}`],
];

/** The form's fields of one row at index 7 of `adapter`, on mainnet and account 0. */
function fieldsAt7(adapter: CoinAdapter) {
  return {
    network: "mainnet",
    account: "0",
    branch: String(adapter.defaults.branch),
    start: "7",
    count: "1",
    includeChange: false,
    includeCoinJoin: false,
  };
}

/**
 * The preview of one row at `max`, after checking that the form admits it and two rows ending there,
 * but no index past it: the last index derived is start + count − 1.
 */
function previewAtHighest(adapter: CoinAdapter, max: number): string {
  const fields = fieldsAt7(adapter);
  const last = DerivationInput.fromFields(adapter, { ...fields, start: String(max) });
  const lastTwo = { ...fields, start: String(max - 1), count: "2" };
  expect(DerivationInput.fromFields(adapter, lastTwo).count).toBe(2);
  expect(() => DerivationInput.fromFields(adapter, { ...lastTwo, start: String(max) })).toThrow(
    expect.objectContaining({ code: "derivation.input.range" }),
  );
  expect(() => DerivationInput.fromFields(adapter, { ...fields, start: String(max + 1) })).toThrow(
    expect.objectContaining({ code: "input.integer.invalid" }),
  );
  expect(() => adapter.pathPreview({ ...last, start: max + 1 })).toThrow();
  return adapter.pathPreview(last);
}

describe("protocol path policy", () => {
  // Arithmetic only: nothing is derived for these counts (AUD-045-UI008).
  it("previews every range that the form admits, up to all of a uint32's indexes", () => {
    for (const { adapter, max } of [
      { adapter: resolveCoinProtocol(registry, "dash-shielded")!, max: MAX_DASH_DIVERSIFIER },
      { adapter: resolveCoinProtocol(registry, "dash-core")!, max: MAX_BIP32_INDEX },
    ]) {
      const preview = (start: number, count: number) =>
        adapter.pathPreview(
          DerivationInput.fromFields(adapter, {
            ...fieldsAt7(adapter),
            start: String(start),
            count: String(count),
          }),
        );
      for (const count of [2 ** 31 - 1, 2 ** 31, 2 ** 31 + 1, 2 ** 32 - 1, 2 ** 32]) {
        if (count <= max + 1) expect(preview(0, count)).toMatch(new RegExp(`0…${count - 1}$`, "u"));
        else expect(() => preview(0, count)).toThrow();
        // The same count from index 1 ends one index later.
        if (count <= max) expect(preview(1, count)).toMatch(new RegExp(`1…${count}$`, "u"));
        else expect(() => preview(1, count)).toThrow();
      }
      expect(preview(max, 1)).toMatch(new RegExp(`${max}$`, "u"));
      expect(() =>
        adapter.pathPreview({ ...adapter.defaults, network: "mainnet", start: 0, count: max + 2 }),
      ).toThrow(`Number of results must be an integer from 1 to ${max + 1}.`);
    }
  });

  it.each(PATHS)(
    "%s shares its preview and actual boundary derivation path",
    async (id, branchPath, hardenedBranch) => {
      const input = {
        network: "testnet" as const,
        account: MAX_BIP32_INDEX,
        branch: 1,
        start: MAX_BIP32_INDEX,
        count: 1,
      };
      const metadata = resolveCoinProtocol(registry, id)!;
      const expected = `${branchPath}/2147483647`;
      expect(metadata.pathPreview(input)).toBe(expected);
      expect(metadata.pathPreview({ ...input, start: MAX_BIP32_INDEX - 1, count: 2 })).toBe(
        `${branchPath}/2147483646…2147483647`,
      );
      const derive = vi.spyOn(HDKey.prototype, "derive");
      const deriveChild = vi.spyOn(HDKey.prototype, "deriveChild");
      // Synthetic bytes only; no mnemonic conversion or KDF.
      const seed = new Uint8Array(64).fill(1);
      let result: DerivationResult | null = null;
      try {
        result = await getRuntimeCoinAdapter(id).derive({ ...input, seed });
        expect(result.rows[0]?.path).toBe(expected);
        const requested = hardenedBranch
          ? branchPath
          : branchPath.slice(0, branchPath.lastIndexOf("/"));
        expect(derive.mock.calls.some(([path]) => path === requested)).toBe(true);
        expect(deriveChild.mock.calls.some(([index]) => index === MAX_BIP32_INDEX)).toBe(true);
        expect(() => getRuntimeCoinAdapter(id).derive({ ...input, seed, branch: 2 })).toThrow();
        expect(() => getRuntimeCoinAdapter(id).derive({ ...input, seed, count: 2 })).toThrow();
      } finally {
        clearDerivationResult(result);
        seed.fill(0);
        derive.mockRestore();
        deriveChild.mockRestore();
      }
    },
  );

  it("preserves Identity's hardened indices and Shielded's uint32 diversifier range", () => {
    const input = { network: "mainnet" as const, account: 7, branch: 1, start: 8, count: 2 };
    expect(registry.getCoinAdapter("dash-identity").pathPreview(input)).toBe(
      "m/9'/5'/5'/0'/0'/{8'…9'}/{0'…3'}",
    );
    expect(
      registry.getCoinAdapter("dash-shielded").pathPreview({
        ...input,
        start: 0xffff_ffff,
        count: 1,
      }),
    ).toBe("m/32'/5'/7' · external diversifier 4294967295");
    expect(registry.getCoinAdapter("ethereum").pathPreview(input)).toBe("m/44'/60'/7'/1/8…9");
    expect(registry.getCoinAdapter("ethereum").pathPreview({ ...input, network: "testnet" })).toBe(
      "m/44'/60'/7'/1/8…9",
    );
  });

  it.each([
    ["mainnet", "m/9'/5'/5'/0'/0'/2147483647'/2147483647'"],
    ["testnet", "m/9'/1'/5'/0'/0'/2147483647'/2147483647'"],
  ] as const)("requests the exact Identity boundary key path on %s", (network, expected) => {
    const seed = new Uint8Array(64).fill(1);
    const root = HDKey.fromMasterSeed(seed, getDashNetwork(network).versions);
    const derive = vi.spyOn(root, "derive");
    const key = deriveDashIdentityAuthenticationKey(
      root,
      network,
      MAX_BIP32_INDEX,
      MAX_BIP32_INDEX,
    );
    try {
      expect(key.path).toBe(expected);
      expect(derive).toHaveBeenCalledWith(expected);
      expect(() => deriveDashIdentityAuthenticationKey(root, network, MAX_BIP32_INDEX + 1)).toThrow(
        /Identity index/u,
      );
      expect(() =>
        deriveDashIdentityAuthenticationKey(root, network, 0, MAX_BIP32_INDEX + 1),
      ).toThrow(/Identity key index/u);
    } finally {
      key.privateKey.fill(0);
      key.publicKey.fill(0);
      key.publicKeyHash.fill(0);
      root.wipePrivateData();
      derive.mockRestore();
      seed.fill(0);
    }
  });

  it.each(INDEX_PLACES)(
    "%s places index 7 as the path guide says and ends a range at index %i, not past it",
    (id, max, path) => {
      const adapter = registry.getCoinAdapter(id);
      expect(adapter.pathPreview(DerivationInput.fromFields(adapter, fieldsAt7(adapter)))).toBe(
        path(7),
      );
      expect(previewAtHighest(adapter, max)).toBe(path(max));
    },
  );

  it("gives the TON phrase's one key no index, so its Telegram wallet tab has no range", () => {
    const adapter = registry.getCoinAdapter("ton");
    const one = { ...fieldsAt7(adapter), start: "0" };
    expect(adapter.rangeControl).toBe(false);
    expect(adapter.pathPreview(DerivationInput.fromFields(adapter, one))).toBe(
      "TON phrase · PBKDF2-SHA512 “TON default seed”",
    );
    expect(() => DerivationInput.fromFields(adapter, { ...one, start: "7" })).toThrow();
    expect(() => DerivationInput.fromFields(adapter, { ...one, count: "2" })).toThrow();
  });
});

describe("optional protocol metadata", () => {
  it("resolves CoinJoin preview, labels and branches identically in both editions", () => {
    for (const [metadataRegistry, runtime] of [
      [registry, getRuntimeCoinAdapter],
      [dashRegistry, getDashRuntimeCoinAdapter],
    ] as const) {
      const protocol = resolveCoinProtocol(metadataRegistry, "dash-core-coinjoin")!;
      expect(protocol.label).toBe("Dash Mobile CoinJoin · DIP9");
      expect(
        protocol.pathPreview({ network: "mainnet", account: 7, branch: 0, start: 2, count: 1 }),
      ).toBe("m/9'/5'/4'/7'/0/2");
      expect(
        protocol.pathPreview({ network: "testnet", account: 7, branch: 1, start: 2, count: 1 }),
      ).toBe("m/9'/1'/4'/7'/1/2");
      expect(runtime(protocol.id).label).toBe(protocol.label);
      expect(runtime(protocol.id).pathPreview(protocol.defaults)).toBe(
        protocol.pathPreview(protocol.defaults),
      );
      expect(MatcherScope.branches(protocol, false)).toEqual([0]);
      expect(MatcherScope.branches(protocol, true)).toEqual([0, 1]);
    }
  });

  it("uses optional protocol metadata for scope without a CoinJoin-specific remapping", () => {
    const core = registry.getCoinAdapter("dash-core");
    const scoped = createCoinRegistry([
      {
        ...core,
        coinJoin: {
          ...core.coinJoin!,
          workerAdapterId: "optional-chain",
          label: "Optional chain",
        },
      },
    ]);
    const detector: WalletMatcherTargetDetector = () => [
      {
        id: "address-1",
        line: 1,
        input: "synthetic",
        normalized: "synthetic",
        network: "mainnet",
        adapterIds: ["optional-chain"],
      },
    ];
    expect(
      MatcherScope.targets("synthetic", "mainnet", detector, scoped, "dash", false)[0]?.adapterIds,
    ).toEqual(["optional-chain"]);
    expect(resolveCoinProtocol(scoped, "optional-chain")?.label).toBe("Optional chain");
    const excluded = createCoinRegistry([]);
    expect(resolveCoinProtocol(excluded, "dash-core-coinjoin")).toBeUndefined();
    expect(() => DashRuntimeRegistry.adapter("dash-core-coinjoin", excluded)).toThrow(
      /Unsupported/u,
    );
    const withoutOptionalCore = { ...core };
    delete withoutOptionalCore.coinJoin;
    const withoutOptional = createCoinRegistry([withoutOptionalCore]);
    expect(resolveCoinProtocol(withoutOptional, "dash-core-coinjoin")).toBeUndefined();
  });
});
