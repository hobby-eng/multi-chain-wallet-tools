// Dogecoin's facts for the Inspector: Dogecoin Core's networks (v1.14.9), legacy outputs only, no
// relative locks, and libdogecoin's PSBT v0. Dogecoin Core has no PSBT commands; libdogecoin (from
// its 0.1.5 development line) reads BIP-174's fields without the witness ones.
import { BIP32_TESTNET_VERSIONS } from "@ckd/core/networks.js";
import {
  DOGECOIN_ADDRESS,
  DOGECOIN_MESSAGE_MAGIC,
  DOGECOIN_TESTNET_ADDRESS,
} from "@ckd/coins/dogecoin/public-facts.js";
import type { InspectorCoin } from "../inspector-coin.js";

export const DOGECOIN: InspectorCoin = {
  id: "dogecoin",
  name: "Dogecoin",
  node: "Dogecoin Core",
  psbtFormat: "libdogecoin",
  ticker: "DOGE",
  atomicUnit: "koinu",
  // Dogecoin Core's src/amount.h: the largest amount one transaction may move, as there is no cap.
  maxMoney: 10_000_000_000n * 100_000_000n,
  networks: {
    mainnet: {
      p2pkh: DOGECOIN_ADDRESS.p2pkh,
      p2sh: DOGECOIN_ADDRESS.p2sh,
      wif: DOGECOIN_ADDRESS.wif,
      versions: DOGECOIN_ADDRESS.versions,
    },
    testnet: {
      p2pkh: DOGECOIN_TESTNET_ADDRESS.p2pkh,
      p2sh: DOGECOIN_TESTNET_ADDRESS.p2sh,
      wif: DOGECOIN_TESTNET_ADDRESS.wif,
      versions: BIP32_TESTNET_VERSIONS,
    },
  },
  testnetLabel: "Testnet",
  witness: "none",
  // decodescript of a bare multisig with a pushed count or an OP_PUSHDATA key (node in the test).
  bareMultisigForms: { anyKeyPush: true },
  // Dogecoin's BIP9 deployment of BIP68/112/113 ended in May 2017 without activation.
  relativeLocks: false,
  specialTransactions: false,
  signedVersion: true,
  replaceByFee: true,
  psbt: {
    versions: [0],
    fields: {
      kind: "only",
      types: { global: [0, 1, 0xfb], input: [0, 2, 3, 4, 6, 7], output: [0, 2] },
    },
    utxo: "previous-transaction",
    schnorrPartialSignatures: false,
    musig: false,
  },
  message: {
    magic: DOGECOIN_MESSAGE_MAGIC,
    headers: "core",
    signer: "Dogecoin Core",
    domain: "Dogecoin signed-message domain",
  },
  policyWrappers: ["p2sh"],
  multisigImport: null,
  // Dogecoin Core has no output descriptors.
  descriptorScope: null,
  bip38: true,
  paymentUriScheme: "dogecoin",
};
