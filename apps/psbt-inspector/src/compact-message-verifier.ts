// The compact message signatures of Bitcoin Core's signmessage and its descendants, for every coin
// whose facts carry a message format (inspector-coin.ts): Dash, Litecoin, Bitcoin Cash and
// Dogecoin. The key is recovered from the signature, and the signature is valid when one of that
// key's address forms that the coin's wallets sign for is the claimed address.
import { bytesToHex, hash160 } from "@ckd/core/crypto.js";
import type { CompactScriptType } from "@ckd/core/compact-message-headers.js";
import {
  compactMessageDigest,
  decodeCompactSignature,
  recoverCompactPublicKey,
} from "@ckd/core/compact-message-internal.js";
import type { CoinMessage, InspectorCoin, PsbtNetwork } from "./inspector-coin.js";
import { InspectorNetworkProfile } from "./network-profile.js";
import { defined } from "@ckd/core/defined.js";

export interface MessageVerification {
  readonly valid: boolean;
  readonly format: string;
  readonly recoveredAddress: string | null;
  readonly recoveredPublicKey: string | null;
  readonly messageMagic: string;
  readonly timeConstraints: string;
}

/** The signature header's range: 27 + recovery id … 34 (Bitcoin Core), or to 42 with BIP137. */
const FIRST_HEADER = 27;
const LAST_CORE_HEADER = 34;
const LAST_BIP137_HEADER = 42;
const SIGNATURE_BYTES = 65;

/** The name of a script type that a signature proves: P2PKH, or one of the coin's SegWit types. */
function typeName(message: CoinMessage, type: CompactScriptType): string {
  return type === "p2pkh" ? "P2PKH" : (message.segwitTypes?.[type] ?? type);
}

/**
 * The address forms of `publicKey` under `type` that a signature proves: the coin's own form, and
 * for P2PKH the legacy form of a Bitcoin Cash key. Litecoin's old 3… form of a nested address is
 * never one, as the Deriver's signer leaves it out.
 */
function provenForms(
  profile: InspectorNetworkProfile,
  publicKey: Uint8Array,
  type: CompactScriptType,
): readonly string[] {
  const hash = hash160(publicKey);
  if (type === "p2wpkh") return [profile.witnessAddress(0, hash)];
  if (type === "p2sh-p2wpkh") return [profile.p2shAddress(hash160(Uint8Array.of(0, 20, ...hash)))];
  const forms = profile.p2pkhForms(hash);
  return forms.otherForm === null ? [forms.address] : [forms.address, forms.otherForm.address];
}

function decodedSignature(text: string, coin: InspectorCoin, message: CoinMessage): Uint8Array {
  if (text.trim().length === 0) throw new Error("Enter a Base64 compact signature.");
  let signature: Uint8Array;
  try {
    signature = decodeCompactSignature(text);
  } catch {
    throw new Error("The signature is not valid Base64.");
  }
  if (signature.length !== SIGNATURE_BYTES)
    throw new Error("A compact message signature must decode to exactly 65 bytes.");
  const header = defined(signature[0]);
  const last = message.headers === "bip137" ? LAST_BIP137_HEADER : LAST_CORE_HEADER;
  if (header < FIRST_HEADER || header > last)
    throw new Error(
      `${coin.name} compact signature header must be from ${FIRST_HEADER} to ${last}.`,
    );
  return signature;
}

/** Verifies a compact signature of `message` for `address` under the coin's message format. */
export async function verifyCompactSignedMessage(
  address: string,
  message: string,
  signatureBase64: string,
  coin: InspectorCoin,
  network: PsbtNetwork,
): Promise<MessageVerification> {
  const format = coin.message;
  if (format === null) throw new Error("This build has no verifier for this coin's messages.");
  // A network the coin lacks is refused before the signature is read (AUD-037-API006).
  const profile = new InspectorNetworkProfile(coin.id, network);
  const signature = decodedSignature(signatureBase64, coin, format);
  const digest = compactMessageDigest(message, format.magic);
  try {
    let recovered: ReturnType<typeof recoverCompactPublicKey>;
    try {
      recovered = recoverCompactPublicKey(signature, digest, format.headers);
    } catch {
      throw new Error(
        "The compact signature contains invalid ECDSA values or a recovery identifier that cannot recover a key.",
      );
    }
    // A CashAddr may be written without its prefix or in upper case, a Bech32 address in upper
    // case; wallets read every such spelling.
    const claimed = profile.canonicalAddress(address.trim());
    const proven = recovered.types.map((type) => ({
      type,
      forms: provenForms(profile, recovered.publicKey, type),
    }));
    const match = proven.find(({ forms }) => forms.includes(claimed)) ?? defined(proven[0]);
    return {
      valid: match.forms.includes(claimed),
      format: `${format.signer} compact ${typeName(format, match.type)} · ${recovered.compressed ? "compressed" : "uncompressed"} key`,
      recoveredAddress: defined(match.forms[0]),
      recoveredPublicKey: bytesToHex(recovered.publicKey),
      messageMagic: format.domain,
      timeConstraints: "Not applicable",
    };
  } finally {
    signature.fill(0);
    digest.fill(0);
  }
}
