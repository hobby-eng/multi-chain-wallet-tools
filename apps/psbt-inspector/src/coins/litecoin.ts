// Litecoin's facts for the Inspector: Litecoin Core's networks (v0.21.5.8), SegWit and Taproot
// outputs, and its PSBT v0 of BIP-174's first fields. Litecoin Core writes no MWEB data into a PSBT
// (src/psbt.h serializes with SERIALIZE_NO_MWEB) and defines no MWEB field, so any other record is
// shown as an unknown field.
import { BIP32_MAINNET_VERSIONS, BIP32_TESTNET_VERSIONS } from "@ckd/core/networks.js";
import {
  LITECOIN_ADDRESS,
  LITECOIN_MESSAGE_MAGIC,
  LITECOIN_TESTNET_ADDRESS,
} from "@ckd/coins/litecoin/public-facts.js";
import type { InspectorCoin } from "../inspector-coin.js";

const testnet = {
  p2pkh: LITECOIN_TESTNET_ADDRESS.p2pkh,
  p2sh: LITECOIN_TESTNET_ADDRESS.p2sh,
  oldP2sh: LITECOIN_TESTNET_ADDRESS.oldP2sh,
  wif: LITECOIN_TESTNET_ADDRESS.wif,
  versions: BIP32_TESTNET_VERSIONS,
};

export const LITECOIN: InspectorCoin = {
  id: "litecoin",
  name: "Litecoin",
  node: "Litecoin Core",
  psbtFormat: "Litecoin Core",
  ticker: "LTC",
  atomicUnit: "litoshis",
  // Litecoin Core's src/amount.h.
  maxMoney: 84_000_000n * 100_000_000n,
  networks: {
    mainnet: {
      p2pkh: LITECOIN_ADDRESS.p2pkh,
      p2sh: LITECOIN_ADDRESS.p2sh,
      oldP2sh: LITECOIN_ADDRESS.oldP2sh,
      wif: LITECOIN_ADDRESS.wif,
      versions: BIP32_MAINNET_VERSIONS,
      witnessHrp: LITECOIN_ADDRESS.bech32Hrp,
    },
    testnet: { ...testnet, witnessHrp: LITECOIN_TESTNET_ADDRESS.bech32Hrp },
    regtest: { ...testnet, witnessHrp: LITECOIN_TESTNET_ADDRESS.regtestBech32Hrp },
  },
  testnetLabel: "Testnet",
  witness: "taproot",
  relativeLocks: true,
  specialTransactions: false,
  replaceByFee: true,
  psbt: {
    versions: [0],
    fields: {
      kind: "only",
      types: { global: [0], input: [0, 1, 2, 3, 4, 5, 6, 7, 8], output: [0, 1, 2] },
    },
    utxo: "previous-transaction",
    schnorrPartialSignatures: false,
    musig: false,
  },
  message: {
    magic: LITECOIN_MESSAGE_MAGIC,
    // Litecoin Core signs P2PKH addresses; BIP137's typed headers prove its SegWit addresses.
    headers: "bip137",
    signer: "Litecoin",
    domain: "Litecoin signed-message domain",
    segwitTypes: { "p2sh-p2wpkh": "P2SH-P2WPKH (BIP137)", p2wpkh: "P2WPKH (BIP137)" },
  },
  policyWrappers: ["p2wsh", "p2sh"],
  multisigImport: { kind: "descriptors", cli: "litecoin-cli" },
  // Litecoin Core v0.21 reads no tr() descriptor.
  descriptorScope: "segwit-v0",
  bip38: false,
  paymentUriScheme: "litecoin",
  mwebRefusal:
    "Litecoin transaction carries MWEB data (flag 0x08), which this decoder does not read; Litecoin Core writes none into a PSBT.",
};
