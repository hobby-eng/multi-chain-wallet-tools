// Bitcoin Cash's facts for the Inspector: Bitcoin Cash Node's networks (v29.2.0), CashAddr, the
// SIGHASH_FORKID signature hash, CashTokens outputs, and Bitcoin Cash Node's PSBT, whose input UTXO
// (0x00) is one output rather than a previous transaction (src/psbt.h).
import { BIP32_MAINNET_VERSIONS, BIP32_TESTNET_VERSIONS } from "@ckd/core/networks.js";
import {
  BITCOIN_CASH_ADDRESS,
  BITCOIN_CASH_MESSAGE_MAGIC,
  BITCOIN_CASH_TESTNET_ADDRESS,
} from "@ckd/coins/bitcoin-cash/public-facts.js";
import { sha256 } from "@ckd/core/crypto.js";
import {
  CASHADDR_P2KH,
  CASHADDR_P2SH,
  decodeCashAddr,
  encodeCashAddr,
} from "@ckd/core/cashaddr.js";
import { readTokenOutput } from "../cash-tokens.js";
import { BITCOIN_CASH_OPCODES } from "./bitcoin-cash-opcodes.js";
import { BITCOIN_CASH_SIGHASH } from "./bitcoin-cash-sighash.js";
import type { CashAddrCodec, InspectorCoin, OwnScriptHash } from "../inspector-coin.js";

const OP_HASH256 = 0xaa;
const OP_EQUAL = 0x87;
/** P2SH32's HASH256, 32 bytes. */
const P2SH32_HASH_BYTES = 32;

/**
 * P2SH32 (May 2023): OP_HASH256 <32-byte hash> OP_EQUAL, the redeem script's HASH256, with the
 * CashAddr P2SH of the 256-bit hash.
 */
const P2SH32: OwnScriptHash = {
  name: "P2SH32",
  hashBytes: P2SH32_HASH_BYTES,
  hashOf: (script) =>
    script.length === P2SH32_HASH_BYTES + 3 &&
    script[0] === OP_HASH256 &&
    script[1] === P2SH32_HASH_BYTES &&
    script[P2SH32_HASH_BYTES + 2] === OP_EQUAL
      ? script.slice(2, P2SH32_HASH_BYTES + 2)
      : null,
  scriptPubKey: (hash) => Uint8Array.of(OP_HASH256, P2SH32_HASH_BYTES, ...hash, OP_EQUAL),
  redeemHash: (script) => sha256(sha256(script)),
};

/** The May 2026 control stack: open OP_IF and OP_BEGIN frames, run or not, at most 100. */
const MAXIMUM_CONTROL_DEPTH = 100;

/** The script numbers of the May 2022 upgrade: up to 8 bytes. */
const ASM_NUMBER_BYTES = 8;

/** The May 2025 VM limits: a push of up to 10,000 bytes. */
const MAXIMUM_SCRIPT_ELEMENT_BYTES = 10_000;

const CASHADDR: CashAddrCodec = {
  encode: (prefix, type, hash) =>
    encodeCashAddr(prefix, type === "p2pkh" ? CASHADDR_P2KH : CASHADDR_P2SH, hash),
  // 160-bit hashes and P2SH32's 256-bit ones.
  decode: (text, prefix) => {
    const decoded = decodeCashAddr(text, prefix, [20, 32]);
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
  signedVersion: true,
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
  bip38: true,
  // A CashAddr carries its own prefix.
  paymentUriScheme: undefined,
  tokenOutput: readTokenOutput,
  scriptOpcodes: BITCOIN_CASH_OPCODES,
  cashAddr: CASHADDR,
  ownScriptHash: P2SH32,
  // Bitcoin Cash Node v29.2.0's decodescript writes a push of up to 8 bytes as a number.
  asmNumberBytes: ASM_NUMBER_BYTES,
  // The May 2025 VM limits replaced the 201-opcode count with an operation cost.
  maximumOpcodes: null,
  // Bitcoin Cash Node v29.2.0, src/script/interpreter.cpp: may2026::MAX_CONTROL_STACK_DEPTH.
  maximumControlDepth: MAXIMUM_CONTROL_DEPTH,
  // Bitcoin Cash Node v29.2.0, src/script/vm_limits.h: may2025::MAX_SCRIPT_ELEMENT_SIZE.
  maximumScriptElementBytes: MAXIMUM_SCRIPT_ELEMENT_BYTES,
};
