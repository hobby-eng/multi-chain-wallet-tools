import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { HDKey } from "@scure/bip32";
import { bytesToHex, secp256k1 } from "@ckd/core/crypto.js";
import { buildConcreteMultisigWallet, buildRangedWallet } from "../src/multisig-wallet.js";
import { buildPolicy } from "../src/policy.js";

// Litecoin Core 0.21.5.8 refuses createwallet with descriptors=true ("Descriptor wallets not
// supported") and takes the same descriptors through importmulti into a blank watch-only legacy
// wallet; run on that node, each derived address is then watch-only and solvable.
const XPUB =
  "xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8";
const KEYS = [
  "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
  "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5",
];

describe("the multisig wallet imports a Litecoin policy as Litecoin Core 0.21 does", () => {
  it("creates a legacy watch-only wallet and imports the ranged descriptors with importmulti", () => {
    const wallet = buildRangedWallet({
      chain: "litecoin",
      network: "mainnet",
      required: 1,
      keyOrder: "bip67",
      wrapper: "p2wsh",
      accountXpubs: [XPUB],
      branches: [0, 1],
      startIndex: 0,
      endIndex: 4,
    });
    expect(wallet.importText).not.toMatch(/descriptors=true|importdescriptors/u);
    expect(wallet.importText).toContain(
      "litecoin-cli -named createwallet wallet_name=multisig-watch-only disable_private_keys=true blank=true load_on_startup=true",
    );
    // The receive and change descriptors as Litecoin Core 0.21.5.8's getdescriptorinfo writes them.
    const requests = JSON.parse(wallet.importJson) as Record<string, unknown>[];
    expect(requests).toEqual([
      {
        desc: `wsh(sortedmulti(1,${XPUB}/0/*))#5v9978q3`,
        range: [0, 4],
        timestamp: "now",
        internal: false,
        watchonly: true,
      },
      {
        desc: `wsh(sortedmulti(1,${XPUB}/1/*))#j0dq92t9`,
        range: [0, 4],
        timestamp: "now",
        internal: true,
        watchonly: true,
      },
    ]);
    expect(wallet.importText).toContain(
      `litecoin-cli -rpcwallet=multisig-watch-only importmulti '${JSON.stringify(requests)}'`,
    );
  });

  it("imports one concrete Litecoin policy with importmulti", () => {
    const wallet = buildConcreteMultisigWallet({
      chain: "litecoin",
      network: "testnet",
      required: 2,
      keyOrder: "bip67",
      wrapper: "p2sh",
      publicKeys: KEYS,
    });
    expect(wallet.importText).toMatch(
      /^litecoin-cli -testnet importmulti '\[\{"desc":"sh\(sortedmulti\(2,/u,
    );
    expect(wallet.importText).toContain('"watchonly":true');
    expect(wallet.importText).not.toContain("importdescriptors");
  });

  it("keeps the descriptor wallet import of Bitcoin Core", () => {
    const wallet = buildConcreteMultisigWallet({
      chain: "bitcoin",
      network: "mainnet",
      required: 2,
      keyOrder: "bip67",
      wrapper: "p2wsh",
      publicKeys: KEYS,
    });
    expect(wallet.importText).toMatch(/^bitcoin-cli importdescriptors '/u);
  });
});

// The wallets of the AUD-041 import runs (docs/audits/harnesses/0.2.0/AUD-041: matrix.test.mjs,
// boundary.test.mjs, imports.py, boundary.py): regtest wallets of the public generator multiples
// 1G…20G, and of the accounts m/48'/1'/7'/2' of the synthetic seeds 0x01…01 to 0x14…14 at index 7
// of both branches. Each hash is the SHA-256 of a request the audit sent to the node, with its
// answer: Litecoin Core 0.21.5.8 imported every request of 15 keys and refused every one of 16 to
// 20 ("Error adding script to wallet", then "Cannot have 17 keys in multisig"); Bitcoin Core 32.1
// and Dash Core 24.0.7 imported every request up to the construction limits.
const GENERATOR_MULTIPLES = Array.from({ length: 20 }, (_, index) =>
  bytesToHex(
    secp256k1.getPublicKey(
      Uint8Array.from({ length: 32 }, (_, byte) => (byte === 31 ? index + 1 : 0)),
    ),
  ),
);
const ACCOUNTS = Array.from(
  { length: 20 },
  (_, index) =>
    HDKey.fromMasterSeed(new Uint8Array(32).fill(index + 1), {
      private: 0x04358394,
      public: 0x043587cf,
    }).derive("m/48'/1'/7'/2'").publicExtendedKey,
);
const IMPORTED_AT_15_KEYS = {
  supplied: {
    fixed: "8af96a2b93b327c6a3dad59672b0a615f3b8171839fd88574b5256e9891bbab0",
    ranged: "a2e190eed074e14eaf33b0a7766655c48ab984cc2d5b5c75957ece4890aa0804",
  },
  bip67: {
    fixed: "f3ec13e88aaac5aaf677af9bd19a03a854322a85a7dac63a62606fbb9f70f70f",
    ranged: "c4871bd8aa1db819cf588f9d4533ab88d979aa0eeddbb06471f17bfc09baf197",
  },
} as const;
// The 2-of-16 and 2-of-20 BIP67 addresses whose signed spends Litecoin Core accepted.
const SPENT_ADDRESSES: Readonly<Record<number, string>> = {
  16: "rltc1qk29997syefc7dxqaar4fmpm9qe4p9dnth87wnqf5waa9psd5gtqsqsxud6",
  20: "rltc1qmeypxhvqjpratezevhsy2chr0qqv250hv745jmfx0cp087kyr97q3fhjmf",
};
const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

/** The fixed and ranged 2-of-`keys` P2WSH regtest wallets of the boundary run. */
function boundaryWallets(
  chain: "litecoin" | "bitcoin",
  keys: number,
  keyOrder: "supplied" | "bip67",
) {
  const request = { chain, network: "regtest", wrapper: "p2wsh", required: 2, keyOrder } as const;
  return {
    fixed: buildConcreteMultisigWallet({
      ...request,
      publicKeys: GENERATOR_MULTIPLES.slice(0, keys),
    }),
    ranged: buildRangedWallet({
      ...request,
      accountXpubs: ACCOUNTS.slice(0, keys),
      branches: [0, 1],
      startIndex: 7,
      endIndex: 7,
    }),
  };
}

describe("the multisig wallet offers only the imports its node takes (AUD-041-API001)", () => {
  for (const keyOrder of ["supplied", "bip67"] as const) {
    it(`gives the ${keyOrder} 15-key Litecoin requests that Litecoin Core 0.21.5.8 imported`, () => {
      const { fixed, ranged } = boundaryWallets("litecoin", 15, keyOrder);
      expect(sha256(fixed.importJson)).toBe(IMPORTED_AT_15_KEYS[keyOrder].fixed);
      expect(sha256(ranged.importJson)).toBe(IMPORTED_AT_15_KEYS[keyOrder].ranged);
      expect(fixed.importText).toContain(
        `importmulti '${JSON.stringify(JSON.parse(fixed.importJson))}'`,
      );
      expect(ranged.importText).toContain(
        `-rpcwallet=multisig-watch-only importmulti '${JSON.stringify(JSON.parse(ranged.importJson))}'`,
      );
    });

    it(`gives no ${keyOrder} Litecoin import of 16 to 20 keys, which Litecoin Core 0.21.5.8 refused`, () => {
      for (let keys = 16; keys <= 20; keys += 1) {
        const { fixed, ranged } = boundaryWallets("litecoin", keys, keyOrder);
        for (const wallet of [fixed, ranged]) {
          expect(wallet.importJson, `${keys} keys`).toBe("");
          expect(wallet.importText).toBe(
            `# Litecoin Core cannot import a multisig script of ${keys} keys: its legacy watch-only wallet takes at most 15. No import command is given.\n# The addresses, descriptors and scripts shown are still correct. Keep the descriptors, the scripts and every key origin, and confirm the addresses with every cosigner before funding.`,
          );
        }
        // The wallet itself is built as before: its addresses take spends (mature-litecoin.log).
        if (keyOrder === "bip67" && SPENT_ADDRESSES[keys] !== undefined)
          expect(fixed.address).toBe(SPENT_ADDRESSES[keys]);
        expect(ranged.rows).toHaveLength(2);
      }
    });
  }

  it("keeps the 20-key P2WSH imports that Bitcoin Core 32.1 took", () => {
    const keys = GENERATOR_MULTIPLES.slice(0, 20);
    const request = {
      chain: "bitcoin",
      network: "regtest",
      wrapper: "p2wsh",
      keyOrder: "bip67",
    } as const;
    const twoOfTwenty = buildConcreteMultisigWallet({ ...request, required: 2, publicKeys: keys });
    const twentyOfTwenty = buildConcreteMultisigWallet({
      ...request,
      required: 20,
      publicKeys: keys,
    });
    expect(sha256(twoOfTwenty.importJson)).toBe(
      "e4fe12881969d5a9b9cf3b30a0a8db9de20f3733db6def1b997145ad810a103a",
    );
    expect(sha256(twentyOfTwenty.importJson)).toBe(
      "c192a13c113aaf3edae6a1a0828439fce8b2f1c3b8d361b288b4b9806e343624",
    );
  });

  it("keeps the 15-of-15 P2SH imports that Litecoin Core and Dash Core took", () => {
    const keys = GENERATOR_MULTIPLES.slice(0, 15);
    const request = { wrapper: "p2sh", required: 15, keyOrder: "bip67", publicKeys: keys } as const;
    const litecoin = buildConcreteMultisigWallet({
      ...request,
      chain: "litecoin",
      network: "regtest",
    });
    const dash = buildConcreteMultisigWallet({ ...request, chain: "dash", network: "testnet" });
    expect(sha256(litecoin.importJson)).toBe(
      "310a7cf6a329dc5c350989144a864f8f52177220500289ee3321705513ab82e1",
    );
    expect(sha256(dash.importJson)).toBe(
      "2fb762e1423a39a4e06053b32c974edc07c37d3fbbd8e78e3c967ed6c288ccd0",
    );
  });

  it("says in the policy builder that Litecoin Core imports a 15-key policy and not a 16-key one", () => {
    const policy = (keys: number) =>
      buildPolicy({
        chain: "litecoin",
        network: "regtest",
        required: 2,
        publicKeys: GENERATOR_MULTIPLES.slice(0, keys),
        keyOrder: "bip67",
        lockKind: "none",
        lockValue: 0,
        bitcoinWrapper: "p2wsh",
      }).compatibility;
    expect(policy(15)).toBe(
      "Standard Litecoin multisig script. Importing this public-key descriptor into Litecoin Core is watch-only by itself; it signs only when the corresponding private keys are in that wallet.",
    );
    expect(policy(16)).toBe(
      "Standard Litecoin multisig script. Litecoin Core cannot import a multisig script of 16 keys: its legacy watch-only wallet takes at most 15. Keep the script, the public keys in their order and every key origin, and confirm each signer supports this script before funding.",
    );
  });
});
