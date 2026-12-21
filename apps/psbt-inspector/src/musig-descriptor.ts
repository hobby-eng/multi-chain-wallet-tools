import { DESCRIPTOR_FRAGMENTS } from "./descriptor-fragments.js";
import { findMatchingClose, splitTopLevelArguments } from "./balanced-syntax.js";
import { tapLeafHash } from "@scure/btc-signer/payment.js";
import { materializeDescriptorKey, validateDescriptorPublicKey } from "@ckd/core/descriptor-key.js";
import { compilePolicyMiniscript } from "./miniscript-engine.js";
import { CONSENSUS_LIMITS } from "./consensus-limits.js";
import { HDKey } from "@scure/bip32";
import { bip32VersionsFor } from "@ckd/core/networks.js";
import { taprootTweakPubkey } from "@scure/btc-signer/utils.js";
import { keyAggregate, sortKeys } from "@scure/btc-signer/musig2.js";
import { bytesToHex, hexToBytes, secp256k1, sha256 } from "@ckd/core/crypto.js";
import type { PsbtNetwork } from "./psbt.js";
import { InspectorNetworkProfile } from "./network-profile.js";
import { defined } from "@ckd/core/defined.js";
import { keySteps, resolvedSteps } from "./descriptor-policy.js";

interface MusigKeyAnalysis {
  readonly participantCount: number;
  readonly sortedParticipantKeys: readonly string[];
  readonly aggregateCompressedKey: string;
  readonly aggregateXOnlyKey: string;
  readonly syntheticXpub: string | null;
  /** How the aggregate key was made, with the steps resolved at the branch and index used. */
  readonly derivation: string;
  /** The aggregate's own steps as written (`/<0;1>/*`); null where the participants derive. */
  readonly derivationTemplate: string | null;
}

export interface MusigDescriptorAnalysis {
  readonly keys: readonly MusigKeyAnalysis[];
  readonly outputScript: string | null;
  readonly address: string | null;
}

/** Joins the paths of a derivation row: "/0/7 and /1/7". */
const LIST = new Intl.ListFormat("en");

const SYNTHETIC_CHAIN_CODE = hexToBytes(
  "868087ca02a6f974c4598924c36b57762d32cb45717167e300622c7167e38965",
);

const matchingClose = (text: string, open: number): number =>
  findMatchingClose(text, open, "(", ")", "MuSig2 expression");
const splitTopLevel = (text: string): string[] =>
  splitTopLevelArguments(text, { context: "MuSig2 expression", includeAngles: true });

function parseParticipant(
  expression: string,
  network: PsbtNetwork,
  wildcardIndex: number,
  branch: 0 | 1,
): { publicKey: Uint8Array; xpub: boolean; ranged: boolean; multipath: boolean } {
  validateDescriptorPublicKey(expression, network, { wildcardIndex });
  const withoutOrigin = expression.replace(/^\[[^\]]+\]/u, "");
  if (/^(02|03)[0-9a-fA-F]{64}$/u.test(withoutOrigin)) {
    const publicKey = hexToBytes(withoutOrigin);
    secp256k1.Point.fromBytes(publicKey);
    return { publicKey, xpub: false, ranged: false, multipath: false };
  }
  const match = /^([xt]pub[1-9A-HJ-NP-Za-km-z]+)(.*)$/u.exec(withoutOrigin);
  if (match === null)
    throw new Error(
      "BIP-390 participants must be compressed public keys or public extended keys; private keys are not accepted.",
    );
  const expectedPrefix = network === "mainnet" ? "xpub" : "tpub";
  if (!defined(match[1]).startsWith(expectedPrefix))
    throw new Error(
      `The selected ${network} network requires ${expectedPrefix} MuSig2 participant keys.`,
    );
  const suffix = defined(match[2]);
  const publicKey = hexToBytes(
    materializeDescriptorKey(expression, network, branch, wildcardIndex),
  );
  return { publicKey, xpub: true, ranged: suffix.includes("*"), multipath: suffix.includes("<") };
}

function aggregate(publicKeys: readonly Uint8Array[]): {
  compressed: Uint8Array;
  xOnly: Uint8Array;
} {
  if (publicKeys.length < 1)
    throw new Error("BIP-390 musig() requires at least one participant key.");
  const sorted = sortKeys([...publicKeys]);
  const context = keyAggregate(sorted);
  return {
    compressed: context.aggPublicKey.toBytes(true),
    xOnly: context.aggPublicKey.toBytes(true).slice(1),
  };
}

function parseMusigExpression(
  expression: string,
  network: PsbtNetwork,
  wildcardIndex: number,
  branch: 0 | 1 = 0,
): MusigKeyAnalysis {
  if (!expression.startsWith("musig(")) throw new Error("Expected a musig() key expression.");
  const close = matchingClose(expression, 5);
  const suffix = expression.slice(close + 1);
  if (
    suffix.includes("*") &&
    (!suffix.endsWith("/*") || suffix.indexOf("*") !== suffix.lastIndexOf("*"))
  )
    throw new Error("MuSig2 derivation permits at most one final wildcard.");
  if (/[hH']/u.test(suffix))
    throw new Error("BIP-390 MuSig2 derivation cannot contain hardened child steps.");
  if (suffix.length > 0 && !suffix.startsWith("/"))
    throw new Error("Unexpected data after musig() expression.");
  const participantExpressions = splitTopLevel(expression.slice(6, close));
  if (participantExpressions.some((participant) => participant.includes("musig(")))
    throw new Error("BIP-390 musig() expressions cannot be nested.");
  if (participantExpressions.length > 999)
    throw new Error("BIP-390 musig() supports at most 999 participant keys.");
  const participants = participantExpressions.map((participant) =>
    parseParticipant(participant, network, wildcardIndex, branch),
  );
  let aggregateKey = aggregate(participants.map(({ publicKey }) => publicKey));
  let syntheticXpub: string | null = null;
  if (suffix.length > 0) {
    if (participants.some(({ xpub }) => !xpub))
      throw new Error(
        "A derived BIP-390 musig() expression requires every participant to be an xpub.",
      );
    if (participants.some(({ ranged, multipath }) => ranged || multipath)) {
      throw new Error(
        "BIP-390 does not allow participant wildcard/multipath derivation together with aggregate-key derivation.",
      );
    }
    const versions = bip32VersionsFor(network);
    const synthetic = new HDKey({
      publicKey: aggregateKey.compressed,
      chainCode: SYNTHETIC_CHAIN_CODE,
      versions,
    });
    syntheticXpub = synthetic.publicExtendedKey;
    // Reuse the ordinary BIP32 suffix validator before choosing a branch.
    const derived = hexToBytes(
      materializeDescriptorKey(`${syntheticXpub}${suffix}`, network, branch, wildcardIndex),
    );
    aggregateKey = { compressed: derived, xOnly: derived.slice(1) };
  }
  const sortedParticipantKeys = sortKeys(participants.map(({ publicKey }) => publicKey)).map(
    bytesToHex,
  );
  return {
    participantCount: participants.length,
    sortedParticipantKeys,
    aggregateCompressedKey: bytesToHex(aggregateKey.compressed),
    aggregateXOnlyKey: bytesToHex(aggregateKey.xOnly),
    syntheticXpub,
    // The steps as this output took them: /<0;1>/* read as /<0;1>/7 left the branch open
    // (AUD-041-UI006).
    derivation:
      suffix.length === 0
        ? participantDerivation(participantExpressions, branch, wildcardIndex)
        : `BIP-328 synthetic aggregate xpub derived at ${resolvedSteps(suffix, branch, wildcardIndex)}`,
    derivationTemplate: suffix.length === 0 ? null : suffix,
  };
}

/** How participants that derive their own keys were derived, each distinct path named once. */
function participantDerivation(
  participants: readonly string[],
  branch: 0 | 1,
  index: number,
): string {
  const paths = new Set(
    participants.map((participant) => resolvedSteps(keySteps(participant), branch, index)),
  );
  const derived = [...paths].filter((path) => path.length > 0);
  const forms = [
    ...(derived.length === 0 ? [] : [`derived at ${LIST.format(derived)}`]),
    ...(paths.has("") ? ["as written"] : []),
  ];
  return `participant keys ${LIST.format(forms)}, then KeySort + KeyAgg`;
}

function musigExpressions(text: string): string[] {
  const expressions: string[] = [];
  let offset = 0;
  while (true) {
    const start = text.indexOf("musig(", offset);
    if (start === -1) return expressions;
    const close = matchingClose(text, start + 5);
    let end = close + 1;
    while (text[end] === "/") {
      end += 1;
      if (text[end] === "<") {
        const closing = text.indexOf(">", end);
        if (closing === -1) throw new Error("MuSig2 multipath expression is unclosed.");
        end = closing + 1;
      } else {
        while (end < text.length && /[0-9*hH']/u.test(defined(text[end]))) end += 1;
      }
    }
    if (end < text.length && ![",", ")", "}"].includes(defined(text[end]))) {
      throw new Error(`Unexpected MuSig2 key suffix beginning with ${JSON.stringify(text[end])}.`);
    }
    expressions.push(text.slice(start, end));
    offset = end;
  }
}

export function analyzeMusigDescriptor(
  input: string,
  network: PsbtNetwork,
  wildcardIndex: number,
  branch: 0 | 1 = 0,
): MusigDescriptorAnalysis | null {
  const payload = defined(
    input
      .trim()
      .replaceAll("\\_", "_")
      .replaceAll("\\*", "*")
      .replaceAll(/\s+/gu, "")
      .split("#")[0],
  );
  const type = /^(rawtr|tr|sp)\(/u.exec(payload)?.[1];
  const expressions = musigExpressions(payload);
  if (expressions.length === 0) return null;
  if (type === undefined)
    throw new Error("BIP-390 musig() is permitted only inside tr(), rawtr(), or sp() descriptors.");
  const keys = expressions.map((expression) =>
    parseMusigExpression(expression, network, wildcardIndex, branch),
  );
  if (type === "sp") return { keys, outputScript: null, address: null };
  const payment = compileTaprootDescriptor(payload, network, wildcardIndex, branch);
  return { keys, outputScript: bytesToHex(payment.script), address: payment.address };
}

/** A Taproot descriptor compiled at one branch and index. */
export interface CompiledTaproot {
  readonly script: Uint8Array;
  readonly address: string;
  /**
   * The descriptor of this one output, without checksum: each key written as the x-only key it
   * derives at this branch and index, a musig() as its aggregate key, and a sortedmulti_a() as a
   * multi_a() in sorted order.
   */
  readonly concrete: string;
  /**
   * The Miniscript analysis of each Tapscript leaf, in the order the tree lists the leaves, made
   * from the x-only keys the leaf derives at this branch and index.
   */
  readonly leafAnalyses: readonly string[];
}

/** Expand keys before sorting/compiling, and preserve the exact binary tree. */
export function compileTaprootDescriptor(
  payload: string,
  network: PsbtNetwork,
  wildcardIndex: number,
  branch: 0 | 1 = 0,
): CompiledTaproot {
  const leafAnalyses: string[] = [];
  function key(text: string): string {
    if (text.startsWith("musig("))
      return parseMusigExpression(text, network, wildcardIndex, branch).aggregateXOnlyKey;
    validateDescriptorPublicKey(text, network, { allowXOnly: true, wildcardIndex });
    const bare = text.replace(/^\[[^\]]+\]/u, "");
    const concrete = /^[0-9a-fA-F]{64}$/u.test(bare)
      ? bare.toLowerCase()
      : materializeDescriptorKey(text, network, branch, wildcardIndex);
    if (concrete.length !== 64 && concrete.length !== 66)
      throw new Error("Taproot keys must be x-only or compressed points.");
    return concrete.length === 66 ? concrete.slice(2) : concrete;
  }
  function fragment(text: string): string {
    const match = /^([a-z]*:)?([a-z0-9_]+)\(/u.exec(text);
    if (match === null) return text;
    const open = match[0].length - 1;
    if (matchingClose(text, open) !== text.length - 1)
      throw new Error("Unexpected data after Tapscript fragment.");
    const name = defined(match[2]);
    let args = splitTopLevel(text.slice(open + 1, -1));
    if (DESCRIPTOR_FRAGMENTS.has("scriptKeys", name)) {
      if (args.length !== 1) throw new Error("Invalid key fragment arity.");
      args = [key(defined(args[0]))];
    } else if (name === "multi_a" || name === "sortedmulti_a") {
      const threshold = Number(args[0]);
      if (!/^[1-9][0-9]*$/u.test(defined(args[0])) || threshold > args.length - 1)
        throw new Error("Invalid Tapscript multisig threshold.");
      const keys = args.slice(1).map(key);
      args = [defined(args[0]), ...(name === "sortedmulti_a" ? keys.sort() : keys)];
    } else args = args.map(fragment);
    return `${match[1] ?? ""}${name === "sortedmulti_a" ? "multi_a" : name}(${args.join(",")})`;
  }
  const tapBranchHash = (left: Uint8Array, right: Uint8Array): Uint8Array => {
    const [first, second] = bytesToHex(left) < bytesToHex(right) ? [left, right] : [right, left];
    const tag = sha256(new TextEncoder().encode("TapBranch"));
    return sha256(Uint8Array.of(...tag, ...tag, ...first, ...second));
  };
  /** The BIP341 hash of the tree `text` and the tree written with its derived keys. */
  function compiledTree(text: string, depth = 0): { hash: Uint8Array; text: string } {
    if (depth > CONSENSUS_LIMITS.maximumTaprootTreeDepth)
      throw new Error("Taproot tree exceeds 128 levels.");
    if (text.startsWith("{")) {
      if (!text.endsWith("}")) throw new Error("Unclosed Taproot tree.");
      const nodes = splitTopLevel(text.slice(1, -1));
      if (nodes.length !== 2)
        throw new Error("Taproot tree branches must have exactly two children.");
      const left = compiledTree(defined(nodes[0]), depth + 1);
      const right = compiledTree(defined(nodes[1]), depth + 1);
      return { hash: tapBranchHash(left.hash, right.hash), text: `{${left.text},${right.text}}` };
    }
    const concrete = fragment(text);
    const leaf = compilePolicyMiniscript(concrete, { tapscript: true, context: "tapscript" });
    leafAnalyses.push(leaf.analysis);
    return { hash: tapLeafHash(leaf.script), text: concrete };
  }
  const type = payload.startsWith("rawtr(") ? "rawtr" : "tr";
  const open = payload.indexOf("(");
  if (matchingClose(payload, open) !== payload.length - 1)
    throw new Error("Unexpected data after Taproot descriptor.");
  const args = splitTopLevel(payload.slice(open + 1, -1));
  if (args.length < 1 || args.length > (type === "tr" ? 2 : 1))
    throw new Error("Invalid Taproot descriptor arity.");
  const internalKey = key(defined(args[0]));
  const internal = hexToBytes(internalKey);
  const tree = args[1] === undefined ? null : compiledTree(args[1]);
  // rawtr() names the output key itself (BIP-394): no tweak.
  const output =
    type === "rawtr"
      ? witnessV1Output(internal, network)
      : taprootOutput(internal, tree?.hash ?? null, network);
  const concrete = `${type}(${internalKey}${tree === null ? "" : `,${tree.text}`})`;
  return { ...output, concrete, leafAnalyses };
}

/** The version 1 witness output of the x-only key `outputKey` and its address. */
function witnessV1Output(
  outputKey: Uint8Array,
  network: PsbtNetwork,
): { script: Uint8Array; address: string } {
  return {
    script: Uint8Array.of(0x51, 0x20, ...outputKey),
    address: new InspectorNetworkProfile("bitcoin", network).witnessAddress(1, outputKey),
  };
}

/**
 * The P2TR output of the x-only `internalKey` committed to the script tree whose BIP341 root is
 * `merkleRoot`, or to no script tree (null). Any consensus-valid leaf may sit in the tree. The
 * dependency's p2tr() is not used: it refuses leaves it reads as legacy output scripts, a valid
 * pkh() leaf among them (AUD-041-FUN003).
 */
export function taprootOutput(
  internalKey: Uint8Array,
  merkleRoot: Uint8Array | null,
  network: PsbtNetwork,
): { script: Uint8Array; address: string } {
  const [outputKey] = taprootTweakPubkey(internalKey, merkleRoot ?? new Uint8Array(0));
  return witnessV1Output(outputKey, network);
}
