// Bitcoin Cash's facts for the Inspector: Bitcoin Cash Node's networks (v29.2.0), CashAddr, the
// SIGHASH_FORKID signature hash, CashTokens outputs, and Bitcoin Cash Node's PSBT, whose input UTXO
// (0x00) is one output rather than a previous transaction (src/psbt.h).
import { BIP32_MAINNET_VERSIONS, BIP32_TESTNET_VERSIONS } from "@ckd/core/networks.js";
import {
  BITCOIN_CASH_ADDRESS,
  BITCOIN_CASH_MESSAGE_MAGIC,
  BITCOIN_CASH_TESTNET_ADDRESS,
} from "@ckd/coins/bitcoin-cash/public-facts.js";
import {
  CASHADDR_P2KH,
  CASHADDR_P2SH,
  decodeCashAddr,
  encodeCashAddr,
} from "@ckd/core/cashaddr.js";
import { readTokenOutput } from "../cash-tokens.js";
import { BITCOIN_CASH_SIGHASH } from "./bitcoin-cash-sighash.js";
import type { CashAddrCodec, InspectorCoin } from "../inspector-coin.js";

const OP_HASH256 = 0xaa;
const OP_EQUAL = 0x87;
/** OP_HASH256, a 32-byte push and OP_EQUAL. */
const P2SH32_BYTES = 35;

const CASHADDR: CashAddrCodec = {
  encode: (prefix, type, hash) =>
    encodeCashAddr(prefix, type === "p2pkh" ? CASHADDR_P2KH : CASHADDR_P2SH, hash),
  decode: (text, prefix) => {
    const decoded = decodeCashAddr(text, prefix);
    if (decoded === null) return null;
    return { type: decoded.type === CASHADDR_P2KH ? "p2pkh" : "p2sh", hash: decoded.hash };
  },
};

const testnet = {
  p2pkh: BITCOIN_CASH_TESTNET_ADDRESS.p2pkh,
  p2sh: BITCOIN_CASH_TESTNET_ADDRESS.p2sh,
  wif: BITCOIN_CASH_TESTNET_ADDRESS.wif,
  versions: BIP32_TESTNET_VERSIONS,
};

export const BITCOIN_CASH: InspectorCoin = {
  id: "bitcoin-cash",
  name: "Bitcoin Cash",
  node: "Bitcoin Cash Node",
  psbtFormat: "Bitcoin Cash Node",
  ticker: "BCH",
  atomicUnit: "sat",
  maxMoney: 21_000_000n * 100_000_000n,
  networks: {
    mainnet: {
      p2pkh: BITCOIN_CASH_ADDRESS.p2pkh,
      p2sh: BITCOIN_CASH_ADDRESS.p2sh,
      wif: BITCOIN_CASH_ADDRESS.wif,
      versions: BIP32_MAINNET_VERSIONS,
      cashAddrPrefix: BITCOIN_CASH_ADDRESS.prefix,
    },
    testnet: { ...testnet, cashAddrPrefix: BITCOIN_CASH_TESTNET_ADDRESS.prefix },
    regtest: { ...testnet, cashAddrPrefix: BITCOIN_CASH_TESTNET_ADDRESS.regtestPrefix },
  },
  testnetLabel: "Testnet / Chipnet",
  witness: "none",
  relativeLocks: true,
  specialTransactions: false,
  sighashRule: BITCOIN_CASH_SIGHASH,
  // Bitcoin Cash Node keeps the first transaction it sees and replaces none.
  replaceByFee: false,
  psbt: {
    versions: [0],
    fields: {
      kind: "only",
      types: { global: [0], input: [0, 2, 3, 4, 6, 7], output: [0, 2] },
    },
    utxo: "output",
    schnorrPartialSignatures: true,
    musig: false,
  },
  message: {
    magic: BITCOIN_CASH_MESSAGE_MAGIC,
    headers: "core",
    signer: "Bitcoin Cash",
    domain: "Bitcoin signed-message domain, as Bitcoin Cash wallets use it",
  },
  policyWrappers: ["p2sh"],
  // Bitcoin Cash Node has no descriptor wallet.
  multisigImport: null,
  descriptorScope: "legacy",
  bip38: false,
  // A CashAddr carries its own prefix.
  paymentUriScheme: undefined,
  tokenOutput: readTokenOutput,
  cashAddr: CASHADDR,
  // The 32-byte P2SH of May 2023, OP_HASH256 <32 bytes> OP_EQUAL; its CashAddr is not encoded here.
  ownOutputType: (script) =>
    script.length === P2SH32_BYTES &&
    script[0] === OP_HASH256 &&
    script[1] === 32 &&
    script[34] === OP_EQUAL
      ? "P2SH32"
      : null,
};
