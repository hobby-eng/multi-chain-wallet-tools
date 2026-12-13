// TON's typed address form (api "toncenter"): a user-friendly address (UQ… or EQ…, either base64
// alphabet) or a raw one (0:…) of a mainnet basechain account, canonical as UQ… in the URL-safe
// alphabet.
import { tonAccountId, tonFriendlyAddress } from "@ckd/coins/ton/address.js";
import { bytesToHex } from "@ckd/core/crypto.js";
import type { AccountAddressForm } from "../account-form.js";

/** The canonical form of a mainnet basechain address: user-friendly, non-bounceable (UQ…). */
function canonicalTonAddress(value: string): string | null {
  const accountId = tonAccountId(value);
  return accountId === null ? null : tonFriendlyAddress(accountId);
}

/**
 * The hex account id of a TON address in any form, or null: how the jetton readers compare the
 * owners and masters that TON Center writes in either form.
 */
export function tonAccountHex(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = tonAccountId(value);
  return id === null ? null : bytesToHex(id);
}

/** TON's address form. */
export const TONCENTER_FORM: AccountAddressForm = {
  addressForm: "UQ…, EQ… or 0:…",
  // Trust Wallet's first v4R2 address of the public phrase (m/44'/607'/0') in its raw form, its
  // canonical non-bounceable form, and that form with its last character changed.
  addressVectors: {
    name: "TON address forms and checksum",
    typed: "0:335996ba9cce6625ebfdd7019ced50927c1a08b1846a289a55efc37c01d77df9",
    canonical: "UQAzWZa6nM5mJev91wGc7VCSfBoIsYRqKJpV78N8Add9-RKY",
    refused: "UQAzWZa6nM5mJev91wGc7VCSfBoIsYRqKJpV78N8Add9-RKZ",
  },
  // A user-friendly address (UQ… or EQ…, either base64 alphabet) or a raw one (0:…) of a mainnet
  // basechain account names the account; its canonical form is UQ… in the URL-safe alphabet.
  canonical: (value) => (canonicalTonAddress(value) === value ? value : null),
  account: canonicalTonAddress,
};
