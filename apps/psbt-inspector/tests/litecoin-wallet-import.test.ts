import { describe, expect, it } from "vitest";
import { buildConcreteMultisigWallet, buildRangedWallet } from "../src/multisig-wallet.js";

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
