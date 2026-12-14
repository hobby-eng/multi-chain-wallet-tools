// Dash's facts for the Inspector: Dash Core's networks and its PSBT v0, which passes the fields of
// later Bitcoin specifications through as unknown ones.
import { DashCompactMessageProfile } from "@ckd/core/compact-message-dash-profile.js";
import { getDashNetwork } from "@ckd/core/networks.js";
import type { CoinNetwork, InspectorCoin } from "../inspector-coin.js";

function network(name: "mainnet" | "testnet"): CoinNetwork {
  const facts = getDashNetwork(name);
  return { p2pkh: facts.p2pkh, p2sh: facts.p2sh, wif: facts.wif, versions: facts.versions };
}

export const DASH: InspectorCoin = {
  id: "dash",
  name: "Dash",
  node: "Dash Core",
  psbtFormat: "Dash Core",
  ticker: "DASH",
  atomicUnit: "duffs",
  maxMoney: 21_000_000n * 100_000_000n,
  networks: { mainnet: network("mainnet"), testnet: network("testnet") },
  testnetLabel: "Testnet",
  witness: "none",
  relativeLocks: true,
  specialTransactions: true,
  replaceByFee: false,
  psbt: {
    versions: [0],
    // Dash Core v24.0.6 (src/psbt.h) leaves these types of later Bitcoin specifications unknown.
    fields: {
      kind: "except",
      types: {
        global: [2, 3, 4, 5, 6],
        input: [1, 5, 8, 9, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 26, 27, 28],
        output: [1, 3, 4, 5, 6, 7, 8],
      },
    },
    utxo: "previous-transaction",
    schnorrPartialSignatures: false,
    musig: false,
  },
  message: {
    magic: DashCompactMessageProfile.parameters("mainnet").magic,
    headers: "core",
    signer: "Dash Core",
    domain: "Dash Core signed-message domain",
  },
  policyWrappers: ["p2sh"],
  multisigImport: "dash-core",
  descriptorScope: "legacy",
  bip38: true,
  paymentUriScheme: "dash",
};
