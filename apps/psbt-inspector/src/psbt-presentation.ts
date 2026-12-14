import { BIP32_HARDENED_OFFSET } from "@ckd/core/bip32-limits.js";
import { bytesToHex, sha256 } from "@ckd/core/crypto.js";
import { reverseHex, type PsbtPair } from "./psbt-binary.js";
import { isUnsupportedField, type PsbtMapScope } from "./psbt-field-registry.js";
import type { PsbtChain, PsbtNetwork } from "./psbt-types.js";
import { InspectorNetworkProfile, type EncodedAddress } from "./network-profile.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import type { InspectorCoin } from "./inspector-coin.js";
import { defined } from "@ckd/core/defined.js";

export function pairName(scope: PsbtMapScope, type: bigint, chain: PsbtChain = "bitcoin"): string {
  const names: Record<string, Record<string, string>> = {
    global: {
      "0": "Unsigned transaction",
      "1": "Extended public key",
      "2": "Transaction version (v2)",
      "3": "Fallback locktime (v2)",
      "4": "Input count (v2)",
      "5": "Output count (v2)",
      "6": "Transaction modifiable flags (v2)",
      "251": "PSBT version",
      "252": "Proprietary",
    },
    input: {
      "0": "Non-witness UTXO",
      "1": "Witness UTXO",
      "2": "Partial signature",
      "3": "Sighash type",
      "4": "Redeem script",
      "5": "Witness script",
      "6": "BIP32 derivation",
      "7": "Final scriptSig",
      "8": "Final script witness",
      "9": "Proof-of-reserves commitment",
      "10": "RIPEMD160 preimage",
      "11": "SHA256 preimage",
      "12": "HASH160 preimage",
      "13": "HASH256 preimage",
      "14": "Previous txid (v2)",
      "15": "Output index (v2)",
      "16": "Sequence (v2)",
      "17": "Required time lock (v2)",
      "18": "Required height lock (v2)",
      "19": "Taproot key signature",
      "20": "Taproot script signature",
      "21": "Taproot leaf script",
      "22": "Taproot BIP32 derivation",
      "23": "Taproot internal key",
      "24": "Taproot Merkle root",
      "26": "MuSig2 participant public keys",
      "27": "MuSig2 public nonce",
      "28": "MuSig2 partial signature",
      "252": "Proprietary",
    },
    output: {
      "0": "Redeem script",
      "1": "Witness script",
      "2": "BIP32 derivation",
      "3": "Amount (v2)",
      "4": "Script (v2)",
      "5": "Taproot internal key",
      "6": "Taproot tree",
      "7": "Taproot BIP32 derivation",
      "8": "MuSig2 participant public keys",
      "252": "Proprietary",
    },
  };
  if (isUnsupportedField(chain, scope, type)) {
    const coin = InspectorNetworkChoice.coin(chain).name;
    return `Unknown / passthrough ${coin} field · type 0x${type.toString(16).padStart(2, "0")}`;
  }
  // Bitcoin Cash Node's PSBT_IN_UTXO holds one output under the type of Bitcoin's previous
  // transaction.
  if (scope === "input" && type === 0n && InspectorNetworkChoice.coin(chain).psbt.utxo === "output")
    return "UTXO (amount and script)";
  return names[scope]?.[type.toString()] ?? `Unknown type ${type}`;
}

export function pairSummary(
  scope: "global" | "input" | "output",
  pair: PsbtPair,
  chain: PsbtChain = "bitcoin",
): string | null {
  if (isUnsupportedField(chain, scope, pair.type)) return null;
  const classicDerivation =
    (scope === "global" && pair.type === 0x01n) ||
    (scope === "input" && pair.type === 0x06n) ||
    (scope === "output" && pair.type === 0x02n);
  if (classicDerivation) return derivationSummary(pair.value, 0);
  const taprootDerivation =
    (scope === "input" && pair.type === 0x16n) || (scope === "output" && pair.type === 0x07n);
  if (taprootDerivation && pair.value.length > 0) {
    const leafHashCount = defined(pair.value[0]);
    if (leafHashCount >= 0xfd)
      return "Taproot key origin uses an extended CompactSize leaf-hash count; inspect the raw value.";
    return derivationSummary(pair.value, 1 + leafHashCount * 32);
  }
  if (!InspectorNetworkChoice.coin(chain).psbt.musig) return null;
  if ((scope === "input" && pair.type === 0x1an) || (scope === "output" && pair.type === 0x08n)) {
    return `${pair.value.length / 33} compressed participant public key(s) for aggregate key ${bytesToHex(pair.keyData)}`;
  }
  if (scope === "input" && (pair.type === 0x1bn || pair.type === 0x1cn)) {
    return `${pair.keyData.length === 98 ? "Tapleaf-scoped" : "key-path"} MuSig2 ${pair.type === 0x1bn ? "public nonce" : "partial signature"} for participant ${bytesToHex(pair.keyData.slice(0, 33))}`;
  }
  return null;
}

function derivationSummary(value: Uint8Array, offset: number): string {
  const remaining = value.length - offset;
  if (remaining < 4 || remaining % 4 !== 0)
    return "Malformed BIP32 key origin; expected a 4-byte fingerprint followed by zero or more child indexes.";
  const fingerprint = bytesToHex(value.slice(offset, offset + 4));
  const path: string[] = [];
  for (let position = offset + 4; position < value.length; position += 4) {
    const child =
      ((value[position] ?? 0) |
        ((value[position + 1] ?? 0) << 8) |
        ((value[position + 2] ?? 0) << 16) |
        ((value[position + 3] ?? 0) << 24)) >>>
      0;
    const hardened = child >= BIP32_HARDENED_OFFSET;
    path.push(`${hardened ? child - BIP32_HARDENED_OFFSET : child}${hardened ? "'" : ""}`);
  }
  return `Master fingerprint ${fingerprint} · path m${path.length === 0 ? "" : `/${path.join("/")}`}`;
}

/** What an output script is, the address it pays to, and the token data before it on Bitcoin Cash. */
export interface ScriptDescription {
  readonly type: string;
  readonly address: string | null;
  /** The same output in another form the coin's wallets read, such as Bitcoin Cash's legacy one. */
  readonly otherForm: EncodedAddress["otherForm"];
  /** The CashTokens prefix of a Bitcoin Cash output, as one line; null without one. */
  readonly tokens: string | null;
}

const NO_ADDRESS = { address: null, otherForm: null } as const;

function lockingDescription(
  script: Uint8Array,
  coin: InspectorCoin,
  profile: InspectorNetworkProfile,
): Omit<ScriptDescription, "tokens"> {
  const hex = bytesToHex(script);
  if (/^76a914[0-9a-f]{40}88ac$/u.test(hex))
    return { type: "P2PKH", ...profile.p2pkhForms(script.slice(3, 23)) };
  if (/^a914[0-9a-f]{40}87$/u.test(hex))
    return { type: "P2SH", ...profile.p2shForms(script.slice(2, 22)) };
  const witness = coin.witness !== "none";
  if (witness && (/^0014[0-9a-f]{40}$/u.test(hex) || /^0020[0-9a-f]{64}$/u.test(hex)))
    return {
      type: script.length === 22 ? "P2WPKH" : "P2WSH",
      address: profile.witnessAddress(0, script.slice(2)),
      otherForm: null,
    };
  if (coin.witness === "taproot" && /^5120[0-9a-f]{64}$/u.test(hex))
    return { type: "P2TR", address: profile.witnessAddress(1, script.slice(2)), otherForm: null };
  const ownType = coin.ownOutputType?.(script) ?? null;
  if (ownType !== null) return { type: ownType, ...NO_ADDRESS };
  if (script[0] === 0x6a) return { type: "OP_RETURN", ...NO_ADDRESS };
  return { type: "Non-standard / unrecognized", ...NO_ADDRESS };
}

export function describeScript(
  script: Uint8Array,
  chain: PsbtChain,
  network: PsbtNetwork,
): ScriptDescription {
  const coin = InspectorNetworkChoice.coin(chain);
  const profile = new InspectorNetworkProfile(chain, network);
  const token = coin.tokenOutput?.(script) ?? null;
  return {
    ...lockingDescription(token?.lockingBytecode ?? script, coin, profile),
    tokens: token?.summary ?? null,
  };
}

export function transactionId(bytes: Uint8Array): string {
  return reverseHex(sha256(sha256(bytes)));
}
