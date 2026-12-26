import { hexToBytes } from "@ckd/core/crypto.js";
import { hasDerSignatureForm } from "./psbt-validation.js";
import { decodeScript } from "./script.js";
import { scriptSigSighashLabel } from "./signing-commitments.js";
import type { PsbtChain, PsbtNetwork } from "./psbt.js";
import { defined } from "@ckd/core/defined.js";

interface PreviousScriptSigDetails {
  readonly signature: string | null;
  readonly signatureHash: string | null;
  readonly publicKey: string | null;
  readonly asm: string;
  readonly pushes: readonly string[];
  readonly raw: string;
}

/** `fee` for each of `bytes`, rounded half up to hundredths in integers, which lose no digit. */
export function feeRateText(fee: bigint, bytes: number): string {
  const size = BigInt(bytes);
  const hundredths = (fee * 200n + size) / (size * 2n);
  return `${hundredths / 100n}.${(hundredths % 100n).toString().padStart(2, "0")}`;
}

interface OpReturnDetails {
  readonly payloadHex: string;
  readonly payloadSize: number;
  readonly pushCount: number;
}

export function describePreviousScriptSig(
  scriptSig: string,
  chain: PsbtChain,
  network: PsbtNetwork,
): PreviousScriptSigDetails {
  if (scriptSig.length === 0)
    return {
      signature: null,
      signatureHash: null,
      publicKey: null,
      asm: "Empty",
      pushes: [],
      raw: "",
    };
  let decoded;
  try {
    decoded = decodeScript(scriptSig, chain, network, "spending");
  } catch (error) {
    return {
      signature: null,
      signatureHash: null,
      publicKey: null,
      pushes: [],
      raw: scriptSig,
      asm: `Unable to decode scriptSig: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  const pushes = decoded.operations.flatMap(({ data }) => (data === null ? [] : [data]));
  const signature = decoded.operations.length === 2 ? (decoded.operations[0]?.data ?? null) : null;
  const publicKey =
    decoded.operations.length === 2 &&
    /^(?:02|03)[0-9a-f]{64}$|^04[0-9a-f]{128}$/u.test(decoded.operations[1]?.data ?? "")
      ? defined(decoded.operations[1]).data
      : null;
  const standardP2pkh =
    signature !== null && publicKey !== null && hasDerSignatureForm(hexToBytes(signature));
  const sighashByte = standardP2pkh ? Number.parseInt(signature.slice(-2), 16) : null;
  return {
    signature: standardP2pkh ? signature : null,
    signatureHash: sighashByte === null ? null : scriptSigSighashLabel(chain, sighashByte),
    publicKey: standardP2pkh ? publicKey : null,
    asm: decoded.asm,
    pushes,
    raw: scriptSig,
  };
}

export function describeOpReturn(
  script: Uint8Array,
  chain: PsbtChain,
  network: PsbtNetwork,
): OpReturnDetails | null {
  let decoded;
  try {
    decoded = decodeScript(
      Array.from(script, (value) => value.toString(16).padStart(2, "0")).join(""),
      chain,
      network,
      "script-pubkey",
    );
  } catch {
    return null;
  }
  if (decoded.operations[0]?.opcode !== 0x6a) return null;
  // OP_0 pushes an empty vector, as a push of no bytes does; no other opcode is payload.
  const payloads = decoded.operations
    .slice(1)
    .flatMap(({ opcode, data }) => (opcode === 0 ? [""] : data === null ? [] : [data]));
  if (payloads.length !== decoded.operations.length - 1) return null;
  return {
    payloadHex: payloads.join(""),
    payloadSize: payloads.reduce((total, payload) => total + payload.length / 2, 0),
    pushCount: payloads.length,
  };
}
