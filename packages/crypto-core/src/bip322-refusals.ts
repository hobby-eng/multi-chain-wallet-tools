/**
 * The texts of the BIP-322 verifier's refusals, by code: the verifier raises them, and a page
 * that shows a refusal raised in a worker reads its text here, without loading the verifier.
 */
export const BIP322_REFUSALS = {
  VERIFICATION_UNAVAILABLE: "The BIP-322 verification operation failed.",
  UNREADABLE_SIGNATURE: "The signature is not a BIP-322 signature.",
  SIMPLE_FOR_ADDRESS:
    "A BIP-322 simple signature proves only native SegWit addresses; this address needs a full one.",
  INCONCLUSIVE:
    "BIP-322 cannot decide this proof: it uses a mechanism reserved for future upgrades. This says nothing about whether the address signed the message.",
} as const;

/** The code of a BIP-322 verification refusal. */
export type Bip322RefusalCode = keyof typeof BIP322_REFUSALS;
