// The name and meaning of every opcode as the selected coin's node reads it. Bitcoin Core's table
// (src/script/script.h, src/script/interpreter.cpp) is the base; a coin whose node defines a byte
// otherwise brings its own entries (InspectorCoin.scriptOpcodes), and the facts of the coin decide
// the rest: Tapscript's OP_CHECKSIGADD exists only with Taproot, BIP112 only with relative locks.
import type { InspectorCoin, OpcodeFact } from "./inspector-coin.js";

const OP_1 = 0x51;
const OP_16 = 0x60;
const OP_CHECKSEQUENCEVERIFY = 0xb2;
const OP_CHECKSIGADD = 0xba;
/** The first byte Bitcoin Core leaves undefined after OP_CHECKSIGADD, and its OP_INVALIDOPCODE. */
const FIRST_UNDEFINED = 0xbb;
const OP_INVALIDOPCODE = 0xff;

const DISABLED =
  "disabled (CVE-2010-5137): the script fails if it holds this opcode, even in a branch not executed";
const RESERVED = "reserved: the script fails if this opcode is executed";
const INVALID_ANYWHERE =
  "invalid: the script fails even if this opcode is in a branch not executed";
const UPGRADE_NOP = "does nothing; reserved for a future soft fork";

/** Bitcoin Core's opcodes other than the pushes, OP_1 to OP_16 and the undefined bytes. */
const BITCOIN_OPCODES: Readonly<Record<number, OpcodeFact>> = {
  0x00: { name: "OP_0", meaning: "push false / an empty byte vector" },
  0x4f: { name: "OP_1NEGATE", meaning: "push script number -1" },
  0x50: { name: "OP_RESERVED", meaning: RESERVED, failsWhenRun: true },
  0x61: { name: "OP_NOP", meaning: "does nothing" },
  0x62: { name: "OP_VER", meaning: RESERVED, failsWhenRun: true },
  0x63: { name: "OP_IF", meaning: "execute the following branch when the top stack value is true" },
  0x64: {
    name: "OP_NOTIF",
    meaning: "execute the following branch when the top stack value is false",
  },
  0x65: { name: "OP_VERIF", meaning: INVALID_ANYWHERE, failsAnywhere: true },
  0x66: { name: "OP_VERNOTIF", meaning: INVALID_ANYWHERE, failsAnywhere: true },
  0x67: { name: "OP_ELSE", meaning: "begin the alternative conditional branch" },
  0x68: { name: "OP_ENDIF", meaning: "end the conditional branch" },
  0x69: { name: "OP_VERIFY", meaning: "fail unless the top stack value is true, then remove it" },
  0x6a: {
    name: "OP_RETURN",
    meaning: "mark this output as provably unspendable",
    failsWhenRun: true,
  },
  0x6b: { name: "OP_TOALTSTACK", meaning: "move the top value to the alternate stack" },
  0x6c: { name: "OP_FROMALTSTACK", meaning: "restore the top alternate-stack value" },
  0x6d: { name: "OP_2DROP", meaning: "remove the top two stack values" },
  0x6e: { name: "OP_2DUP", meaning: "duplicate the top two stack values" },
  0x6f: { name: "OP_3DUP", meaning: "duplicate the top three stack values" },
  0x70: { name: "OP_2OVER", meaning: "copy the third and fourth values to the top" },
  0x71: { name: "OP_2ROT", meaning: "move the fifth and sixth values to the top" },
  0x72: { name: "OP_2SWAP", meaning: "swap the top two pairs of values" },
  0x73: { name: "OP_IFDUP", meaning: "duplicate the top value only when it is true" },
  0x74: { name: "OP_DEPTH", meaning: "push the number of stack values" },
  0x75: { name: "OP_DROP", meaning: "remove the top stack value" },
  0x76: { name: "OP_DUP", meaning: "duplicate the top stack value" },
  0x77: { name: "OP_NIP", meaning: "remove the second value from the top" },
  0x78: { name: "OP_OVER", meaning: "copy the second value to the top" },
  0x79: { name: "OP_PICK", meaning: "copy the value N places down to the top" },
  0x7a: { name: "OP_ROLL", meaning: "move the value N places down to the top" },
  0x7b: { name: "OP_ROT", meaning: "move the third value to the top" },
  0x7c: { name: "OP_SWAP", meaning: "swap the top two stack values" },
  0x7d: { name: "OP_TUCK", meaning: "copy the top value below the second" },
  0x7e: { name: "OP_CAT", meaning: DISABLED, failsAnywhere: true },
  0x7f: { name: "OP_SUBSTR", meaning: DISABLED, failsAnywhere: true },
  0x80: { name: "OP_LEFT", meaning: DISABLED, failsAnywhere: true },
  0x81: { name: "OP_RIGHT", meaning: DISABLED, failsAnywhere: true },
  0x82: { name: "OP_SIZE", meaning: "push the byte length of the top value" },
  0x83: { name: "OP_INVERT", meaning: DISABLED, failsAnywhere: true },
  0x84: { name: "OP_AND", meaning: DISABLED, failsAnywhere: true },
  0x85: { name: "OP_OR", meaning: DISABLED, failsAnywhere: true },
  0x86: { name: "OP_XOR", meaning: DISABLED, failsAnywhere: true },
  0x87: { name: "OP_EQUAL", meaning: "compare the top two values for byte equality" },
  0x88: { name: "OP_EQUALVERIFY", meaning: "require byte equality or fail" },
  0x89: { name: "OP_RESERVED1", meaning: RESERVED, failsWhenRun: true },
  0x8a: { name: "OP_RESERVED2", meaning: RESERVED, failsWhenRun: true },
  0x8b: { name: "OP_1ADD", meaning: "add 1 to the top script number" },
  0x8c: { name: "OP_1SUB", meaning: "subtract 1 from the top script number" },
  0x8d: { name: "OP_2MUL", meaning: DISABLED, failsAnywhere: true },
  0x8e: { name: "OP_2DIV", meaning: DISABLED, failsAnywhere: true },
  0x8f: { name: "OP_NEGATE", meaning: "negate the top script number" },
  0x90: { name: "OP_ABS", meaning: "replace the top script number by its absolute value" },
  0x91: { name: "OP_NOT", meaning: "1 if the top script number is 0, otherwise 0" },
  0x92: { name: "OP_0NOTEQUAL", meaning: "convert the top value to canonical boolean" },
  0x93: { name: "OP_ADD", meaning: "add the top two script numbers" },
  0x94: { name: "OP_SUB", meaning: "subtract the top script number from the second" },
  0x95: { name: "OP_MUL", meaning: DISABLED, failsAnywhere: true },
  0x96: { name: "OP_DIV", meaning: DISABLED, failsAnywhere: true },
  0x97: { name: "OP_MOD", meaning: DISABLED, failsAnywhere: true },
  0x98: { name: "OP_LSHIFT", meaning: DISABLED, failsAnywhere: true },
  0x99: { name: "OP_RSHIFT", meaning: DISABLED, failsAnywhere: true },
  0x9a: { name: "OP_BOOLAND", meaning: "boolean AND" },
  0x9b: { name: "OP_BOOLOR", meaning: "boolean OR" },
  0x9c: { name: "OP_NUMEQUAL", meaning: "compare two script numbers for equality" },
  0x9d: { name: "OP_NUMEQUALVERIFY", meaning: "require numeric equality or fail" },
  0x9e: { name: "OP_NUMNOTEQUAL", meaning: "1 if the two script numbers differ" },
  0x9f: { name: "OP_LESSTHAN", meaning: "numeric less-than comparison" },
  0xa0: { name: "OP_GREATERTHAN", meaning: "numeric greater-than comparison" },
  0xa1: { name: "OP_LESSTHANOREQUAL", meaning: "numeric less-than-or-equal comparison" },
  0xa2: { name: "OP_GREATERTHANOREQUAL", meaning: "numeric greater-than-or-equal comparison" },
  0xa3: { name: "OP_MIN", meaning: "the smaller of the top two script numbers" },
  0xa4: { name: "OP_MAX", meaning: "the larger of the top two script numbers" },
  0xa5: { name: "OP_WITHIN", meaning: "1 if x is at least min and below max" },
  0xa6: { name: "OP_RIPEMD160", meaning: "RIPEMD-160 hash" },
  0xa7: { name: "OP_SHA1", meaning: "SHA-1 hash" },
  0xa8: { name: "OP_SHA256", meaning: "SHA-256 hash" },
  0xa9: { name: "OP_HASH160", meaning: "HASH160: RIPEMD-160(SHA-256(value))" },
  0xaa: { name: "OP_HASH256", meaning: "HASH256: SHA-256(SHA-256(value))" },
  0xab: {
    name: "OP_CODESEPARATOR",
    meaning: "signatures commit only to the script after the last one executed",
  },
  0xac: { name: "OP_CHECKSIG", meaning: "verify one signature and leave true/false" },
  0xad: { name: "OP_CHECKSIGVERIFY", meaning: "verify one signature or fail" },
  0xae: {
    name: "OP_CHECKMULTISIG",
    meaning: "verify an M-of-N signature set and leave true/false",
  },
  0xaf: { name: "OP_CHECKMULTISIGVERIFY", meaning: "verify an M-of-N signature set or fail" },
  0xb0: { name: "OP_NOP1", meaning: UPGRADE_NOP },
  0xb1: { name: "OP_CHECKLOCKTIMEVERIFY", meaning: "enforce the transaction absolute locktime" },
  0xb2: { name: "OP_CHECKSEQUENCEVERIFY", meaning: "enforce the input relative sequence lock" },
  0xb3: { name: "OP_NOP4", meaning: UPGRADE_NOP },
  0xb4: { name: "OP_NOP5", meaning: UPGRADE_NOP },
  0xb5: { name: "OP_NOP6", meaning: UPGRADE_NOP },
  0xb6: { name: "OP_NOP7", meaning: UPGRADE_NOP },
  0xb7: { name: "OP_NOP8", meaning: UPGRADE_NOP },
  0xb8: { name: "OP_NOP9", meaning: UPGRADE_NOP },
  0xb9: { name: "OP_NOP10", meaning: UPGRADE_NOP },
  0xba: {
    name: "OP_CHECKSIGADD",
    meaning: "Tapscript only (BIP342): add one valid signature to a running count",
    // Undefined in a legacy or SegWit v0 script.
    failsWhenRun: true,
  },
  [OP_INVALIDOPCODE]: {
    name: "OP_INVALIDOPCODE",
    meaning: "invalid: the script fails if executed",
    failsWhenRun: true,
  },
};

/**
 * The opcodes BIP342 makes OP_SUCCESSx in Tapscript below 0xbb: 80, 98, 126-129, 131-134, 137-138,
 * 141-142 and 149-153. A leaf that holds one succeeds; bytes 0xbb to 0xfe are the rest of the set.
 */
const TAPSCRIPT_SUCCESS: ReadonlySet<number> = new Set([
  0x50, 0x62, 0x7e, 0x7f, 0x80, 0x81, 0x83, 0x84, 0x85, 0x86, 0x89, 0x8a, 0x8d, 0x8e, 0x95, 0x96,
  0x97, 0x98, 0x99,
]);

/** `fact` with BIP342's reading added where the coin has Tapscript and the byte is OP_SUCCESS there. */
function withTapscript(opcode: number, fact: OpcodeFact, coin: InspectorCoin): OpcodeFact {
  return coin.witness === "taproot" && TAPSCRIPT_SUCCESS.has(opcode)
    ? {
        ...fact,
        meaning: `${fact.meaning}; in Tapscript it is OP_SUCCESS${opcode} (BIP342), so a leaf that holds it succeeds`,
      }
    : fact;
}

/** The name of a byte no table defines, with its value so that two of them stay apart. */
function undefinedOpcode(opcode: number, coin: InspectorCoin): OpcodeFact {
  return {
    name: `OP_UNKNOWN_0x${opcode.toString(16).padStart(2, "0")}`,
    meaning:
      coin.witness === "taproot"
        ? "undefined: fails in legacy and SegWit v0 scripts, succeeds in Tapscript (OP_SUCCESS, BIP342)"
        : "undefined: the script fails if this opcode is executed",
    failsWhenRun: true,
  };
}

/** The name and meaning of `opcode` on `coin`; a push is described by its parser. */
export function opcodeFact(opcode: number, coin: InspectorCoin): OpcodeFact {
  const own = coin.scriptOpcodes?.[opcode];
  if (own !== undefined) return own;
  if (opcode >= OP_1 && opcode <= OP_16) {
    const value = opcode - OP_1 + 1;
    return { name: `OP_${value}`, meaning: `push script number ${value}` };
  }
  if (opcode === OP_CHECKSIGADD && coin.witness !== "taproot") return undefinedOpcode(opcode, coin);
  if (opcode === OP_CHECKSEQUENCEVERIFY && !coin.relativeLocks)
    return {
      name: "OP_CHECKSEQUENCEVERIFY",
      meaning: `OP_NOP3 on ${coin.name}: BIP112 relative locks are not active, so it does nothing`,
    };
  if (opcode >= FIRST_UNDEFINED && opcode < OP_INVALIDOPCODE) return undefinedOpcode(opcode, coin);
  const fact = BITCOIN_OPCODES[opcode];
  return fact === undefined ? undefinedOpcode(opcode, coin) : withTapscript(opcode, fact, coin);
}
