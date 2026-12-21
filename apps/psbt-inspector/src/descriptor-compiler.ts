import { DESCRIPTOR_FRAGMENTS } from "./descriptor-fragments.js";
import { descriptorChecksum } from "@ckd/core/descriptor-checksum.js";
import { materializeDescriptorKey, validateDescriptorPublicKey } from "@ckd/core/descriptor-key.js";
import { bytesToHex, hash160, hexToBytes, sha256 } from "@ckd/core/crypto.js";
import { compilePolicyMiniscript, validatePolicyMiniscript } from "./miniscript-engine.js";
import { CONSENSUS_LIMITS, redeemScriptLimit } from "./consensus-limits.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import { compileTaprootDescriptor } from "./musig-descriptor.js";
import { describeScript } from "./psbt-presentation.js";
import { decodeScript } from "./script.js";
import {
  expression,
  matchingClose,
  splitTopLevel,
  treeLeaves,
  type ExpressionNode,
} from "./descriptor-policy.js";
import type { DescriptorCompiledOutput, DescriptorRow } from "./descriptor-types.js";
import type { PsbtChain, PsbtNetwork } from "./psbt-types.js";
import { InspectorNetworkProfile } from "./network-profile.js";
import { defined } from "@ckd/core/defined.js";

export function validateNodeKeys(
  node: ExpressionNode,
  network: PsbtNetwork,
  tapscript = false,
  wildcardIndex = 0,
): void {
  const validate = (value: ExpressionNode | string | undefined, allowXOnly = tapscript): void => {
    if (typeof value !== "string")
      throw new Error(
        "Invalid public key: the descriptor key argument is missing or is not a key expression.",
      );
    validateDescriptorPublicKey(value, network, { allowXOnly, wildcardIndex });
  };
  if (DESCRIPTOR_FRAGMENTS.has("regularKeys", node.name) && typeof node.args[0] === "string")
    validate(node.args[0]);
  if (
    node.name === "rawtr" &&
    typeof node.args[0] === "string" &&
    !node.args[0].startsWith("musig(")
  )
    validate(node.args[0], true);
  if (node.name === "tr" && typeof node.args[0] === "string" && !node.args[0].startsWith("musig("))
    validate(node.args[0], true);
  if (DESCRIPTOR_FRAGMENTS.has("multisig", node.name)) {
    node.args.slice(1).forEach((key) => {
      if (typeof key === "string") validate(key, tapscript || node.name.endsWith("_a"));
    });
  }
  node.args.forEach((argument, index) => {
    if (typeof argument === "string") return;
    validateNodeKeys(
      argument,
      network,
      tapscript || (node.name === "tr" && index > 0),
      wildcardIndex,
    );
  });
}

function materializedExpression(
  node: ExpressionNode,
  network: PsbtNetwork,
  multipathChoice: 0 | 1,
  wildcardIndex: number,
): string {
  const keyIndexes = DESCRIPTOR_FRAGMENTS.has("multisig", node.name)
    ? new Set(node.args.slice(1).map((_, index) => index + 1))
    : new Set(DESCRIPTOR_FRAGMENTS.has("descriptorKeys", node.name) ? [0] : []);
  let args = node.args.map((argument, index) => {
    if (typeof argument !== "string")
      return materializedExpression(argument, network, multipathChoice, wildcardIndex);
    return keyIndexes.has(index)
      ? materializeDescriptorKey(argument, network, multipathChoice, wildcardIndex)
      : argument;
  });
  const concreteName =
    node.name === "sortedmulti" ? "multi" : node.name === "sortedmulti_a" ? "multi_a" : node.name;
  if (node.name === "sortedmulti" || node.name === "sortedmulti_a")
    args = [defined(args[0]), ...args.slice(1).sort()];
  return `${node.wrappers.length > 0 ? `${node.wrappers}:` : ""}${concreteName}${concreteName === "0" || concreteName === "1" ? "" : `(${args.join(",")})`}`;
}

interface CompiledScripts {
  readonly spendingScript: Uint8Array;
  readonly scriptPubKey: Uint8Array;
  readonly asm: string;
  readonly outputType: string;
  /**
   * The Miniscript analysis of the compiled script, read from the keys this output derives: two
   * expressions written apart can give one key on the branch shown (AUD-041-FUN001).
   */
  readonly analyses: readonly DescriptorRow[];
}

/** The analysis row of a compiled wsh(), sh() or bare multisig script. */
function miniscriptAnalysisRow(analysis: string): DescriptorRow {
  return { label: "Miniscript analysis", value: analysis };
}

/** The analysis rows of the compiled Tapscript leaves, in the order the script tree lists them. */
function tapscriptAnalysisRows(analyses: readonly string[]): DescriptorRow[] {
  return analyses.map((value, index) => ({ label: `Tapscript analysis ${index + 1}`, value }));
}

/** The scripts of a single-key output (pk, pkh, wpkh, or a Taproot key path) of `concreteKey`. */
function singleKeyScripts(type: string, concreteKey: string): Omit<CompiledScripts, "analyses"> {
  if (type === "pk") {
    const script = Uint8Array.of(concreteKey.length / 2, ...hexToBytes(concreteKey), 0xac);
    const asm = `<${concreteKey}> OP_CHECKSIG`;
    return { spendingScript: script, scriptPubKey: script, asm, outputType: "P2PK" };
  }
  if (type === "pkh") {
    const digest = hash160(hexToBytes(concreteKey));
    const script = Uint8Array.of(0x76, 0xa9, 0x14, ...digest, 0x88, 0xac);
    const asm = `OP_DUP OP_HASH160 <${bytesToHex(digest)}> OP_EQUALVERIFY OP_CHECKSIG`;
    return { spendingScript: script, scriptPubKey: script, asm, outputType: "P2PKH" };
  }
  if (type === "wpkh") {
    if (concreteKey.length !== 66) throw new Error("wpkh requires a compressed public key.");
    const digest = hash160(hexToBytes(concreteKey));
    const script = Uint8Array.of(0x00, 0x14, ...digest);
    const asm = `OP_0 <${bytesToHex(digest)}>`;
    return { spendingScript: script, scriptPubKey: script, asm, outputType: "P2WPKH" };
  }
  const xOnly = concreteKey.length === 66 ? concreteKey.slice(2) : concreteKey;
  const script = Uint8Array.of(0x51, 0x20, ...hexToBytes(xOnly));
  return {
    spendingScript: script,
    scriptPubKey: script,
    asm: `OP_1 <${xOnly}>`,
    outputType: "P2TR",
  };
}

/**
 * The label of the concrete descriptor of the one output shown: its keys derived at the selected
 * branch and index and a sortedmulti() written as multi() in sorted order, so that it differs from
 * a ranged descriptor and stands for this output only.
 */
const OUTPUT_DESCRIPTOR_LABEL = "Descriptor of this output";

function checksummed(payload: string): string {
  return `${payload}#${descriptorChecksum(payload)}`;
}

/** The rows a compiled descriptor of `type` shows, its concrete form `concretePayload` first. */
function compiledOutput(
  type: string,
  chain: PsbtChain,
  network: PsbtNetwork,
  { spendingScript, scriptPubKey, asm, outputType, analyses }: CompiledScripts,
  concretePayload: string,
): DescriptorCompiledOutput {
  // The output classifier reads a whole witness program, so OP_1 alone (raw(51)) is none and a
  // later version shows its own number (AUD-039-FUN005).
  const description = describeScript(scriptPubKey, chain, network);
  const { witness } = description;
  return {
    asm,
    rows: [
      { label: OUTPUT_DESCRIPTOR_LABEL, value: checksummed(concretePayload) },
      {
        label:
          type === "wsh" ? "Witness script" : type === "sh" ? "Redeem script" : "Compiled script",
        value: bytesToHex(spendingScript),
      },
      { label: type === "wsh" ? "Witness script ASM" : "Script ASM", value: asm },
      { label: "scriptPubKey", value: bytesToHex(scriptPubKey) },
      { label: "Output type", value: outputType },
      { label: "Address", value: description.address ?? "No standard address encoding" },
      {
        label: "Witness version",
        value: witness === null ? "Not applicable" : String(witness.version),
      },
      {
        label: "Witness program",
        value: witness === null ? "Not applicable" : bytesToHex(witness.program),
      },
      { label: "Script size", value: `${spendingScript.length} bytes` },
      ...analyses,
    ],
  };
}

/**
 * The scripts, address and descriptors of the output `payload` describes at the selected branch and
 * index; null for a descriptor family that is not compiled. The first row is the descriptor as
 * written with its checksum, as Bitcoin Core's getdescriptorinfo gives it for public keys.
 */
export function compiledDescriptorOutput(
  payload: string,
  type: string,
  chain: PsbtChain,
  network: PsbtNetwork,
  multipathChoice: 0 | 1,
  wildcardIndex: number,
): DescriptorCompiledOutput | null {
  const output = concreteOutput(payload, type, chain, network, multipathChoice, wildcardIndex);
  return output === null
    ? null
    : {
        asm: output.asm,
        rows: [{ label: "Checksummed descriptor", value: checksummed(payload) }, ...output.rows],
      };
}

function concreteOutput(
  payload: string,
  type: string,
  chain: PsbtChain,
  network: PsbtNetwork,
  multipathChoice: 0 | 1,
  wildcardIndex: number,
): DescriptorCompiledOutput | null {
  const open = payload.indexOf("(");
  const close = matchingClose(payload, open);
  const argument = payload.slice(open + 1, close);
  let spendingScript: Uint8Array;
  let scriptPubKey: Uint8Array;
  let asm: string;
  let concretePayload: string;
  let outputType: string;
  let analyses: readonly DescriptorRow[] = [];

  if (type === "tr" || type === "rawtr") {
    const payment = compileTaprootDescriptor(payload, network, wildcardIndex, multipathChoice);
    return {
      asm: decodeScript(bytesToHex(payment.script), chain, network, "script-pubkey").asm,
      rows: [
        { label: "scriptPubKey", value: bytesToHex(payment.script) },
        { label: "Address", value: payment.address },
        { label: "Output type", value: "P2TR" },
        { label: "Witness version", value: "1" },
        ...tapscriptAnalysisRows(payment.leafAnalyses),
      ],
    };
  } else if (type === "multi" || type === "sortedmulti") {
    const parsed = expression(payload);
    if (parsed === null) return null;
    const concreteMiniscript = materializedExpression(
      parsed,
      network,
      multipathChoice,
      wildcardIndex,
    );
    const compiled = compilePolicyMiniscript(concreteMiniscript, {
      allowUncompressed: true,
      context: "bare",
    });
    spendingScript = compiled.script;
    scriptPubKey = spendingScript;
    asm = compiled.asm;
    concretePayload = concreteMiniscript;
    outputType = "Bare multisig";
    analyses = [miniscriptAnalysisRow(compiled.analysis)];
  } else if (type === "wsh" || type === "sh") {
    const parsed = expression(argument);
    if (parsed === null) return null;
    if (type === "sh" && (parsed.name === "wsh" || parsed.name === "wpkh")) {
      const inner = concreteOutput(
        argument,
        parsed.name,
        chain,
        network,
        multipathChoice,
        wildcardIndex,
      );
      const redeem = inner?.rows.find((row) => row.label === "scriptPubKey")?.value;
      const innerDescriptor = inner?.rows.find((row) => row.label === OUTPUT_DESCRIPTOR_LABEL);
      if (redeem === undefined || innerDescriptor === undefined) return null;
      const script = Uint8Array.of(0xa9, 0x14, ...hash160(hexToBytes(redeem)), 0x87);
      // The nested output is the P2SH one: its descriptor keeps the sh() around the inner form.
      const [innerPayload] = innerDescriptor.value.split("#");
      return {
        asm: defined(inner).asm,
        rows: [
          { label: OUTPUT_DESCRIPTOR_LABEL, value: checksummed(`sh(${defined(innerPayload)})`) },
          ...defined(inner).rows.filter(
            (row) =>
              !["scriptPubKey", "Address", "Output type", OUTPUT_DESCRIPTOR_LABEL].includes(
                row.label,
              ),
          ),
          { label: "Redeem script", value: redeem },
          { label: "scriptPubKey", value: bytesToHex(script) },
          { label: "Address", value: defined(describeScript(script, chain, network).address) },
          { label: "Output type", value: "P2SH" },
        ],
      };
    }
    if (DESCRIPTOR_FRAGMENTS.has("outputWrappers", parsed.name))
      throw new Error("Invalid nested output wrapper.");
    const concreteMiniscript = materializedExpression(
      parsed,
      network,
      multipathChoice,
      wildcardIndex,
    );
    const compiled = compilePolicyMiniscript(concreteMiniscript, {
      allowUncompressed: type === "sh",
      context: type === "sh" ? "p2sh" : "p2wsh",
    });
    spendingScript = compiled.script;
    asm = compiled.asm;
    analyses = [miniscriptAnalysisRow(compiled.analysis)];
    if (
      spendingScript.length >
      (type === "sh"
        ? redeemScriptLimit(InspectorNetworkChoice.coin(chain))
        : CONSENSUS_LIMITS.maximumScriptBytes)
    )
      throw new Error("Spending script exceeds the selected wrapper limit.");
    if (type === "wsh") {
      const witnessProgram = sha256(spendingScript);
      scriptPubKey = Uint8Array.of(0x00, 0x20, ...witnessProgram);
      outputType = "P2WSH";
    } else {
      scriptPubKey = Uint8Array.of(0xa9, 0x14, ...hash160(spendingScript), 0x87);
      outputType = "P2SH";
    }
    concretePayload = `${type}(${concreteMiniscript})`;
  } else if (DESCRIPTOR_FRAGMENTS.has("directOutputs", type)) {
    const concreteKey =
      type === "rawtr" && /^[0-9a-fA-F]{64}$/u.test(argument)
        ? argument.toLowerCase()
        : materializeDescriptorKey(argument, network, multipathChoice, wildcardIndex);
    ({ spendingScript, scriptPubKey, asm, outputType } = singleKeyScripts(type, concreteKey));
    concretePayload = `${type}(${concreteKey})`;
  } else if (type === "addr") {
    scriptPubKey = new InspectorNetworkProfile(chain, network).addressScript(argument);
    spendingScript = scriptPubKey;
    asm = decodeScript(bytesToHex(scriptPubKey), chain, network, "script-pubkey").asm;
    concretePayload = `addr(${argument})`;
    outputType = describeScript(scriptPubKey, chain, network).type;
  } else if (type === "raw" && /^(?:[0-9a-fA-F]{2})+$/u.test(argument)) {
    scriptPubKey = hexToBytes(argument);
    const decoded = decodeScript(argument, chain, network, "script-pubkey");
    spendingScript = scriptPubKey;
    asm = decoded.asm;
    concretePayload = `raw(${argument.toLowerCase()})`;
    outputType = decoded.classification;
  } else {
    return null;
  }

  return compiledOutput(
    type,
    chain,
    network,
    { spendingScript, scriptPubKey, asm, outputType, analyses },
    concretePayload,
  );
}

export function validateDescriptorMiniscript(payload: string, type: string): void {
  const validateFragment = (fragment: string, tapscript: boolean): void => {
    const parsed = expression(fragment);
    if (parsed === null)
      throw new Error("Unsupported top-level Miniscript: the fragment is not recognized.");
    if (DESCRIPTOR_FRAGMENTS.has("multisig", parsed.name)) {
      const thresholdText = parsed.args[0];
      const threshold = typeof thresholdText === "string" ? Number(thresholdText) : Number.NaN;
      if (
        typeof thresholdText !== "string" ||
        !/^[1-9][0-9]*$/u.test(thresholdText) ||
        !Number.isSafeInteger(threshold) ||
        threshold >= parsed.args.length
      )
        throw new Error("Invalid multisig threshold.");
      if (parsed.name === "sortedmulti" || parsed.name === "sortedmulti_a") return;
    }
    if (DESCRIPTOR_FRAGMENTS.has("outputWrappers", parsed.name)) {
      throw new Error(
        `Invalid wrapper combination: ${parsed.name}() is an output descriptor, not a Miniscript fragment in this position.`,
      );
    }
    validatePolicyMiniscript(fragment, { tapscript });
  };
  if (type === "wsh" || type === "sh") {
    const open = payload.indexOf("(");
    const fragment = payload.slice(open + 1, matchingClose(payload, open));
    const parsed = expression(fragment);
    if (type === "sh" && parsed !== null && (parsed.name === "wpkh" || parsed.name === "wsh"))
      return;
    validateFragment(fragment, false);
  }
  if (type === "tr") {
    // Concrete Tapscript validation and compilation are performed together.
    const open = payload.indexOf("(");
    const args = splitTopLevel(payload.slice(open + 1, matchingClose(payload, open)));
    if (args[1] !== undefined) treeLeaves(args[1]);
  }
  if (type === "multi" || type === "sortedmulti") validateFragment(payload, false);
}
