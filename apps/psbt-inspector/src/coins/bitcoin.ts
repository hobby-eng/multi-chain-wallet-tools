// Bitcoin's facts for the Inspector: Bitcoin Core's networks, and every PSBT field BIP-174, BIP-370,
// BIP-371 and BIP-373 register.
import { getBitcoinNetwork } from "@ckd/core/networks.js";
import type { CoinNetwork, InspectorCoin } from "../inspector-coin.js";

/** Regtest shares testnet's Base58 and BIP32 versions; only its Bech32 prefix differs. */
const REGTEST_WITNESS_HRP = "bcrt";

function network(name: "mainnet" | "testnet", witnessHrp?: string): CoinNetwork {
  const facts = getBitcoinNetwork(name);
  return {
    p2pkh: facts.p2pkh,
    p2sh: facts.p2sh,
    wif: facts.wif,
    versions: facts.versions,
    witnessHrp: witnessHrp ?? facts.bech32Hrp,
  };
}

export const BITCOIN: InspectorCoin = {
  id: "bitcoin",
  name: "Bitcoin",
  node: "Bitcoin Core",
  psbtFormat: "Bitcoin",
  ticker: "BTC",
  atomicUnit: "sat",
  maxMoney: 21_000_000n * 100_000_000n,
  networks: {
    mainnet: network("mainnet"),
    testnet: network("testnet"),
    regtest: network("testnet", REGTEST_WITNESS_HRP),
  },
  testnetLabel: "Testnet / Signet",
  witness: "taproot",
  // decodescript of a bare multisig with a pushed count or an OP_PUSHDATA key (node in the test).
  bareMultisigForms: { pushedCounts: true, anyKeyPush: true },
  relativeLocks: true,
  specialTransactions: false,
  signedVersion: false,
  replaceByFee: true,
  psbt: {
    versions: [0, 2],
    fields: { kind: "all" },
    utxo: "previous-transaction",
    schnorrPartialSignatures: false,
    musig: true,
  },
  message: null,
  policyWrappers: ["p2wsh", "p2sh", "p2tr", "p2tr-musig2"],
  multisigImport: { kind: "descriptors", cli: "bitcoin-cli" },
  descriptorScope: "full",
  bip38: true,
  paymentUriScheme: "bitcoin",
  // Bitcoin Core 28 and later: OP_1 <4e73>, an anchor anyone can spend (policy/policy.h).
  payToAnchor: true,
};
