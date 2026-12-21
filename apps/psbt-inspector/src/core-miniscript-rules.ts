import { CONSENSUS_LIMITS } from "./consensus-limits.js";
import { DESCRIPTOR_FRAGMENTS } from "./descriptor-fragments.js";
import { expression, type ExpressionNode } from "./descriptor-policy.js";

// What Bitcoin Core's descriptor parser (descriptor.cpp and miniscript.h) refuses in wsh() and tr()
// although the pinned compiler builds a script for it: a top level that is not type B
// (IsValidTopLevel), a policy that is not sane (IsSane), and one that no witness satisfies
// (IsNotSatisfiable). An address for such a policy is one no Core wallet imports, and some of them
// are spendable without a signature, so the policy builder refuses them before anything is shown.
// The compiler reports sanity; the resource limits and satisfiability are counted here as
// miniscript.h counts them.

/** Why the compiler finds a policy not sane, in the order of Bitcoin Core's IsSane. */
export type NotSaneReason =
  "no-signature" | "malleable" | "repeated-key" | "mixed-locks" | "not-type-b";

const NOT_SANE: Readonly<Record<NotSaneReason, string>> = {
  "no-signature": "a spending path needs no signature",
  malleable: "a third party could change a valid witness (malleable)",
  "repeated-key": "a public key appears more than once",
  "mixed-locks": "one spending path mixes block-height and time locks",
  "not-type-b": "its top level is not a complete Miniscript expression (type B)",
};

/** The compiler's sanity facts of one policy. */
interface SanityFacts {
  readonly issane: boolean;
  readonly needsSignature: boolean;
  readonly nonMalleable: boolean;
  readonly hasDuplicateKeys: boolean;
  readonly timelockMix: boolean;
}

/**
 * The verdict of a sanity check in Bitcoin Core's words: "sane", or "not sane: " and the reason
 * Core gives when it refuses the policy. One wording for the analysis rows and the refusals.
 */
export function sanityVerdict(reason: NotSaneReason | null): string {
  return reason === null ? "sane" : `not sane: ${NOT_SANE[reason]}`;
}

/** The first reason the compiler's facts give for a policy that is not sane; null when it is. */
export function notSaneReason(facts: SanityFacts): NotSaneReason | null {
  if (facts.issane) return null;
  if (!facts.needsSignature) return "no-signature";
  if (!facts.nonMalleable) return "malleable";
  if (facts.hasDuplicateKeys) return "repeated-key";
  if (facts.timelockMix) return "mixed-locks";
  return "not-type-b";
}

/** A compiled policy as the rules read it. */
interface CompiledFacts {
  readonly script: Uint8Array;
  /** Its non-push opcodes, each counted toward the opcode limit whether it runs or not. */
  readonly opcodes: number;
  readonly notSane: NotSaneReason | null;
}

/** The worst case of a satisfaction and of a dissatisfaction; null where there is none. */
interface Costs {
  readonly sat: number | null;
  readonly dsat: number | null;
}

/** What one count adds per fragment: witness items, or opcodes that CHECKMULTISIG runs per key. */
interface CostModel {
  /** What an IF branch adds: its selector is one witness item and no opcode. */
  readonly selector: number;
  readonly leaf: (node: ExpressionNode) => Costs | null;
}

/** A fragment with no satisfaction and no dissatisfaction; a missing subexpression counts so. */
const NONE: Costs = { sat: null, dsat: null };

const plus = (...values: readonly (number | null)[]): number | null =>
  values.reduce<number | null>(
    (total, value) => (total === null || value === null ? null : total + value),
    0,
  );
const either = (left: number | null, right: number | null): number | null =>
  left === null ? right : right === null ? left : Math.max(left, right);

const keyCount = (node: ExpressionNode): number => node.args.length - 1;
const threshold = (node: ExpressionNode): number => Number(node.args[0]);

/** Leaves shared by both counts: constants and locks need no witness item and run no key. */
function commonLeaf(node: ExpressionNode): Costs | null {
  if (node.name === "0") return { sat: null, dsat: 0 };
  if (node.name === "1") return { sat: 0, dsat: null };
  if (DESCRIPTOR_FRAGMENTS.has("timelocks", node.name)) return { sat: 0, dsat: null };
  return null;
}

/** Witness items of a satisfaction, as miniscript.h's stack size counts them. */
const WITNESS_ITEMS: CostModel = {
  selector: 1,
  leaf: (node) => {
    if (node.name === "pk" || node.name === "pk_k") return { sat: 1, dsat: 1 };
    if (node.name === "pkh" || node.name === "pk_h") return { sat: 2, dsat: 2 };
    if (DESCRIPTOR_FRAGMENTS.has("hashes", node.name)) return { sat: 1, dsat: null };
    if (node.name === "multi") return { sat: threshold(node) + 1, dsat: threshold(node) + 1 };
    if (node.name === "multi_a") return { sat: keyCount(node), dsat: keyCount(node) };
    return commonLeaf(node);
  },
};

/** Opcodes CHECKMULTISIG runs for its keys, which count toward the limit only when it runs. */
const MULTISIG_KEY_OPCODES: CostModel = {
  selector: 0,
  leaf: (node) => {
    if (node.name === "multi") return { sat: keyCount(node), dsat: keyCount(node) };
    if (DESCRIPTOR_FRAGMENTS.has("scriptKeys", node.name) || node.name === "multi_a")
      return { sat: 0, dsat: 0 };
    if (DESCRIPTOR_FRAGMENTS.has("hashes", node.name)) return { sat: 0, dsat: null };
    return commonLeaf(node);
  },
};

/** Either branch of an IF, each behind its selector. */
function branches(left: Costs, right: Costs, selector: number): Costs {
  return {
    sat: either(plus(left.sat, selector), plus(right.sat, selector)),
    dsat: either(plus(left.dsat, selector), plus(right.dsat, selector)),
  };
}

/** thresh(k, …): every way of satisfying k of the subexpressions and dissatisfying the others. */
function thresholdCosts(k: number, subs: readonly Costs[]): Costs {
  let sats: (number | null)[] = [0];
  for (const sub of subs) {
    const next = [plus(sats[0] ?? null, sub.dsat)];
    for (let index = 1; index < sats.length; index += 1)
      next.push(
        either(plus(sats[index] ?? null, sub.dsat), plus(sats[index - 1] ?? null, sub.sat)),
      );
    next.push(plus(sats.at(-1) ?? null, sub.sat));
    sats = next;
  }
  return { sat: sats[k] ?? null, dsat: sats[0] ?? null };
}

/** The combinators, as miniscript.h combines the counts of their subexpressions. */
function combinedCosts(node: ExpressionNode, subs: readonly Costs[], model: CostModel): Costs {
  const [x = NONE, y = NONE, z = NONE] = subs;
  switch (node.name) {
    case "and_v":
      return { sat: plus(x.sat, y.sat), dsat: null };
    case "and_b":
      return { sat: plus(x.sat, y.sat), dsat: plus(x.dsat, y.dsat) };
    case "and_n":
      return { sat: plus(x.sat, y.sat), dsat: x.dsat };
    case "andor":
      return {
        sat: either(plus(x.sat, y.sat), plus(x.dsat, z.sat)),
        dsat: plus(x.dsat, z.dsat),
      };
    case "or_b":
      return {
        sat: either(plus(x.dsat, y.sat), plus(x.sat, y.dsat)),
        dsat: plus(x.dsat, y.dsat),
      };
    case "or_c":
      return { sat: either(x.sat, plus(x.dsat, y.sat)), dsat: null };
    case "or_d":
      return { sat: either(x.sat, plus(x.dsat, y.sat)), dsat: plus(x.dsat, y.dsat) };
    case "or_i":
      return branches(x, y, model.selector);
    case "thresh":
      return thresholdCosts(threshold(node), subs);
    default:
      throw new Error(`Unsupported Miniscript fragment for the resource count: ${node.name}.`);
  }
}

/** One wrapper letter around `inner`. */
function wrappedCosts(inner: Costs, letter: string, model: CostModel): Costs {
  const zero: Costs = { sat: null, dsat: 0 };
  switch (letter) {
    case "d":
      return { sat: plus(model.selector, inner.sat), dsat: model.selector };
    case "j":
      return { sat: inner.sat, dsat: model.selector };
    case "v":
    case "t":
      return { sat: inner.sat, dsat: null };
    case "l":
      return branches(zero, inner, model.selector);
    case "u":
      return branches(inner, zero, model.selector);
    default:
      // a, s, c and n move or check values without changing what a witness holds or runs.
      return inner;
  }
}

function costs(node: ExpressionNode, model: CostModel): Costs {
  const leaf = model.leaf(node);
  const own =
    leaf ??
    combinedCosts(
      node,
      node.args
        .filter((argument): argument is ExpressionNode => typeof argument !== "string")
        .map((sub) => costs(sub, model)),
      model,
    );
  // The last wrapper letter is the innermost.
  return node.wrappers
    .split("")
    .reduceRight((inner, letter) => wrappedCosts(inner, letter, model), own);
}

/**
 * Refuses a compiled policy that Bitcoin Core's descriptor parser refuses in wsh() or tr(): not
 * sane or not type B, with no satisfying witness, a P2WSH witness script over 3,600 bytes, more
 * than 100 witness items or more than 201 opcodes, or a Tapscript witness of more than 1,000 items.
 */
export function assertCoreMiniscript(
  miniscript: string,
  compiled: CompiledFacts,
  context: "p2wsh" | "tapscript",
): void {
  const refuse = (reason: string): never => {
    throw new Error(`Bitcoin Core refuses this Miniscript policy: ${reason}. Nothing was built.`);
  };
  const over = (subject: string, count: number, unit: string, limit: number): void => {
    if (count > limit)
      refuse(
        `${subject} ${count.toLocaleString("en")} ${unit}, over the limit of ${limit.toLocaleString("en")}`,
      );
  };
  if (compiled.notSane !== null) refuse(NOT_SANE[compiled.notSane]);
  const tree = expression(miniscript);
  if (tree === null) return refuse("its fragments could not be read for the resource count");
  const witnessItems = costs(tree, WITNESS_ITEMS).sat;
  if (witnessItems === null) return refuse("no witness can satisfy it");
  if (context === "tapscript") {
    over(
      "a satisfying witness needs",
      witnessItems,
      "stack items",
      CONSENSUS_LIMITS.maximumStackItems,
    );
    return;
  }
  const { maximumStandardWitnessScriptBytes, maximumStandardWitnessItems } = CONSENSUS_LIMITS;
  over(
    "its witness script has",
    compiled.script.length,
    "bytes",
    maximumStandardWitnessScriptBytes,
  );
  over("a satisfying witness needs", witnessItems, "items", maximumStandardWitnessItems);
  const opcodes = compiled.opcodes + (costs(tree, MULTISIG_KEY_OPCODES).sat ?? 0);
  over("a satisfaction can run", opcodes, "opcodes", CONSENSUS_LIMITS.maximumOpcodes);
}
