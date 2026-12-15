import {
  LOCK_NUMBER_BYTES,
  SCRIPT_NUMBER_BYTES,
  scriptNumberOf,
  scriptNumberText,
} from "./script-number.js";
import { bytesToHex, hash160, hexToBytes, sha256 } from "@ckd/core/crypto.js";
import { describeScript, type PsbtChain, type PsbtNetwork } from "./psbt.js";
import { CONSENSUS_LIMITS, RelativeSequence, redeemScriptLimit } from "./consensus-limits.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import type { InspectorCoin } from "./inspector-coin.js";
import { opcodeFact } from "./script-opcodes.js";
import { MAXIMUM_SCRIPT_PUBKEY_BYTES } from "./transaction.js";
import { defined } from "@ckd/core/defined.js";

interface ScriptOperation {
  readonly offset: number;
  readonly opcode: number;
  readonly name: string;
  readonly data: string | null;
  readonly meaning: string;
}
interface ScriptWrapper {
  readonly label: string;
  readonly address: string;
  readonly scriptPubKey: string;
}
interface DecodedScript {
  readonly hex: string;
  readonly byteLength: number;
  readonly asm: string;
  readonly operations: readonly ScriptOperation[];
  readonly classification: string;
  readonly directAddress: string | null;
  /** The token prefix of an output, as the coin reads it (InspectorCoin.tokenOutput); else null. */
  readonly tokens: string | null;
  readonly inferredPolicy: string;
  readonly wrappers: readonly ScriptWrapper[];
  /** Why a wrapper the coin has is not offered for this redeem or witness script. */
  readonly wrapperNotes: readonly string[];
}

const OP_IF = 0x63;
const OP_NOTIF = 0x64;
const OP_ELSE = 0x67;
const OP_ENDIF = 0x68;
const OP_RETURN = 0x6a;
const OP_16 = 0x60;
const OP_CHECKSIG = 0xac;
const OP_CHECKSIGVERIFY = 0xad;
const OP_CHECKMULTISIG = 0xae;
const OP_CHECKMULTISIGVERIFY = 0xaf;
const OP_CHECKSIGADD = 0xba;

/** CHECKMULTISIG's limit on its keys. */
const MAXIMUM_MULTISIG_KEYS = 20;

/**
 * A count of CHECKMULTISIG, 0 to 20: OP_0, OP_1 to OP_16, or a minimal one-byte push of 17 to 20;
 * null for any other operation.
 */
function multisigCount(op: ScriptOperation | undefined): number | null {
  if (op === undefined) return null;
  if (op.data === null)
    return op.opcode === 0 ? 0 : op.opcode >= 0x51 && op.opcode <= OP_16 ? op.opcode - 0x50 : null;
  const value = op.data.length === 2 ? Number.parseInt(op.data, 16) : null;
  return value !== null && value > OP_16 - 0x50 && value <= MAXIMUM_MULTISIG_KEYS ? value : null;
}
/** The length of a BIP340 x-only public key. */
const X_ONLY_KEY_BYTES = 32;

/** A P2SH output script: OP_HASH160 <20 bytes> OP_EQUAL. */
const P2SH_FORM = /^a914[0-9a-f]{40}87$/u;
/** A witness program's length bounds (BIP141): one push of 2 to 40 bytes after its version. */
const MIN_PROGRAM_BYTES = 2;
const MAX_PROGRAM_BYTES = 40;
/** The program lengths BIP141 defines for version 0: a key hash and a script hash. */
const VERSION_0_PROGRAM_BYTES: ReadonlySet<number> = new Set([20, 32]);
/** A pushed uncompressed or hybrid public key. */
const UNCOMPRESSED_KEY = /^0[467][0-9a-f]{128}$/u;

/** The version of a witness program, read from its form alone (BIP141); null for any other script. */
function witnessVersion(bytes: Uint8Array): number | null {
  const first = bytes[0];
  const version =
    first === 0 ? 0 : first !== undefined && first >= 0x51 && first <= OP_16 ? first - 0x50 : null;
  const length = bytes[1];
  return version !== null &&
    length !== undefined &&
    length >= MIN_PROGRAM_BYTES &&
    length <= MAX_PROGRAM_BYTES &&
    bytes.length === length + 2
    ? version
    : null;
}

/**
 * The control flow of `operations`: whether each one runs on every path (outside every OP_IF
 * branch), or why the branches and loops do not balance, which fails a script even where they do
 * not run. A loop of the coin's own (OP_BEGIN … OP_UNTIL) runs its body at least once.
 */
function controlFlow(
  operations: readonly ScriptOperation[],
  coin: InspectorCoin,
): { readonly alwaysRuns: readonly boolean[]; readonly unbalanced: string | null } {
  const frames: ("branch" | "loop")[] = [];
  const alwaysRuns: boolean[] = [];
  const depthLimit = coin.maximumControlDepth;
  for (const op of operations) {
    if (depthLimit !== undefined && frames.length > depthLimit)
      return { alwaysRuns, unbalanced: `its branches and loops nest more than ${depthLimit} deep` };
    alwaysRuns.push(!frames.includes("branch"));
    if (op.data !== null) continue;
    const name = opcodeFact(op.opcode, coin).name;
    if (op.opcode === OP_IF || op.opcode === OP_NOTIF) frames.push("branch");
    else if (op.opcode === OP_ELSE || op.opcode === OP_ENDIF) {
      if (frames.at(-1) !== "branch")
        return {
          alwaysRuns,
          unbalanced: `${op.name} at byte ${op.offset} does not close an open OP_IF`,
        };
      if (op.opcode === OP_ENDIF) frames.pop();
    } else if (name === "OP_BEGIN") frames.push("loop");
    else if (name === "OP_UNTIL") {
      if (frames.at(-1) !== "loop")
        return {
          alwaysRuns,
          unbalanced: `${op.name} at byte ${op.offset} does not close an open OP_BEGIN`,
        };
      frames.pop();
    }
  }
  if (depthLimit !== undefined && frames.length > depthLimit)
    return { alwaysRuns, unbalanced: `its branches and loops nest more than ${depthLimit} deep` };
  return {
    alwaysRuns,
    unbalanced:
      frames.length === 0
        ? null
        : `its ${frames.at(-1) === "loop" ? "OP_BEGIN" : "OP_IF"} is never closed`,
  };
}

/**
 * Whether every path through balanced `operations` runs an operation that `needs` picks: one
 * outside every branch, or an OP_IF whose arms for either value of its condition each need one. Its
 * arms alternate at each OP_ELSE; a missing arm needs nothing. A loop's body runs at least once.
 */
function everyPathRuns(
  operations: readonly ScriptOperation[],
  needs: (op: ScriptOperation, index: number) => boolean,
): boolean {
  let index = 0;
  const isOpcode = (opcode: number): boolean =>
    operations[index]?.data === null && operations[index]?.opcode === opcode;
  const block = (): boolean => {
    let needed = false;
    while (index < operations.length && !isOpcode(OP_ELSE) && !isOpcode(OP_ENDIF)) {
      const op = defined(operations[index]);
      if (isOpcode(OP_IF) || isOpcode(OP_NOTIF)) {
        index += 1;
        const arms = [block()];
        while (isOpcode(OP_ELSE)) {
          index += 1;
          arms.push(block());
        }
        index += 1;
        const onTrue = arms.some((arm, at) => at % 2 === 0 && arm);
        const onFalse = arms.some((arm, at) => at % 2 === 1 && arm);
        needed ||= onTrue && onFalse;
      } else {
        needed ||= needs(op, index);
        index += 1;
      }
    }
    return needed;
  };
  return block();
}

/**
 * Why no input could ever spend `operations` as a redeem or witness script on `coin`, or null: an
 * opcode that fails wherever it stands, a push above the coin's element limit, more opcodes than
 * the coin counts, branches that do not balance, or an opcode that fails when it runs on every
 * path. Coins sent to a wrapper of such a script would be lost.
 */
function unspendableReason(
  operations: readonly ScriptOperation[],
  coin: InspectorCoin,
): string | null {
  const failing = operations.find(
    (op) => op.data === null && opcodeFact(op.opcode, coin).failsAnywhere === true,
  );
  if (failing !== undefined)
    return `it holds ${failing.name}, which fails the script wherever it stands, so no input could spend it`;
  const elementLimit = coin.maximumScriptElementBytes ?? CONSENSUS_LIMITS.maximumScriptElementBytes;
  const long = operations.find((op) => op.data !== null && op.data.length / 2 > elementLimit);
  if (long !== undefined)
    return `its push at byte ${long.offset} is longer than ${elementLimit} bytes, so no input could spend it`;
  const opcodeLimit =
    coin.maximumOpcodes === undefined ? CONSENSUS_LIMITS.maximumOpcodes : coin.maximumOpcodes;
  const counted = operations.filter((op) => op.data === null && op.opcode > OP_16).length;
  if (opcodeLimit !== null && counted > opcodeLimit)
    return `it holds ${counted} opcodes above OP_16, more than the ${opcodeLimit} a script may run or skip, so no input could spend it`;
  const flow = controlFlow(operations, coin);
  if (flow.unbalanced !== null)
    return `${flow.unbalanced}, which fails the script even where it does not run, so no input could spend it`;
  const failsWhenRun = (op: ScriptOperation): boolean =>
    op.data === null && opcodeFact(op.opcode, coin).failsWhenRun === true;
  const fatal = operations.find((op, index) => flow.alwaysRuns[index] === true && failsWhenRun(op));
  if (fatal !== undefined)
    return fatal.offset === 0 && fatal.opcode === OP_RETURN
      ? "it starts with OP_RETURN, so no input could spend it"
      : `${fatal.name} at byte ${fatal.offset} runs on every path and fails the script, so no input could spend it`;
  return everyPathRuns(operations, failsWhenRun)
    ? "each of its paths runs an opcode that fails the script, so no input could spend it"
    : null;
}

/**
 * Why `operations` are a Tapscript leaf on a coin with Taproot, or null: OP_CHECKSIGADD anywhere
 * (BIP342), or a signature checked on every path against a 32-byte x-only key (BIP340). No legacy or
 * SegWit v0 script passes either check, so such a leaf belongs in a Taproot output.
 */
function tapscriptLeafReason(
  operations: readonly ScriptOperation[],
  coin: InspectorCoin,
): string | null {
  if (coin.witness !== "taproot") return null;
  const tapscriptOnly =
    operations.some((op) => op.data === null && op.opcode === OP_CHECKSIGADD) ||
    everyPathRuns(
      operations,
      (op, index) =>
        op.data === null &&
        (op.opcode === OP_CHECKSIG || op.opcode === OP_CHECKSIGVERIFY) &&
        operations[index - 1]?.data?.length === 2 * X_ONLY_KEY_BYTES,
    );
  return tapscriptOnly
    ? "it uses an x-only key or OP_CHECKSIGADD, which only a Tapscript leaf checks; it belongs in a Taproot output"
    : null;
}

function operationMeaning(opcode: number, data: string | null, coin: InspectorCoin): string {
  if (data !== null)
    return `push ${data.length / 2} data byte${data.length === 2 ? "" : "s"} onto the stack`;
  return opcodeFact(opcode, coin).meaning;
}

/** A push in the asm view: as a number up to the coin's number width, as its node writes it, else as hex. */
function pushedValueAsm(data: string, coin: InspectorCoin): string {
  return scriptNumberText(data, coin.asmNumberBytes ?? SCRIPT_NUMBER_BYTES) ?? data;
}

function numberOpcode(opcode: number): number | null {
  if (opcode === 0) return 0;
  return opcode >= 0x51 && opcode <= 0x60 ? opcode - 0x50 : null;
}

function operationScriptNumber(operation: ScriptOperation | undefined): number | null {
  if (operation === undefined) return null;
  const opcodeValue = numberOpcode(operation.opcode);
  if (opcodeValue !== null) return opcodeValue;
  return operation.data === null ? null : scriptNumberOf(operation.data, LOCK_NUMBER_BYTES);
}

/**
 * Well-formed hex whose bytes are no complete Script: a push that runs past the end, or more bytes
 * than a script may hold. Its message names byte offsets and lengths only, never the input.
 */
export class MalformedScriptError extends Error {
  /** What breaks: the script's size, a push's length bytes, or a push's data. */
  readonly code: "too-large" | "missing-length" | "push-past-end";

  constructor(code: MalformedScriptError["code"], message: string) {
    super(message);
    this.name = "MalformedScriptError";
    this.code = code;
  }
}

/**
 * The bytes of Script hex, whitespace removed; refused when malformed or too large. MAX_SCRIPT_SIZE
 * binds the scripts a node executes; an output script, which is never executed when it is an
 * OP_RETURN, is read up to the limit the transaction reader keeps for scriptPubKeys.
 */
function scriptBytes(hexText: string, role: "spending" | "script-pubkey"): Uint8Array {
  const hex = hexText.trim().replaceAll(/\s+/gu, "").toLowerCase();
  if (hex.length === 0) throw new Error("Malformed Script hex: enter at least one byte.");
  if (!/^[0-9a-f]+$/u.test(hex))
    throw new Error(
      "Malformed Script hex: only hexadecimal characters and whitespace are allowed.",
    );
  if (hex.length % 2 !== 0)
    throw new Error("Malformed Script hex: odd-length hex is missing one nibble.");
  const bytes = hexToBytes(hex);
  if (role === "spending" && bytes.length > CONSENSUS_LIMITS.maximumScriptBytes)
    throw new MalformedScriptError(
      "too-large",
      `Script is ${bytes.length} bytes, more than the ${CONSENSUS_LIMITS.maximumScriptBytes} a script may hold.`,
    );
  if (bytes.length > MAXIMUM_SCRIPT_PUBKEY_BYTES)
    throw new MalformedScriptError(
      "too-large",
      `Output script is ${bytes.length} bytes, more than the ${MAXIMUM_SCRIPT_PUBKEY_BYTES} a transaction output is read with.`,
    );
  return bytes;
}

/** The operations of `bytes`, or none where they do not parse. */
function operationsOrNone(bytes: Uint8Array, coin: InspectorCoin): ScriptOperation[] {
  try {
    return scriptOperations(bytes, coin);
  } catch {
    return [];
  }
}

/** The operations of `bytes`, their offsets counted from `base`, the bytes before them. */
function scriptOperations(bytes: Uint8Array, coin: InspectorCoin, base = 0): ScriptOperation[] {
  const operations: ScriptOperation[] = [];
  let offset = 0;
  while (offset < bytes.length) {
    const start = offset;
    const opcode = defined(bytes[offset++]);
    let length: number | null = opcode >= 1 && opcode <= 75 ? opcode : null;
    if (opcode === 0x4c) {
      if (offset >= bytes.length)
        throw new MalformedScriptError(
          "missing-length",
          `Malformed Script: OP_PUSHDATA1 at byte ${base + start} has no length byte.`,
        );
      length = defined(bytes[offset++]);
    }
    if (opcode === 0x4d) {
      if (offset + 2 > bytes.length)
        throw new MalformedScriptError(
          "missing-length",
          `Malformed Script: OP_PUSHDATA2 at byte ${base + start} has no two length bytes.`,
        );
      length = defined(bytes[offset]) | (defined(bytes[offset + 1]) << 8);
      offset += 2;
    }
    if (opcode === 0x4e) {
      if (offset + 4 > bytes.length)
        throw new MalformedScriptError(
          "missing-length",
          `Malformed Script: OP_PUSHDATA4 at byte ${base + start} has no four length bytes.`,
        );
      length =
        (defined(bytes[offset]) |
          (defined(bytes[offset + 1]) << 8) |
          (defined(bytes[offset + 2]) << 16) |
          (defined(bytes[offset + 3]) << 24)) >>>
        0;
      offset += 4;
    }
    let data: string | null = null;
    if (length !== null) {
      if (length > bytes.length - offset)
        throw new MalformedScriptError(
          "push-past-end",
          `Malformed Script: the push at byte ${base + start} needs ${length} bytes, and ${bytes.length - offset} follow it.`,
        );
      data = bytesToHex(bytes.slice(offset, offset + length));
      offset += length;
    }
    operations.push({
      offset: base + start,
      opcode,
      name: data === null ? opcodeFact(opcode, coin).name : `PUSH(${length})`,
      data,
      meaning: operationMeaning(opcode, data, coin),
    });
  }
  return operations;
}

/** A compressed, uncompressed or hybrid public key, as Bitcoin Core's CPubKey::ValidSize admits. */
const PUBLIC_KEY = /^(?:0[23][0-9a-f]{64}|0[467][0-9a-f]{128})$/u;

function multisigAt(
  ops: readonly ScriptOperation[],
  start: number,
): { end: number; text: string } | null {
  const required = numberOpcode(ops[start]?.opcode ?? -1);
  if (required === null || required < 1) return null;
  let index = start + 1;
  let keys = 0;
  while (ops[index]?.data !== null && PUBLIC_KEY.test(ops[index]?.data ?? "")) {
    keys += 1;
    index += 1;
  }
  const total = numberOpcode(ops[index]?.opcode ?? -1);
  if (total !== keys || required > keys || ops[index + 1]?.opcode !== 0xae) return null;
  return { end: index + 2, text: `${required}-of-${keys} multisig` };
}

function lockAt(
  ops: readonly ScriptOperation[],
  start: number,
  coin: InspectorCoin,
): { next: number; condition: string } | null {
  const lock = operationScriptNumber(ops[start]);
  const lockOp = ops[start + 1]?.opcode;
  const terminal = ops[start + 2]?.opcode;
  if (
    lock === null ||
    (lockOp !== 0xb1 && lockOp !== 0xb2) ||
    (terminal !== 0x69 && terminal !== 0x75)
  )
    return null;
  // OP_VERIFY fails on a zero, whatever the lock opcode allowed: no branch spends through it.
  if (terminal === 0x69 && lock === 0) return null;
  // Where BIP112 is not active, CSV is OP_NOP3 and checks nothing, as its opcode line says.
  if (lockOp === 0xb2 && !coin.relativeLocks)
    return {
      next: start + 3,
      condition: `no delay (OP_CHECKSEQUENCEVERIFY is OP_NOP3 on ${coin.name}, which does nothing)`,
    };
  // A negative operand fails the lock opcode: no branch spends through it.
  if (lock < 0) return null;
  if (lockOp === 0xb1) return { next: start + 3, condition: `absolute lock ${lock}` };
  // BIP112: with its disable flag set, CSV checks nothing, so the branch has no delay.
  const sequence = new RelativeSequence(lock);
  const condition = sequence.disabled
    ? "no delay (the CSV operand has its disable flag set)"
    : `relative delay ${sequence.delay}`;
  return { next: start + 3, condition };
}

function recoveryBranchAt(
  ops: readonly ScriptOperation[],
  start: number,
  coin: InspectorCoin,
): { end: number; text: string } | null {
  const lock = lockAt(ops, start, coin);
  if (lock === null) return null;
  const singleKey = ops[lock.next];
  if (/^(02|03)[0-9a-f]{64}$/u.test(singleKey?.data ?? "") && ops[lock.next + 1]?.opcode === 0xac) {
    return { end: lock.next + 2, text: `one recovery key after ${lock.condition}` };
  }
  const multisig = multisigAt(ops, lock.next);
  if (multisig !== null)
    return { end: multisig.end, text: `${multisig.text} after ${lock.condition}` };
  return null;
}

function infer(ops: readonly ScriptOperation[], coin: InspectorCoin): string {
  const direct = multisigAt(ops, 0);
  if (direct?.end === ops.length) return direct.text;
  if (ops[0]?.opcode === 0x63) {
    const primary = multisigAt(ops, 1);
    if (primary !== null && ops[primary.end]?.opcode === 0x67) {
      const recovery = recoveryBranchAt(ops, primary.end + 1, coin);
      if (
        recovery !== null &&
        ops[recovery.end]?.opcode === 0x68 &&
        recovery.end + 1 === ops.length
      ) {
        return `${primary.text} immediately OR ${recovery.text}`;
      }
      if (ops[primary.end + 1]?.opcode === 0x63) {
        const first = recoveryBranchAt(ops, primary.end + 2, coin);
        if (first !== null && ops[first.end]?.opcode === 0x67) {
          const second = recoveryBranchAt(ops, first.end + 1, coin);
          if (
            second !== null &&
            ops[second.end]?.opcode === 0x68 &&
            ops[second.end + 1]?.opcode === 0x68 &&
            second.end + 2 === ops.length
          ) {
            return `${primary.text} immediately OR ${first.text} OR ${second.text}`;
          }
        }
      }
    }
  }
  const recovery = recoveryBranchAt(ops, 0, coin);
  if (recovery?.end === ops.length) return recovery.text;
  return "No supported multisig/timelock template recognized; review every opcode manually.";
}

export function decodeScript(
  hexText: string,
  chain: PsbtChain,
  network: PsbtNetwork,
  role: "spending" | "script-pubkey",
): DecodedScript {
  const coin = InspectorNetworkChoice.coin(chain);
  const bytes = scriptBytes(hexText, role);
  // An output's token prefix is no Script: the operations are its locking bytecode's, after it.
  const token = role === "script-pubkey" ? (coin.tokenOutput?.(bytes) ?? null) : null;
  const locking = token?.lockingBytecode ?? bytes;
  // A prefix that cannot be read leaves no locking bytecode: its bytes are read as Script where
  // they parse, and otherwise shown with no operations.
  const operations =
    token?.malformed === true
      ? operationsOrNone(bytes, coin)
      : scriptOperations(locking, coin, bytes.length - locking.length);
  const direct = describeScript(bytes, chain, network);
  const wrappers: ScriptWrapper[] = [];
  const wrapperNotes: string[] = [];
  if (role === "spending") {
    const own = coin.ownScriptHash;
    const unspendable =
      unspendableReason(operations, coin) ?? tapscriptLeafReason(operations, coin);
    // A script-hash output, a witness program on a coin with SegWit, or an output form of the coin's
    // own is no redeem or witness script: only a version 0 program of 20 or 32 bytes may sit in
    // P2SH (BIP141), and nothing in P2WSH.
    const scriptHashForm =
      P2SH_FORM.test(bytesToHex(bytes)) || (own?.hashOf(bytes) ?? null) !== null;
    const ownForm = (coin.ownOutputType?.(bytes) ?? null) !== null;
    const version = coin.witness === "none" ? null : witnessVersion(bytes);
    const itself =
      scriptHashForm || ownForm
        ? `it is itself a ${direct.type} output script`
        : version === null
          ? null
          : `it is itself a version ${version} witness program of ${bytes.length - 2} bytes`;
    const nestable = version === 0 && VERSION_0_PROGRAM_BYTES.has(bytes.length - 2);
    const redeemLimit = redeemScriptLimit(coin);
    const scriptHashRefusal =
      unspendable ??
      (itself !== null && !nestable
        ? itself
        : bytes.length > redeemLimit
          ? `it is longer than ${redeemLimit} bytes, the longest redeem script a scriptSig can push`
          : null);
    // Policy refuses a SegWit v0 spend whose signature check meets an uncompressed key (BIP143,
    // WITNESS_PUBKEYTYPE): refused when every path checks one. OP_CHECKSIG checks the key pushed
    // before it; OP_CHECKMULTISIG with at least one signature checks first the key pushed last.
    const uncompressedCheck =
      unspendable === null &&
      everyPathRuns(operations, (op, index) => {
        if (op.data !== null) return false;
        if (op.opcode === OP_CHECKSIG || op.opcode === OP_CHECKSIGVERIFY)
          return UNCOMPRESSED_KEY.test(operations[index - 1]?.data ?? "");
        if (op.opcode !== OP_CHECKMULTISIG && op.opcode !== OP_CHECKMULTISIGVERIFY) return false;
        const keys = multisigCount(operations[index - 1]);
        const required = keys === null ? null : multisigCount(operations[index - 2 - keys]);
        return (
          keys !== null &&
          keys >= 1 &&
          required !== null &&
          required >= 1 &&
          UNCOMPRESSED_KEY.test(operations[index - 2]?.data ?? "")
        );
      });
    const witnessRefusal =
      coin.witness === "none"
        ? null
        : (unspendable ??
          itself ??
          (uncompressedCheck
            ? "it holds an uncompressed public key, which a SegWit v0 spend may not use (BIP143 policy)"
            : null));
    if (scriptHashRefusal === null) {
      const p2sh = Uint8Array.of(0xa9, 0x14, ...hash160(bytes), 0x87);
      const p2shDescription = describeScript(p2sh, chain, network);
      if (p2shDescription.address !== null) {
        wrappers.push({
          label: `${coin.name} P2SH`,
          address: p2shDescription.address,
          scriptPubKey: bytesToHex(p2sh),
        });
        // Bitcoin Cash's legacy form, or Litecoin's old 3… form, of the same output.
        if (p2shDescription.otherForm !== null)
          wrappers.push({
            label: `${coin.name} P2SH · ${p2shDescription.otherForm.label.toLowerCase()}`,
            address: p2shDescription.otherForm.address,
            scriptPubKey: bytesToHex(p2sh),
          });
      }
      // The coin's own script-hash output commits to the same redeem script, under the same limit.
      if (own !== undefined) {
        const output = own.scriptPubKey(own.redeemHash(bytes));
        const description = describeScript(output, chain, network);
        if (description.address !== null)
          wrappers.push({
            label: `${coin.name} ${own.name}`,
            address: description.address,
            scriptPubKey: bytesToHex(output),
          });
      }
    }
    if (coin.witness !== "none" && witnessRefusal === null) {
      const p2wsh = Uint8Array.of(0x00, 0x20, ...sha256(bytes));
      const description = describeScript(p2wsh, chain, network);
      if (description.address !== null)
        wrappers.push({
          label: `${coin.name} P2WSH`,
          address: description.address,
          scriptPubKey: bytesToHex(p2wsh),
        });
    }
    const scriptHashNames = ["P2SH", ...(own === undefined ? [] : [own.name])];
    if (scriptHashRefusal !== null && scriptHashRefusal === witnessRefusal)
      wrapperNotes.push(
        `No ${coin.name} ${[...scriptHashNames, "P2WSH"].join(" or ")} address: ${scriptHashRefusal}.`,
      );
    else {
      if (scriptHashRefusal !== null)
        wrapperNotes.push(
          `No ${coin.name} ${scriptHashNames.join(" or ")} address: ${scriptHashRefusal}.`,
        );
      if (witnessRefusal !== null)
        wrapperNotes.push(`No ${coin.name} P2WSH address: ${witnessRefusal}.`);
    }
  }
  return {
    hex: bytesToHex(bytes),
    byteLength: bytes.length,
    asm: operations
      .map((op) => (op.data === null ? op.name : pushedValueAsm(op.data, coin)))
      .join(" "),
    operations,
    classification: direct.type,
    directAddress: direct.address,
    tokens: token?.summary ?? null,
    inferredPolicy: infer(operations, coin),
    wrappers,
    wrapperNotes,
  };
}
