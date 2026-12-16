// Dash's facts for the Inspector: Dash Core's networks and its PSBT v0, which passes the fields of
// later Bitcoin specifications through as unknown ones.
import { DashCompactMessageProfile } from "@ckd/core/compact-message-dash-profile.js";
import { getDashNetwork } from "@ckd/core/networks.js";
import { bytesToHex } from "@ckd/core/crypto.js";
import type { CoinNetwork, InspectorCoin } from "../inspector-coin.js";

/** Dash Core's transaction types (DIP2; src/primitives/transaction.h, v24.0.6), by number. */
const SPECIAL_TRANSACTION_NAMES: Readonly<Record<number, string>> = {
  0: "Classic transaction",
  1: "Masternode registration (ProRegTx)",
  2: "Masternode service update (ProUpServTx)",
  3: "Masternode registrar update (ProUpRegTx)",
  4: "Masternode revocation (ProUpRevTx)",
  5: "Coinbase (CbTx)",
  6: "Quorum commitment (QcTx)",
  7: "Hard fork signal (MnHfTx)",
  8: "Asset lock for Platform credits",
  9: "Asset unlock: Platform withdrawal",
  10: "Shared masternode dissolution (ProDisTx)",
  11: "Masternode share update (ProUpShareTx)",
  12: "Shared masternode registrar update (ProUpSharedRegTx)",
};

/**
 * Dash Core v24's shared masternode collateral: push "DSHC", OP_DROP, OP_TRUE
 * (src/evo/sharedcollateral.h). Valid only as the collateral of a shared registration and spent
 * only by a ProDisTx; it has no address.
 */
const SHARED_COLLATERAL_TEMPLATE = "04445348437551";

/**
 * The opcodes DIP-0020 enabled or renamed in Dash Core (src/script/script.h and interpreter.cpp of
 * v24.0.6). OP_INVERT, OP_2MUL, OP_2DIV, OP_MUL, OP_LSHIFT and OP_RSHIFT stay disabled.
 */
const DASH_OPCODES = {
  0x7e: { name: "OP_CAT", meaning: "concatenate the top two values (DIP-0020)" },
  0x7f: { name: "OP_SPLIT", meaning: "split a value in two at a position (DIP-0020)" },
  0x80: {
    name: "OP_NUM2BIN",
    meaning: "write a script number as a byte sequence of a given length (DIP-0020)",
  },
  0x81: {
    name: "OP_BIN2NUM",
    meaning: "read a byte sequence as a minimal script number (DIP-0020)",
  },
  0x84: { name: "OP_AND", meaning: "bitwise AND of two values of one length (DIP-0020)" },
  0x85: { name: "OP_OR", meaning: "bitwise OR of two values of one length (DIP-0020)" },
  0x86: { name: "OP_XOR", meaning: "bitwise XOR of two values of one length (DIP-0020)" },
  0x96: { name: "OP_DIV", meaning: "divide the second script number by the top one (DIP-0020)" },
  0x97: {
    name: "OP_MOD",
    meaning: "remainder of the second script number by the top one (DIP-0020)",
  },
  0xba: {
    name: "OP_CHECKDATASIG",
    meaning:
      "verify a signature of a message's SHA-256 by a public key, leave true/false (DIP-0020)",
  },
  0xbb: {
    name: "OP_CHECKDATASIGVERIFY",
    meaning: "verify a signature of a message's SHA-256 by a public key or fail (DIP-0020)",
  },
} as const;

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
  // decodescript of a bare multisig with a pushed count or an OP_PUSHDATA key (node in the test).
  bareMultisigForms: { pushedCounts: true, anyKeyPush: true },
  relativeLocks: true,
  specialTransactions: true,
  signedVersion: true,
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
  scriptOpcodes: DASH_OPCODES,
  specialTransactionName: (type) => SPECIAL_TRANSACTION_NAMES[type] ?? null,
  ownOutputType: (script) =>
    bytesToHex(script) === SHARED_COLLATERAL_TEMPLATE
      ? "Shared masternode collateral (DSHC)"
      : null,
};
