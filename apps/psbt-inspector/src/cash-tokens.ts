// The CashTokens prefix of a Bitcoin Cash output (CHIP-2022-02-CashTokens, live since 2023-05-15;
// Bitcoin Cash Node v29.2.0 src/primitives/token.h): PREFIX_TOKEN 0xef, the 32-byte category, a
// bitfield of structure flags and capability, an optional NFT commitment and an optional fungible
// amount, then the output's own locking bytecode. Only the prefix is read here; the tokens' rules
// are the nodes' to enforce.
import { bytesToHex } from "@ckd/core/crypto.js";
import { Reader, reverseHex } from "./psbt-binary.js";
import type { TokenOutput } from "./inspector-coin.js";

const PREFIX_TOKEN = 0xef;
const CATEGORY_BYTES = 32;
const HAS_AMOUNT = 0x10;
const HAS_NFT = 0x20;
const HAS_COMMITMENT_LENGTH = 0x40;
const RESERVED = 0x80;
const CAPABILITY_MASK = 0x0f;
/** The capabilities of an NFT: none (immutable), mutable, minting. */
const CAPABILITIES = ["immutable", "mutable", "minting"] as const;
/**
 * The limit on an NFT commitment since upgrade 12 (May 2026; Bitcoin Cash Node v29.2.0
 * MAX_CONSENSUS_COMMITMENT_LENGTH_UPGRADE12), 40 bytes before it.
 */
const MAX_COMMITMENT_BYTES = 128;
/** A fungible amount is a positive signed 64-bit integer. */
const MAX_TOKEN_AMOUNT = 0x7fffffffffffffffn;

/** The token data of `reader`'s prefix, as one line; throws when the prefix is malformed. */
function tokenSummary(reader: Reader): string {
  const category = reverseHex(reader.read(CATEGORY_BYTES));
  const bitfield = reader.u8();
  const capability = bitfield & CAPABILITY_MASK;
  const hasNft = (bitfield & HAS_NFT) !== 0;
  const hasAmount = (bitfield & HAS_AMOUNT) !== 0;
  const hasCommitment = (bitfield & HAS_COMMITMENT_LENGTH) !== 0;
  if (
    (bitfield & RESERVED) !== 0 ||
    (!hasNft && !hasAmount) ||
    (!hasNft && (capability !== 0 || hasCommitment)) ||
    capability >= CAPABILITIES.length
  )
    throw new Error("Invalid CashTokens bitfield.");
  const parts = [`category ${category}`];
  if (hasNft) {
    let nft = `${CAPABILITIES[capability] ?? "immutable"} NFT`;
    if (hasCommitment) {
      const commitment = reader.varBytes("CashTokens commitment", MAX_COMMITMENT_BYTES);
      if (commitment.length === 0) throw new Error("Empty CashTokens commitment.");
      nft += ` with commitment ${bytesToHex(commitment)}`;
    }
    parts.push(nft);
  }
  if (hasAmount) {
    const amount = reader.compact();
    if (amount < 1n || amount > MAX_TOKEN_AMOUNT) throw new Error("Invalid CashTokens amount.");
    parts.push(`fungible amount ${amount}`);
  }
  return `CashTokens · ${parts.join(" · ")}`;
}

/**
 * The CashTokens data and locking bytecode of a Bitcoin Cash output script; null when the script
 * carries no token prefix. A malformed prefix is named, and its bytes stay the locking bytecode.
 */
export function readTokenOutput(script: Uint8Array): TokenOutput | null {
  if (script[0] !== PREFIX_TOKEN) return null;
  const reader = new Reader(script);
  reader.read(1);
  try {
    const summary = tokenSummary(reader);
    return { summary, lockingBytecode: reader.read(reader.remaining) };
  } catch {
    return {
      summary: "CashTokens prefix 0xef with malformed token data, which cannot be read",
      lockingBytecode: script,
      malformed: true,
    };
  }
}
