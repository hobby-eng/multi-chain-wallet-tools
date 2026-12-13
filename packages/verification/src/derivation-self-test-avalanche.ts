import { hexToBytes } from "@ckd/core/crypto.js";
import { clearDerivationResult } from "@ckd/core/secrets.js";
import { AVALANCHE_COIN_ADAPTERS } from "@ckd/coins/adapters/avalanche.js";
import { avalancheDerivation } from "@ckd/coins/avalanche/index.js";
import { ABANDON_ABOUT_SEED_HEX, expectEqual, firstAddressOf, resultValue } from "./helpers.js";
import { singleKeyCoinSelfTest } from "./single-key-coin-self-test.js";

// The first addresses of the public phrase "abandon … about": the C-Chain's is the MetaMask address
// at m/44'/60'/0'/0/0 that every EVM coin shares; the X-Chain's and P-Chain's are bip_utils'
// (tests/bip/bip44/test_bip44.py, at 5018581f) and hdwallet.js's (tests/data/json/
// cryptocurrencies.json), with bip_utils' account key m/44'/9000'/0'. test/oracles/
// avalanche_oracle.py recomputes each of them, and the checks below, independently.

/** The name of the Fuji testnet check. */
const FUJI_CHECK = "Avalanche X-Chain Fuji testnet address";

/**
 * The Fuji form of the X-Chain's first address: Keystone's firmware test encodes the same 20
 * bytes as "fuji1p9575chzhvcwvmvzaqh7yeld76r3af0h3x77mq" (rust/apps/avalanche/src/address.rs, at
 * 4237f81b).
 */
function checkFuji(): string {
  const derive = avalancheDerivation("avalanche-x-chain");
  if (derive === undefined) throw new Error(`Cryptographic self-test failed: ${FUJI_CHECK}.`);
  const result = derive(firstAddressOf(hexToBytes(ABANDON_ABOUT_SEED_HEX), "mainnet"));
  try {
    expectEqual(
      FUJI_CHECK,
      resultValue(result, "fujiAddress"),
      "X-fuji1p9575chzhvcwvmvzaqh7yeld76r3af0h3x77mq",
    );
  } finally {
    clearDerivationResult(result);
  }
  return FUJI_CHECK;
}

/** The name of the Ledger Avalanche app's check. */
const LEDGER_CHECK = "Avalanche P-Chain · Ledger Avalanche app vector";

/**
 * The Ledger Avalanche app's own vector: the phrase "equip will roof matter pink blind book
 * anxiety banner elbow sun young" gives P-avax1tlq4m9js4ckqvz9umfz7tjxna3yysm79r2jz8e at
 * m/44'/9000'/0'/0/0 (LedgerHQ/app-avalanche tests_zemu/tests/common.ts and addr.test.ts, at
 * de04642d). The phrase's BIP39 seed below is test/oracles/avalanche_oracle.py's, which derives it
 * from the words, so that the worker needs no word list.
 */
function checkLedgerVector(): string {
  const derive = avalancheDerivation("avalanche-p-chain");
  if (derive === undefined) throw new Error(`Cryptographic self-test failed: ${LEDGER_CHECK}.`);
  const seed = hexToBytes(
    "ed2f664e65b5ef0dd907ae15a2788cfc98e41970bc9fcb46f5900f6919862075" +
      "e721f37212304a56505dab99b001cc8907ef093b7c5016a46b50c01cc3ec1cac",
  );
  try {
    const result = derive(firstAddressOf(seed, "mainnet"));
    try {
      expectEqual(
        LEDGER_CHECK,
        resultValue(result, "address"),
        "P-avax1tlq4m9js4ckqvz9umfz7tjxna3yysm79r2jz8e",
      );
    } finally {
      clearDerivationResult(result);
    }
  } finally {
    seed.fill(0);
  }
  return LEDGER_CHECK;
}

/** The account key m/44'/9000'/0' that the X-Chain and P-Chain share. */
const XP_ACCOUNT_XPUB =
  "xpub6BqVigHfL2TNNs8HyeEHn4JFFyTw1vL8kC5ZhzBhrhDbQ3FhgakpivT97Cd7oVCJiAwiqWu313vKMZMwCghXgSVDnYR3FrYzTz24yY3nFHR";

/** Avalanche's worker vectors, for every edition and selective build that has it. */
export const runAvalancheDerivationSelfTest = singleKeyCoinSelfTest({
  group: "Avalanche",
  adapters: AVALANCHE_COIN_ADAPTERS,
  derivation: avalancheDerivation,
  vectors: [
    {
      adapterId: "avalanche-c-chain",
      path: "m/44'/60'/0'/0/0",
      address: "0x9858EfFD232B4033E47d90003D41EC34EcaEda94",
      accountXpub:
        "xpub6DCoCpSuQZB2jawqnGMEPS63ePKWkwWPH4TU45Q7LPXWuNd8TMtVxRrgjtEshuqpK3mdhaWHPFsBngh5GFZaM6si3yZdUsT8ddYM3PwnATt",
    },
    {
      adapterId: "avalanche-x-chain",
      path: "m/44'/9000'/0'/0/0",
      address: "X-avax1p9575chzhvcwvmvzaqh7yeld76r3af0ha56phl",
      accountXpub: XP_ACCOUNT_XPUB,
    },
    {
      adapterId: "avalanche-p-chain",
      path: "m/44'/9000'/0'/0/0",
      address: "P-avax1p9575chzhvcwvmvzaqh7yeld76r3af0ha56phl",
      accountXpub: XP_ACCOUNT_XPUB,
    },
  ],
  checks: [checkFuji, checkLedgerVector],
});
