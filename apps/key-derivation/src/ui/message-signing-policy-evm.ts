// What the page says once about every EIP-191 personal_sign signature, Ethereum's and that of every
// coin whose 0x rows sign as Ethereum does (Ethereum Classic, Avalanche's C-Chain, BNB Smart Chain,
// Polygon): shared by their policies and built only with one of them.
import type { MessageSigningFormat } from "../workers/protocol.js";
import { HEX_RSV_SIGNATURE, TableMessageSigningPolicy } from "./message-signing-policy.js";

/** The same signature proves the same 0x address on every EVM chain. */
export const EVM_SAME_SIGNATURE =
  "Ethereum, Ethereum Classic and every EVM network sign messages with these same bytes, and personal_sign carries no chain ID: EIP-155 covers transactions only. This signature is valid for this 0x address on all of them. Put the chain's name in the message if that matters.";

/** The page signs text, where MetaMask reads a 0x… message as bytes. */
export const UTF8_TEXT =
  "The message is signed as UTF-8 text, as eth-account and viem sign a string; MetaMask reads a message that starts with 0x as bytes instead.";

/**
 * The offer of a coin whose 0x rows sign as Ethereum does: EIP-191 personal_sign on the address of
 * its adapter `adapterId`, as the coin's `format`, named after `coin`.
 */
export function evmPersonalSignPolicy(
  adapterId: string,
  format: MessageSigningFormat,
  coin: string,
): TableMessageSigningPolicy {
  return new TableMessageSigningPolicy(
    Object.freeze({ [adapterId]: { fields: ["address"], formats: [format] } }),
    new Map([
      [
        format,
        {
          label: `${coin} personal_sign (EIP-191)`,
          output: HEX_RSV_SIGNATURE,
          notes: [EVM_SAME_SIGNATURE, UTF8_TEXT],
        },
      ],
    ]),
  );
}
