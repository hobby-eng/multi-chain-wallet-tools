import { WatchOnlyFixtures } from "./watch-only-fixtures.js";
import { encodePlatformP2pkh } from "@ckd/coins/dash/platform.js";
import { deriveBitcoin } from "@ckd/coins/bitcoin/index.js";
import { expect, it, vi } from "vitest";
import { HDKey } from "@scure/bip32";
import { bech32m, createBase58check } from "@scure/base";
import { bytesToHex, encodeP2pkh, hash160, hexToBytes, sha256 } from "@ckd/core/crypto.js";
import { getDashNetwork } from "@ckd/core/networks.js";
import { descriptorChecksum } from "@ckd/export/descriptor.js";
import { BITCOIN_RECOVERY_ADAPTER } from "../src/coins/bitcoin/index.js";
import { ETHEREUM_RECOVERY_ADAPTER } from "../src/coins/ethereum/index.js";
import { DASH_RECOVERY_ADAPTER } from "../src/coins/dash/index.js";
import { assertWatchOnlyBatchInput, parseWatchOnlyLines } from "@ckd/recovery/watch-only.js";
import { createRecoveryExport } from "../src/export.js";
import { AddressGapTracker } from "../src/address-gap.js";
import { resultIncomplete } from "../src/wallet-result.js";

const {
  publicKey,
  config,
  adapters,
  context,
  scan,
  resolve: resolveWatchOnlyTargets,
} = WatchOnlyFixtures;
const hash = bytesToHex(hash160(hexToBytes(publicKey)));
const account = HDKey.fromMasterSeed(new Uint8Array(32).fill(7)).derive("m/44'/0'/0'");
const base58check = createBase58check(sha256);
function slip132(xpub: string, version: number): string {
  const payload = base58check.decode(xpub).slice();
  new DataView(payload.buffer, payload.byteOffset, payload.byteLength).setUint32(0, version, false);
  return base58check.encode(payload);
}
it("treats a plain curve key as compatible with every installed coin, not as a coin identifier", () => {
  for (const raw of [publicKey, `public-key:${publicKey}`, `0x${publicKey.toUpperCase()}`]) {
    expect(resolveWatchOnlyTargets(raw, adapters).map(({ adapterId }) => adapterId)).toEqual([
      "bitcoin",
      "ethereum",
      "dash",
    ]);
  }
  expect(
    resolveWatchOnlyTargets(publicKey, [DASH_RECOVERY_ADAPTER]).map(({ adapterId }) => adapterId),
  ).toEqual(["dash"]);
});
it("uses explicit formats and prefixes to narrow the coin without a selector", () => {
  expect(
    resolveWatchOnlyTargets(`ethereum-xpub:${account.publicExtendedKey}`, adapters).map(
      ({ adapterId }) => adapterId,
    ),
  ).toEqual(["ethereum"]);
  expect(
    resolveWatchOnlyTargets(`ethereum-xpub:${account.publicExtendedKey}`, adapters)[0]?.network,
  ).toBeUndefined();
  expect(
    resolveWatchOnlyTargets(`dash-core-xpub:${account.publicExtendedKey}`, adapters).map(
      ({ adapterId }) => adapterId,
    ),
  ).toEqual(["dash"]);
  expect(
    resolveWatchOnlyTargets(
      `dash-coinjoin-xpub:${account.deriveChild(0).publicExtendedKey}`,
      adapters,
    ).map(({ adapterId }) => adapterId),
  ).toEqual(["dash"]);
  const body = `wpkh([12345678/84h/0h/0h]${account.publicExtendedKey}/0/*)`;
  expect(
    resolveWatchOnlyTargets(`${body}#${descriptorChecksum(body)}`, adapters).map(
      ({ adapterId }) => adapterId,
    ),
  ).toEqual(["bitcoin"]);
  expect(resolveWatchOnlyTargets(`identity:${hash}`, adapters)[0]?.material.kind).toBe("identity");
  expect(() =>
    resolveWatchOnlyTargets(`bitcoin-xpub:${account.publicExtendedKey}`, [DASH_RECOVERY_ADAPTER]),
  ).toThrow(/edition/u);
});
it("preserves encoded networks and limits ambiguous xpubs to compatible derivation depths", () => {
  const ambiguous = resolveWatchOnlyTargets(account.publicExtendedKey, adapters);
  expect(ambiguous.map(({ adapterId }) => adapterId)).toEqual(["bitcoin", "ethereum", "dash"]);
  expect(
    ambiguous.every(({ ambiguity }) => ambiguity?.kind === "bip32" && ambiguity.depth === 3),
  ).toBe(true);
  expect(
    resolveWatchOnlyTargets(account.deriveChild(0).publicExtendedKey, adapters).map(
      ({ adapterId }) => adapterId,
    ),
  ).toEqual(["bitcoin", "ethereum"]);
  const testAccount = HDKey.fromMasterSeed(new Uint8Array(32).fill(8), {
    private: 0x04358394,
    public: 0x043587cf,
  }).derive("m/44'/1'/0'");
  const targets = resolveWatchOnlyTargets(testAccount.publicExtendedKey, adapters);
  expect(targets.map(({ adapterId }) => adapterId)).toEqual(["bitcoin", "dash"]);
  expect(targets.every(({ network }) => network === "testnet")).toBe(true);
});
it("uses SLIP-132 single-signature versions to select an exact Bitcoin script family", async () => {
  const ypub = slip132(account.publicExtendedKey, 0x049d7cb2);
  const zpub = slip132(account.publicExtendedKey, 0x04b24746);
  for (const [encoded, label] of [
    [ypub, "Nested SegWit"],
    [zpub, "Native SegWit"],
  ] as const) {
    const targets = resolveWatchOnlyTargets(encoded, adapters);
    expect(targets).toHaveLength(1);
    expect(targets[0]).toMatchObject({ adapterId: "bitcoin", network: "mainnet" });
    expect(targets[0]?.material.detectionLabel).toContain(label);
    const queries: string[] = [];
    await scan(
      BITCOIN_RECOVERY_ADAPTER,
      encoded,
      context({
        utxoAddresses: async (_network, addresses) => {
          queries.push(...addresses);
          return addresses.map((address) => ({ address, balance: "0", transactionCount: 0 }));
        },
      }),
    );
    expect(queries).toHaveLength(2); // receive + change, one exact script family
  }
});
it("rejects invalid curve points, broken checksums and master xpubs locally", () => {
  expect(() => resolveWatchOnlyTargets(`02${"f".repeat(64)}`, adapters)).toThrow(/curve/u);
  const broken =
    account.publicExtendedKey.slice(0, -1) + (account.publicExtendedKey.endsWith("1") ? "2" : "1");
  expect(() => resolveWatchOnlyTargets(broken, adapters)).toThrow(/checksum/u);
  expect(() =>
    resolveWatchOnlyTargets(
      HDKey.fromMasterSeed(new Uint8Array(32).fill(9)).publicExtendedKey,
      adapters,
    ),
  ).toThrow(/master/u);
});
it.each([
  [0x049d7cb2, "mainnet", "Nested SegWit"],
  [0x04b24746, "mainnet", "Native SegWit"],
  [0x044a5262, "testnet", "Nested SegWit"],
  [0x045f1cf6, "testnet", "Native SegWit"],
] as const)(
  "preserves prefixed SLIP132 metadata and scans its encoded network (%s)",
  async (version, network, family) => {
    const encoded = slip132(account.publicExtendedKey, version);
    const bare = resolveWatchOnlyTargets(encoded, adapters)[0]!;
    const prefixed = resolveWatchOnlyTargets(`bitcoin-xpub:${encoded}`, adapters)[0]!;
    expect(prefixed.network).toBe(network);
    expect(prefixed.material).toEqual(bare.material);
    expect(prefixed.material.detectionLabel).toContain(family);
    const query = vi.fn(async (_network, addresses: string[]) =>
      addresses.map((address) => ({ address, balance: "0", transactionCount: 0 })),
    );
    await BITCOIN_RECOVERY_ADAPTER.scanWatchOnly!(
      { ...prefixed.material, id: "encoded", label: "encoded" },
      { ...config, network: prefixed.network ?? "mainnet" },
      context({ utxoAddresses: query }),
    );
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls.every(([queriedNetwork]) => queriedNetwork === network)).toBe(true);
  },
);
// AUD-042-API006: a descriptor's key encodes its network as a bare xpub or tpub does, and that
// network wins over the selector for each line of a batch; input without one follows the selector.
it("scans each descriptor of a mixed batch on its key's network, whatever the selector", async () => {
  const testAccount = HDKey.fromMasterSeed(new Uint8Array(32).fill(8), {
    private: 0x04358394,
    public: 0x043587cf,
  }).derive("m/84'/1'/0'");
  const descriptor = (xpub: string, coinType: number) => {
    const body = `wpkh([12345678/84h/${coinType}h/0h]${xpub}/0/*)`;
    return `${body}#${descriptorChecksum(body)}`;
  };
  const mainnetKey = HDKey.fromMasterSeed(new Uint8Array(32).fill(7)).derive(
    "m/84'/0'/0'",
  ).publicExtendedKey;
  const batch = [
    [descriptor(mainnetKey, 0), "mainnet"],
    [descriptor(testAccount.publicExtendedKey, 1), "testnet"],
  ] as const;
  for (const selector of ["mainnet", "testnet"] as const) {
    for (const [line, encoded] of batch) {
      const [target] = resolveWatchOnlyTargets(line, adapters);
      expect(target).toMatchObject({ adapterId: "bitcoin", network: encoded });
      const query = vi.fn(async (_network, addresses: string[]) =>
        addresses.map((address) => ({ address, balance: "0", transactionCount: 0 })),
      );
      // The controller scans each line on its target's network, the selector's only without one.
      const result = await BITCOIN_RECOVERY_ADAPTER.scanWatchOnly!(
        { ...target!.material, id: "descriptor", label: "descriptor" },
        { ...config, network: target!.network ?? selector },
        context({ utxoAddresses: query }),
      );
      expect(result.network).toBe(encoded);
      expect(new Set(query.mock.calls.map(([queried]) => queried))).toEqual(new Set([encoded]));
    }
  }
  expect(resolveWatchOnlyTargets(publicKey, adapters)[0]?.network).toBeUndefined();
});
it("rejects secret material anywhere in a batch, including prefixed private payloads", () => {
  for (const secret of [
    account.privateExtendedKey,
    "11".repeat(32),
    `public-key:${"11".repeat(32)}`,
    "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
  ]) {
    expect(() => assertWatchOnlyBatchInput(`${publicKey}\n${secret}`)).toThrow(/Private/u);
  }
});
it("checks known Bitcoin addresses and exports a funded public key without blocking the report", async () => {
  const queries: string[] = [];
  const ctx = context({
    utxoAddresses: async (_network, addresses) => {
      queries.push(...addresses);
      return addresses.map((address) => ({
        address,
        balance: address === "1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH" ? "100" : "0",
        transactionCount: 1,
      }));
    },
  });
  const result = await scan(BITCOIN_RECOVERY_ADAPTER, publicKey, ctx);
  expect(queries).toContain("1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH");
  expect(queries).toContain("1EHNa6Q4Jz2uvNExL497mE43ikXhwF6kZm");
  expect(queries).toHaveLength(5);
  expect(queries.join()).not.toContain(publicKey);
  expect(result.sections[0]?.findings).toHaveLength(1);
  for (const format of ["csv", "json"] as const)
    expect(() =>
      ctx.sessionSecretGuard!.assertPublic(createRecoveryExport([result], format).text, "export"),
    ).not.toThrow();
});
it("derives the known Ethereum address locally and sends only the address", async () => {
  const evmAccounts = vi.fn(async (_coin: string, _network, addresses: string[]) => ({
    chainId: "1",
    blockNumber: "100",
    entries: addresses.map((address) => ({ address, balance: "0", nonce: "0" })),
  }));
  const result = await scan(ETHEREUM_RECOVERY_ADAPTER, publicKey, context({ evmAccounts }));
  expect(evmAccounts.mock.calls[0]?.[0]).toBe("ethereum");
  expect(evmAccounts.mock.calls[0]?.[2]).toEqual(["0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf"]);
  expect(result.sections[0]?.scanned).toBe(1);
});
it.each([
  ["one block", ["71000", "71000"], "block 71000"],
  ["rising blocks", ["71000", "71001"], "blocks 71000–71001"],
  ["falling blocks", ["71001", "71000"], "blocks 71000–71001"],
] as const)(
  "names the %s of an EVM branch's account batches in its proof and both exports (AUD-039-API003)",
  async (_case, blocks, named) => {
    const branch = HDKey.fromMasterSeed(new Uint8Array(32).fill(7)).derive("m/44'/60'/0'/0");
    // 101 addresses take two batches, each answered at its own block.
    const evmAccounts = vi.fn(async (_coin: string, _network, addresses: string[]) => ({
      chainId: "1",
      blockNumber: blocks[Math.min(evmAccounts.mock.calls.length - 1, 1)]!,
      entries: addresses.map((address) => ({ address, balance: "0", nonce: "0" })),
    }));
    const result = await scan(
      ETHEREUM_RECOVERY_ADAPTER,
      branch.publicExtendedKey,
      context({ evmAccounts }),
      { ...config, minimumCount: 101 },
    );
    expect(evmAccounts).toHaveBeenCalledTimes(2);
    const proof = `JSON-RPC state at ${named} · chain id 1`;
    expect(result.sections[0]?.proof).toContain(proof);
    for (const format of ["json", "csv"] as const)
      expect(createRecoveryExport([result], format).text).toContain(proof);
  },
);
it("keeps xpubs out of queries and exports, while deriving address batches", async () => {
  const queries: string[] = [];
  const ctx = context({
    utxoAddresses: async (_network, addresses) => {
      queries.push(...addresses);
      return addresses.map((address) => ({ address, balance: "0", transactionCount: 0 }));
    },
  });
  const result = await scan(BITCOIN_RECOVERY_ADAPTER, account.publicExtendedKey, ctx);
  expect(queries.length).toBe(8);
  expect(queries.join()).not.toContain(account.publicExtendedKey);
  expect(createRecoveryExport([result], "json").text).not.toContain(account.publicExtendedKey);
  expect(() => ctx.sessionSecretGuard!.assertPublic(account.publicExtendedKey, "export")).toThrow(
    /Blocked/u,
  );
});
it.each(["h", "'"])(
  "preserves %s descriptor paths in funded findings and exports for every script family and branch",
  async (marker) => {
    const seed = new Uint8Array(32).fill(33);
    for (const mode of ["legacy", "nested-segwit", "native-segwit", "taproot"] as const) {
      for (const branch of [0, 1]) {
        const derived = deriveBitcoin(mode, {
          seed,
          network: "mainnet",
          account: 0,
          branch,
          start: 17,
          count: 1,
        });
        const expectedAddress = derived.rows[0]!.basic.find(({ key }) => key === "address")!.value;
        const body = derived
          .accountDescriptors!.publicText.split("\n")
          [branch]!.split("#")[0]!
          .replace(/\[[^\]]+\]/u, (origin) => origin.replaceAll("h", marker));
        const descriptor = `${body}#${descriptorChecksum(body)}`;
        const result = await scan(
          BITCOIN_RECOVERY_ADAPTER,
          descriptor,
          context({
            utxoAddresses: async (_network, addresses) =>
              addresses.map((address) => ({
                address,
                balance: address === expectedAddress ? "100" : "0",
                transactionCount: address === expectedAddress ? 1 : 0,
              })),
          }),
          { ...config, minimumCount: 18 },
        );
        const expectedPath = `descriptor/${branch}/17`;
        expect(result.sections[0]?.findings).toHaveLength(1);
        expect(result.sections[0]?.findings[0]).toMatchObject({ title: expectedAddress });
        expect(result.sections[0]?.findings[0]?.fields).toContainEqual({
          label: "Relative derivation path",
          value: expectedPath,
          copyable: true,
        });
        for (const format of ["json", "csv"] as const) {
          expect(createRecoveryExport([result], format).text).toContain(expectedPath);
        }
      }
    }
    seed.fill(0);
  },
);
it("allows an explicit Identity hash lookup and converts Core duffs and Platform credits correctly", async () => {
  const identity = {
    identities: [
      { identifier: "123456789ABCDEFGHJKLMNPQRSTUV", balance: "100000000000", revision: "0" },
    ],
    metadata: { height: "1", protocolVersion: 1, coreChainLockedHeight: 1, timeMs: "1" },
    proofQueries: 1,
    dapiDurationsMs: [1],
  };
  const query = vi.fn(async () => identity);
  const ctx = context({
    coreStatus: async () => ({ status: "ok" }),
    coreTip: async () => ({ resultSet: [{ height: 1 }] }),
    coreAddressInfo: async (_network, addresses) =>
      addresses.map((address, i) => ({
        address,
        balance: i === 0 ? "100000000" : "0",
        txCount: 1,
      })),
    platformAddresses: async () => ({
      entries: [[`00${hash}`, { balance: "100000000000", nonce: "1" }]],
      metadata: { height: "1", protocolVersion: 1, coreChainLockedHeight: 1, timeMs: "1" },
    }),
    platformIdentityByPublicKeyHash: query,
  });
  const result = await scan(DASH_RECOVERY_ADAPTER, publicKey, ctx);
  expect(result.overview.find(({ label }) => label === "Total located value")?.value).toBe(
    "3 DASH",
  );
  const exact = await scan(DASH_RECOVERY_ADAPTER, `identity:${hash}`, ctx);
  expect(exact.sections[0]?.findings).toHaveLength(1);
  expect(() =>
    ctx.sessionSecretGuard!.assertPublic(createRecoveryExport([exact], "json").text, "export"),
  ).not.toThrow();
});
it("preserves Core findings when Platform services are unavailable", async () => {
  const result = await scan(
    DASH_RECOVERY_ADAPTER,
    publicKey,
    context({
      coreStatus: async () => ({ status: "ok" }),
      coreTip: async () => ({ resultSet: [{ height: 1 }] }),
      coreAddressInfo: async (_network, addresses) =>
        addresses.map((address) => ({ address, balance: "100", txCount: 1 })),
    }),
  );
  expect(result.sections.find(({ id }) => id === "core")?.findings).toHaveLength(2);
  expect(result.sections.find(({ id }) => id === "platform")?.state).toBe("failed");
  expect(result.sections.find(({ id }) => id === "identity")?.state).toBe("failed");
  expect(result.warnings.some((warning) => warning.includes("was not checked"))).toBe(true);
  expect(createRecoveryExport([result], "csv").text).toContain("was not checked");
});
it("recognizes a multiline Dash viewing bundle and its embedded network", () => {
  const raw = JSON.stringify(
    {
      format: "dash-shielded-viewing-bundle",
      version: 1,
      network: "testnet",
      fullViewingKey: "12".repeat(96),
    },
    null,
    2,
  );
  expect(parseWatchOnlyLines(raw)).toEqual([raw]);
  const targets = resolveWatchOnlyTargets(raw, adapters);
  expect(targets).toHaveLength(1);
  expect(targets[0]?.adapterId).toBe("dash");
  expect(targets[0]?.network).toBe("testnet");
});

it.each([0, 1])(
  "derives Dash L2 payment addresses from DIP17 class %i xpub and keeps credits intact",
  async (classIndex) => {
    const keyClass = HDKey.fromMasterSeed(new Uint8Array(32).fill(7)).derive(
      `m/9'/5'/17'/0'/${classIndex}'`,
    );
    const childHash = hash160(keyClass.deriveChild(0).publicKey!);
    const address = encodePlatformP2pkh(childHash, "dash");
    const publicXpub = keyClass.publicExtendedKey;
    expect(() => resolveWatchOnlyTargets(publicXpub, [DASH_RECOVERY_ADAPTER])).toThrow(
      /does not encode its hardened ancestry/u,
    );
    const queries: string[] = [];
    const ctx = context({
      platformAddresses: async (_network, addresses) => {
        queries.push(...addresses);
        return {
          // Every queried key has either proved account data or explicit proved absence.
          entries: addresses.map((queried): [string, { balance: string; nonce: string } | null] => {
            const hash = bech32m.fromWords(bech32m.decode(queried).words).slice(1);
            return [
              `00${bytesToHex(hash)}`,
              queried === address ? { balance: "100000000001", nonce: "1" } : null,
            ];
          }),
          metadata: { height: "1", protocolVersion: 1, coreChainLockedHeight: 1, timeMs: "1" },
        };
      },
    });
    const result = await scan(DASH_RECOVERY_ADAPTER, `dash-platform-xpub:${publicXpub}`, ctx);
    expect(result.sections[0]?.findings[0]).toMatchObject({
      title: address,
      balanceAtomic: 100000000001n,
      balanceLabel: "1.00000000001 DASH",
    });
    expect(queries).toHaveLength(21);
    expect(queries.join()).not.toContain(publicXpub);
    expect(createRecoveryExport([result], "json").text).not.toContain(publicXpub);
  },
);

// AUD-042-DOC003: the README said a bare depth-4 key was read as a Core branch; the code refuses it.
it("reads a bare Dash xpub at depth 3 as a Core account and asks a depth-4 one for its family", () => {
  const root = HDKey.fromMasterSeed(new Uint8Array(32).fill(10));
  const accountXpub = root.derive("m/44'/5'/0'").publicExtendedKey;
  const branchXpub = root.derive("m/44'/5'/0'/0").publicExtendedKey;
  expect(resolveWatchOnlyTargets(accountXpub, [DASH_RECOVERY_ADAPTER])[0]?.material).toMatchObject({
    kind: "dash-core-xpub",
    detectionLabel: "Dash Core · candidate account xpub",
  });
  // A depth-4 key may be a Core branch or a Mobile CoinJoin account.
  expect(() => resolveWatchOnlyTargets(branchXpub, [DASH_RECOVERY_ADAPTER])).toThrow(
    "A Dash xpub at depth 4 does not encode its hardened ancestry. Prefix it with dash-core-xpub:",
  );
  expect(
    resolveWatchOnlyTargets(`dash-core-xpub:${branchXpub}`, [DASH_RECOVERY_ADAPTER])[0]?.material
      .kind,
  ).toBe("dash-core-xpub");
});

it("scans explicitly labelled Dash Core branch xpubs at relative child indices", async () => {
  const branch = HDKey.fromMasterSeed(new Uint8Array(32).fill(10)).derive("m/44'/5'/0'/0");
  const expectedHash = hash160(branch.deriveChild(0).publicKey!);
  const expectedAddress = createBase58check(sha256).encode(new Uint8Array([0x4c, ...expectedHash]));
  const queried: string[] = [];
  const result = await scan(
    DASH_RECOVERY_ADAPTER,
    `dash-core-xpub:${branch.publicExtendedKey}`,
    context({
      coreStatus: async () => ({ status: "ok" }),
      coreTip: async () => ({ resultSet: [{ height: 1 }] }),
      coreAddressInfo: async (_network, addresses) => {
        queried.push(...addresses);
        return addresses.map((address) => ({ address, balance: "0", txCount: 0 }));
      },
    }),
  );
  expect(queried).toEqual([expectedAddress]);
  expect(result.sections[0]?.description).toContain("branch xpub at depth 4");
});

it("scans explicitly labelled DIP9 branch xpubs without routing them to Platform", async () => {
  const branch = HDKey.fromMasterSeed(new Uint8Array(32).fill(11)).derive("m/9'/5'/4'/0'/0");
  const expectedHash = hash160(branch.deriveChild(0).publicKey!);
  const expectedAddress = createBase58check(sha256).encode(new Uint8Array([0x4c, ...expectedHash]));
  const queried: string[] = [];
  const result = await scan(
    DASH_RECOVERY_ADAPTER,
    `dash-coinjoin-xpub:${branch.publicExtendedKey}`,
    context({
      coreStatus: async () => ({ status: "ok" }),
      coreTip: async () => ({ resultSet: [{ height: 1 }] }),
      coreAddressInfo: async (_network, addresses) => {
        queried.push(...addresses);
        return addresses.map((address) => ({ address, balance: "0", txCount: 0 }));
      },
    }),
  );
  expect(queried).toEqual([expectedAddress]);
  expect(result.sections[0]).toMatchObject({
    id: "coinjoin",
    title: "Dash Mobile CoinJoin · DIP9 watch-only addresses",
  });
});

it("applies the same DIP9 branch scan to a testnet tpub", async () => {
  const network = getDashNetwork("testnet");
  const branch = HDKey.fromMasterSeed(new Uint8Array(32).fill(12), network.versions).derive(
    "m/9'/1'/4'/0'/0",
  );
  const expectedAddress = encodeP2pkh(hash160(branch.deriveChild(0).publicKey!), network.p2pkh);
  const queried: string[] = [];
  await scan(
    DASH_RECOVERY_ADAPTER,
    `dash-coinjoin-xpub:${branch.publicExtendedKey}`,
    context({
      coreStatus: async () => ({ status: "ok" }),
      coreTip: async () => ({ resultSet: [{ height: 1 }] }),
      coreAddressInfo: async (_network, addresses) => {
        queried.push(...addresses);
        return addresses.map((address) => ({ address, balance: "0", txCount: 0 }));
      },
    }),
    { ...config, network: "testnet" },
  );
  expect(branch.publicExtendedKey.startsWith("tpub")).toBe(true);
  expect(queried).toEqual([expectedAddress]);
});

it("checks the original checksum before deriving an apostrophe-origin descriptor", async () => {
  const body = `wpkh([00000000/84h/0h/0h]${account.publicExtendedKey}/0/*)`;
  const apostrophe = body.replaceAll("/84h/0h/0h", "/84'/0'/0'");
  await expect(
    scan(BITCOIN_RECOVERY_ADAPTER, `${apostrophe}#${descriptorChecksum(body)}`, context()),
  ).rejects.toThrow("checksum");
});

it.each(["mainnet", "testnet"] as const)(
  "scans explicit legacy account and branch keys on %s",
  async (networkName) => {
    const network = getDashNetwork(networkName);
    const root = HDKey.fromMasterSeed(new Uint8Array(32).fill(27), network.versions);
    const node = root.derive("m/7'");
    const address = (branch: number) =>
      encodeP2pkh(hash160(root.derive(`m/7'/${branch}/0`).publicKey!), network.p2pkh);
    for (const branch of [null, 0, 1]) {
      const publicNode = branch === null ? node : node.deriveChild(branch);
      const queried: string[] = [];
      const result = await scan(
        DASH_RECOVERY_ADAPTER,
        `dash-legacy-xpub:${publicNode.publicExtendedKey}`,
        context({
          coreStatus: async () => ({ status: "ok" }),
          coreTip: async () => ({ resultSet: [{ height: 1 }] }),
          coreAddressInfo: async (_network, addresses) => {
            queried.push(...addresses);
            return addresses.map((address) => ({ address, balance: "0", txCount: 0 }));
          },
        }),
        { ...config, network: networkName },
      );
      expect(queried).toEqual(branch === null ? [address(0), address(1)] : [address(branch)]);
      expect(result.sections[0]?.id).toBe("legacyCore");
      expect(createRecoveryExport([result], "json").text).not.toContain(
        publicNode.publicExtendedKey,
      );
      expect(() =>
        resolveWatchOnlyTargets(publicNode.publicExtendedKey, [DASH_RECOVERY_ADAPTER]),
      ).toThrow();
    }
    expect(() =>
      assertWatchOnlyBatchInput(`dash-legacy-xpub:${node.privateExtendedKey}`),
    ).toThrow();
    await expect(
      scan(
        DASH_RECOVERY_ADAPTER,
        `dash-legacy-xpub:${node.derive("m/0/0").publicExtendedKey}`,
        context(),
        {
          ...config,
          network: networkName,
        },
      ),
    ).rejects.toThrow("depth");
    root.wipePrivateData();
    node.wipePrivateData();
  },
);

it("does not treat inherited object properties as supported prefixes", () => {
  expect(() => resolveWatchOnlyTargets("constructor:abc", adapters)).toThrow("No supported scan");
});
it.each([BITCOIN_RECOVERY_ADAPTER, ETHEREUM_RECOVERY_ADAPTER, DASH_RECOVERY_ADAPTER])(
  "rejects an out-of-range address count before $id sends requests",
  async (adapter) => {
    await expect(
      scan(adapter, publicKey, context(), { ...config, minimumCount: 2147483649 }),
    ).rejects.toThrow("1 to 2147483648");
  },
);

it.each(["mainnet", "testnet"] as const)(
  "scans the exact Dash descriptor branch on %s and rejects altered origins/checksums",
  async (network) => {
    const net = getDashNetwork(network);
    const root = HDKey.fromMasterSeed(new Uint8Array(32).fill(12), net.versions);
    const account = root.derive(`m/44'/${net.coinType}'/7'`);
    const body = `pkh([12345678/44h/${net.coinType}h/7h]${account.publicExtendedKey}/1/*)`;
    const descriptor = `${body}#${descriptorChecksum(body)}`;
    const expected = encodeP2pkh(
      hash160(account.deriveChild(1).deriveChild(0).publicKey!),
      net.p2pkh,
    );
    const queried: string[] = [];
    const result = await scan(
      DASH_RECOVERY_ADAPTER,
      `dash-descriptor:${descriptor}`,
      context({
        coreStatus: async () => ({ status: "ok" }),
        coreTip: async () => ({ resultSet: [{ height: 1 }] }),
        coreAddressInfo: async (_network, addresses) => {
          queried.push(...addresses);
          return addresses.map((address) => ({
            address,
            balance: address === expected ? "1" : "0",
            txCount: address === expected ? 1 : 0,
          }));
        },
      }),
      { ...config, network },
    );
    expect(queried[0]).toBe(expected);
    expect(result.sections[0]!.findings[0]!.fields).toContainEqual({
      label: "Descriptor derivation path",
      value: `m/44'/${net.coinType}'/7'/1/0`,
      copyable: true,
    });
    // R64 L-3: the descriptor names its branch, so the section and findings say which.
    expect(result.sections[0]!.description).toBe(
      "The descriptor names its account's internal branch (/1/i), whose address indices derive without a seed.",
    );
    expect(result.sections[0]!.findings[0]!.subtitle).toBe("Internal address #0");
    expect(result.sections[0]!.findings[0]!.fields).toContainEqual({
      label: "Relative derivation path",
      value: "<account xpub>/1/0",
      copyable: true,
    });
    // Each export keeps both paths: the CSV's path column the first, its metadata the other.
    const descriptorPath = `m/44'/${net.coinType}'/7'/1/0`;
    for (const format of ["json", "csv"] as const) {
      const text = createRecoveryExport([result], format).text;
      expect(text).toContain("<account xpub>/1/0");
      expect(text).toContain(descriptorPath);
    }
    expect(createRecoveryExport([result], "csv").text).toContain(
      `Descriptor derivation path: ${descriptorPath}`,
    );
    const bare = resolveWatchOnlyTargets(descriptor, adapters);
    expect(bare).toHaveLength(2);
    expect(bare.every((target) => target.ambiguity !== undefined)).toBe(true);
    expect(resolveWatchOnlyTargets(`dash-descriptor:${descriptor}`, adapters)).toHaveLength(1);
    const wrongOrigin = body.replace("/7h]", "/8h]");
    expect(() =>
      resolveWatchOnlyTargets(
        `dash-descriptor:${wrongOrigin}#${descriptorChecksum(wrongOrigin)}`,
        adapters,
      ),
    ).toThrow(/child index/u);
    const wrongSum = descriptor.slice(0, -1) + (descriptor.endsWith("q") ? "p" : "q");
    expect(() => resolveWatchOnlyTargets(`dash-descriptor:${wrongSum}`, adapters)).toThrow(
      /checksum/u,
    );
    const privateBody = body.replace(account.publicExtendedKey, account.privateExtendedKey);
    expect(() =>
      resolveWatchOnlyTargets(
        `dash-descriptor:${privateBody}#${descriptorChecksum(privateBody)}`,
        adapters,
      ),
    ).toThrow();
  },
);

it.each(["m/7'", "m/9'/5'/4'/7'"])(
  "recognizes non-BIP44 Dash descriptor origin %s without deriving a different family",
  (path) => {
    const account = HDKey.fromMasterSeed(new Uint8Array(32).fill(13)).derive(path);
    const body = `pkh([12345678${path.slice(1)}]${account.publicExtendedKey}/0/*)`;
    const target = resolveWatchOnlyTargets(
      `dash-descriptor:${body}#${descriptorChecksum(body)}`,
      adapters,
    )[0]!;
    expect(target.material.kind).toBe(path === "m/7'" ? "dash-legacy-xpub" : "dash-coinjoin-xpub");
    expect(target.material.value).toBe(account.deriveChild(0).publicExtendedKey);
  },
);

it.each([
  ["Bitcoin account xpub", () => BITCOIN_RECOVERY_ADAPTER, () => account.publicExtendedKey],
  [
    "Dash Core branch xpub",
    () => DASH_RECOVERY_ADAPTER,
    () =>
      `dash-core-xpub:${HDKey.fromMasterSeed(new Uint8Array(32).fill(10)).derive("m/44'/5'/0'/0").publicExtendedKey}`,
  ],
])(
  "reports a %s scan whose post-use gap was cut short as partial, in exports too (AUD-035-FUN006)",
  async (_name, adapter, input) => {
    // A watch-only key's addresses start at index 0, so a test cannot reach the end of the index
    // space without deriving 2^31 of them: the tracker says that it was, as it does for a used
    // address at 2,147,483,647 (discovery-scanner-security.test.ts), and as an EVM seed scan from
    // account 2^31 − 25 reaches it (evm-networks.test.ts). What this checks is each section's report.
    const truncated = vi
      .spyOn(AddressGapTracker.prototype, "truncated", "get")
      .mockReturnValue(true);
    try {
      const result = await scan(
        adapter(),
        input(),
        context({
          utxoAddresses: async (_network, addresses) =>
            addresses.map((address) => ({ address, balance: "0", transactionCount: 0 })),
          coreStatus: async () => ({ status: "ok" }),
          coreTip: async () => ({ resultSet: [{ height: 1 }] }),
          coreAddressInfo: async (_network, addresses) =>
            addresses.map((address) => ({ address, balance: "0", txCount: 0 })),
        }),
      );
      expect(result.sections[0]?.state).toBe("partial");
      expect(resultIncomplete(result)).toBe(true);
      expect(JSON.parse(createRecoveryExport([result], "json").text)).toMatchObject({
        results: [{ sections: [{ state: "partial" }] }],
      });
      expect(createRecoveryExport([result], "csv").text).toContain("partial");
    } finally {
      truncated.mockRestore();
    }
  },
);
