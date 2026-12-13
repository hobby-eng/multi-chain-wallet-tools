// The associated token account of a Solana owner and a mint (SPL Associated Token Account program,
// spl.solana.com/associated-token-account): the program-derived address of the seeds [owner, the
// mint's token program, mint] under the Associated Token Account program, the first bump from 255
// down whose hash is not an Ed25519 point. The token program is the program that owns the mint,
// the classic SPL Token program or Token-2022, and the token table names it for each Solana row
// (stablecoins.json): an account derived with the other program is not the mint's. A wallet
// receives an SPL token there, so the connected tools read a token balance from it without the
// indexed RPC methods a public endpoint refuses.
import { ed25519 } from "@noble/curves/ed25519.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { base58 } from "@scure/base";
import { solanaPublicKeyOf } from "./address.js";

/** The classic SPL Token program, which owns USDT's and USDC's mints and their token accounts. */
export const SPL_TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
/** The Token-2022 program (Token Extensions), the other program an SPL mint can belong to. */
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
/** The token programs whose mints have associated token accounts. */
const TOKEN_PROGRAMS: ReadonlySet<string> = new Set([SPL_TOKEN_PROGRAM, TOKEN_2022_PROGRAM]);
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
 * The associated token account of `owner` for `mint`, both base58 addresses, under the mint's
 * `tokenProgram` (the classic SPL Token program when left out); null when the owner or the mint is
 * not a Solana address, or the program is neither token program.
 */
export function associatedTokenAccount(
  owner: string,
  mint: string,
  tokenProgram: string = SPL_TOKEN_PROGRAM,
): string | null {
  const ownerBytes = solanaPublicKeyOf(owner);
  const mintBytes = solanaPublicKeyOf(mint);
  if (ownerBytes === null || mintBytes === null || !TOKEN_PROGRAMS.has(tokenProgram)) return null;
  const token = constantBytes(tokenProgram);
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
