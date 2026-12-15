// Bitcoin Cash Node's opcodes where they differ from Bitcoin Core's: the splice and bitwise opcodes
// of May 2018, OP_CHECKDATASIG of November 2018, OP_REVERSEBYTES of May 2020, OP_MUL and the
// transaction introspection opcodes of May 2022, the CashTokens opcodes of May 2023, and the loops,
// functions and shifts of May 2026 (src/script/script.h and interpreter.cpp of v29.2.0).
import type { OpcodeFact } from "../inspector-coin.js";

const RESERVED = "reserved: the script fails if this opcode is executed";
/** The introspection opcodes that read one input or output, by the index on the stack. */
const INPUT = "of the input at the index on the stack (May 2022 introspection)";
const OUTPUT = "of the output at the index on the stack (May 2022 introspection)";
const TOKEN_INPUT = "of the UTXO the input at the index on the stack spends (CashTokens)";
const TOKEN_OUTPUT = "of the output at the index on the stack (CashTokens)";

export const BITCOIN_CASH_OPCODES: Readonly<Record<number, OpcodeFact>> = {
  0x65: { name: "OP_BEGIN", meaning: "begin a loop that OP_UNTIL closes (May 2026)" },
  0x66: {
    name: "OP_UNTIL",
    meaning: "repeat from OP_BEGIN until the top value is true (May 2026)",
  },
  0x7e: { name: "OP_CAT", meaning: "concatenate the top two values (May 2018)" },
  0x7f: { name: "OP_SPLIT", meaning: "split a value in two at a position (May 2018)" },
  0x80: {
    name: "OP_NUM2BIN",
    meaning: "write a script number as a byte sequence of a given length (May 2018)",
  },
  0x81: {
    name: "OP_BIN2NUM",
    meaning: "read a byte sequence as a minimal script number (May 2018)",
  },
  0x83: { name: "OP_INVERT", meaning: "flip every bit of the top value (May 2026)" },
  0x84: { name: "OP_AND", meaning: "bitwise AND of two values of one length (May 2018)" },
  0x85: { name: "OP_OR", meaning: "bitwise OR of two values of one length (May 2018)" },
  0x86: { name: "OP_XOR", meaning: "bitwise XOR of two values of one length (May 2018)" },
  0x89: {
    name: "OP_DEFINE",
    meaning: "define a function from a byte sequence under an identifier (May 2026)",
  },
  0x8a: { name: "OP_INVOKE", meaning: "call the function defined under an identifier (May 2026)" },
  0x8d: { name: "OP_LSHIFTNUM", meaning: "arithmetic left shift of a script number (May 2026)" },
  0x8e: { name: "OP_RSHIFTNUM", meaning: "arithmetic right shift of a script number (May 2026)" },
  0x95: { name: "OP_MUL", meaning: "multiply the top two script numbers (May 2022)" },
  0x96: { name: "OP_DIV", meaning: "divide the second script number by the top one (May 2018)" },
  0x97: {
    name: "OP_MOD",
    meaning: "remainder of the second script number by the top one (May 2018)",
  },
  0x98: { name: "OP_LSHIFTBIN", meaning: "left shift of a byte sequence's bits (May 2026)" },
  0x99: { name: "OP_RSHIFTBIN", meaning: "right shift of a byte sequence's bits (May 2026)" },
  0xba: {
    name: "OP_CHECKDATASIG",
    meaning:
      "verify a signature of a message's SHA-256 by a public key, leave true/false (November 2018)",
  },
  0xbb: {
    name: "OP_CHECKDATASIGVERIFY",
    meaning: "verify a signature of a message's SHA-256 by a public key or fail (November 2018)",
  },
  0xbc: { name: "OP_REVERSEBYTES", meaning: "reverse the bytes of the top value (May 2020)" },
  0xc0: {
    name: "OP_INPUTINDEX",
    meaning: "push the index of the input being evaluated (May 2022 introspection)",
  },
  0xc1: {
    name: "OP_ACTIVEBYTECODE",
    meaning:
      "push the bytecode being evaluated, from the last OP_CODESEPARATOR (May 2022 introspection)",
  },
  0xc2: { name: "OP_TXVERSION", meaning: "push the transaction version (May 2022 introspection)" },
  0xc3: {
    name: "OP_TXINPUTCOUNT",
    meaning: "push the number of inputs (May 2022 introspection)",
  },
  0xc4: {
    name: "OP_TXOUTPUTCOUNT",
    meaning: "push the number of outputs (May 2022 introspection)",
  },
  0xc5: {
    name: "OP_TXLOCKTIME",
    meaning: "push the transaction locktime (May 2022 introspection)",
  },
  0xc6: { name: "OP_UTXOVALUE", meaning: `push the value of the UTXO spent ${INPUT}` },
  0xc7: {
    name: "OP_UTXOBYTECODE",
    meaning: `push the locking bytecode of the UTXO spent ${INPUT}`,
  },
  0xc8: { name: "OP_OUTPOINTTXHASH", meaning: `push the outpoint transaction hash ${INPUT}` },
  0xc9: { name: "OP_OUTPOINTINDEX", meaning: `push the outpoint index ${INPUT}` },
  0xca: { name: "OP_INPUTBYTECODE", meaning: `push the unlocking bytecode ${INPUT}` },
  0xcb: { name: "OP_INPUTSEQUENCENUMBER", meaning: `push the sequence number ${INPUT}` },
  0xcc: { name: "OP_OUTPUTVALUE", meaning: `push the value ${OUTPUT}` },
  0xcd: { name: "OP_OUTPUTBYTECODE", meaning: `push the locking bytecode ${OUTPUT}` },
  0xce: { name: "OP_UTXOTOKENCATEGORY", meaning: `push the token category ${TOKEN_INPUT}` },
  0xcf: { name: "OP_UTXOTOKENCOMMITMENT", meaning: `push the NFT commitment ${TOKEN_INPUT}` },
  0xd0: { name: "OP_UTXOTOKENAMOUNT", meaning: `push the fungible token amount ${TOKEN_INPUT}` },
  0xd1: { name: "OP_OUTPUTTOKENCATEGORY", meaning: `push the token category ${TOKEN_OUTPUT}` },
  0xd2: { name: "OP_OUTPUTTOKENCOMMITMENT", meaning: `push the NFT commitment ${TOKEN_OUTPUT}` },
  0xd3: { name: "OP_OUTPUTTOKENAMOUNT", meaning: `push the fungible token amount ${TOKEN_OUTPUT}` },
  0xd4: { name: "OP_RESERVED3", meaning: RESERVED, failsWhenRun: true },
  0xd5: { name: "OP_RESERVED4", meaning: RESERVED, failsWhenRun: true },
  0xef: {
    name: "SPECIAL_TOKEN_PREFIX",
    meaning: "the CashTokens prefix byte of an output, not an opcode: the script fails if executed",
    failsWhenRun: true,
  },
  // Bitcoin Cash Node names no OP_INVALIDOPCODE: 0xff is undefined there.
  0xff: {
    name: "OP_UNKNOWN_0xff",
    meaning: "undefined: the script fails if this opcode is executed",
    failsWhenRun: true,
  },
};
