// The message signing of the coins that sign in EIP-191's envelope with a recoverable signature:
// Ethereum and every EVM network, the coins whose 0x rows sign as Ethereum does (Ethereum Classic,
// Avalanche's C-Chain, BNB Smart Chain, Polygon), and Tron (TIP-191, TronWeb's signMessageV2).
// A coin brings its envelope name, the field of its rows that holds the key, and the address of a
// recovered key as its rows show it; a signature proves the row's address when the key it
// recovers has that address.
import { secp256k1 } from "@ckd/core/crypto.js";
import { secp256k1HexKey, type DerivedKeySource } from "@ckd/core/derived-private-key.js";
import { envelope191Digest, type Envelope191Name } from "@ckd/core/message-signing-envelope-191.js";
import { recoverRecoverable, signRecoverable } from "@ckd/core/message-signing-recoverable.js";
import { SigningMessage } from "@ckd/core/signing-message.js";
import { evmAddressOfKey } from "./keccak-account.js";
import {
  formatsOnEveryRow,
  ownFormat,
  type CoinMessageSigning,
  type MessageSigningRequest,
} from "./message-signing.js";
import { hexAddressesEqual } from "./registry-base.js";

const REFUSALS = {
  INVALID_KEY: "Message signing requires a valid 32-byte private key.",
  SIGNING_FAILED: "The generated signature did not verify against the selected address.",
} as const;

/** The refusal of a key that cannot sign, or of a signature that does not prove its address. */
export class EnvelopeSigningError extends Error {
  readonly code: keyof typeof REFUSALS;

  constructor(code: keyof typeof REFUSALS) {
    super(REFUSALS[code]);
    this.name = "EnvelopeSigningError";
    this.code = code;
  }
}

/** A coin that signs messages in EIP-191's envelope. */
export interface EnvelopeCoinFacts {
  readonly envelope: Envelope191Name;
  /** Where the rows keep the key: a secp256k1 key in hex (CoinMessageSigning.key). */
  readonly key: DerivedKeySource;
  /** The coin's formats, by format id, with the name of the standard each signs. */
  readonly formats: Readonly<Record<string, { readonly name: string }>>;
  /** The adapter ids of the coin's rows, which each of its formats signs. */
  readonly adapters: readonly string[];
  /** Whether verification refuses a high S, as TronWeb's verifyMessageV2 (ethers v6) does. */
  readonly lowS?: boolean;
  /** The address of an uncompressed public key, as the coin's rows show it. */
  addressOf(publicKey: Uint8Array): string;
  /** Whether two address texts name the same account (EVM hex ignores case). */
  addressesEqual(derived: string, expected: string): boolean;
}

/** The envelope message signing of one coin, for its derivation worker. */
export function envelopeCoinSigning(facts: EnvelopeCoinFacts): CoinMessageSigning {
  const nameOf = (format: string): string => ownFormat(facts.formats, format).name;
  const digestOf = (message: string) =>
    envelope191Digest(facts.envelope, new TextEncoder().encode(message));
  const proves = (request: MessageSigningRequest, signature: string, digest: Uint8Array) =>
    facts.addressesEqual(
      facts.addressOf(recoverRecoverable(signature, digest, facts.lowS === true)),
      request.address.trim(),
    );
  return Object.freeze({
    formats: formatsOnEveryRow(facts.formats, facts.adapters),
    key: facts.key,
    sign: (privateKey: Uint8Array, request: MessageSigningRequest) => {
      const name = nameOf(request.format);
      if (!secp256k1.utils.isValidSecretKey(privateKey))
        throw new EnvelopeSigningError("INVALID_KEY");
      SigningMessage.require(request.message);
      const digest = digestOf(request.message);
      try {
        const signature = signRecoverable(privateKey, digest);
        if (!proves(request, signature, digest)) throw new EnvelopeSigningError("SIGNING_FAILED");
        return { signature, format: name, verified: true };
      } finally {
        digest.fill(0);
      }
    },
    verify: (request: MessageSigningRequest, signature: string) => {
      nameOf(request.format);
      const digest = digestOf(request.message);
      try {
        return proves(request, signature, digest);
      } finally {
        digest.fill(0);
      }
    },
  });
}

/**
 * EIP-191 personal_sign of a coin whose 0x rows sign byte for byte as Ethereum does (Ethereum,
 * Ethereum Classic, Avalanche's C-Chain, BNB Smart Chain, Polygon): the coin's one `format` on the
 * rows of `adapters`. The signed bytes carry no chain ID (EIP-155 covers transactions only), so a
 * signature is valid for the same 0x address on every EVM chain.
 */
export function evmPersonalSigning(
  adapters: readonly string[],
  format: string,
): CoinMessageSigning {
  return envelopeCoinSigning({
    envelope: "Ethereum",
    key: secp256k1HexKey("privateKey"),
    adapters,
    formats: { [format]: { name: "EIP-191 personal_sign" } },
    addressOf: evmAddressOfKey,
    addressesEqual: hexAddressesEqual,
  });
}
