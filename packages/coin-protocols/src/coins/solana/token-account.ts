// The associated token account of a Solana owner and a mint (SPL Associated Token Account program,
// spl.solana.com/associated-token-account): the program-derived address of the seeds [owner, the
// SPL Token program, mint] under the Associated Token Account program, the first bump from 255
// down whose hash is not an Ed25519 point. A wallet receives an SPL token there, so the connected
// tools read a token balance from it without the indexed RPC methods a public endpoint refuses.
import { ed25519 } from "@noble/curves/ed25519.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { base58 } from "@scure/base";
import { solanaPublicKeyOf } from "./address.js";

/** The SPL Token program, which owns the token accounts of USDT's and USDC's mints. */
export const SPL_TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
/** The Associated Token Account program, under which the account's address is derived. */
const ASSOCIATED_TOKEN_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
/** The marker that closes the hashed seeds of every program-derived address. */
const PDA_MARKER = new TextEncoder().encode("ProgramDerivedAddress");
const HIGHEST_BUMP = 255;

/** Whether `bytes` decode as an Ed25519 point, as Solana's program-derived address check asks. */
function onCurve(bytes: Uint8Array): boolean {
  try {
    // zip215 decoding, as Solana's own check (curve25519-dalek's decompress) admits every point.
    ed25519.Point.fromBytes(bytes, true);
    return true;
  } catch {
    return false;
  }
}

/** The 32 bytes of a canonical base58 value of the program's own constants. */
function constantBytes(value: string): Uint8Array {
  return base58.decode(value);
}

/**
 * The associated token account of `owner` for `mint`, both base58 addresses; null when either is
 * not a Solana address.
 */
export function associatedTokenAccount(owner: string, mint: string): string | null {
  const ownerBytes = solanaPublicKeyOf(owner);
  const mintBytes = solanaPublicKeyOf(mint);
  if (ownerBytes === null || mintBytes === null) return null;
  const token = constantBytes(SPL_TOKEN_PROGRAM);
  const program = constantBytes(ASSOCIATED_TOKEN_PROGRAM);
  for (let bump = HIGHEST_BUMP; bump >= 0; bump -= 1) {
    const candidate = sha256(
      Uint8Array.from([...ownerBytes, ...token, ...mintBytes, bump, ...program, ...PDA_MARKER]),
    );
    if (!onCurve(candidate)) return base58.encode(candidate);
  }
  // Every bump hashing to a point has probability 2^-256; the program itself fails then too.
  return null;
}
