// Cardano's lookup check, from a module that makes no request: the Cardano activity adapter takes it
// from here, and a build with Dash and Cardano composes the same check into the Orchard boundary
// (tooling/activity-viewer-composition.mjs), which runs it on every typed value before the page may
// see it. It reads the address with the derivation's own address reader (CORE-10), so the Viewer
// keeps no second Cardano address parser.
import { readCardanoMainnetAddress } from "@ckd/coins/cardano/address.js";
import type { PublicDataNetwork } from "@ckd/public-data-providers/types.js";
import type { LookupForm } from "./lookup-input.js";

/** The prefixes of Cardano's test networks' addresses and stake addresses. */
const TESTNET_PREFIX = /^(?:addr|stake)_test1/u;
/** Byron's base58 addresses: Icarus-style (Ae2…) and Daedalus-style (DdzFF…). */
const BYRON_PREFIX = /^(?:Ae2|DdzFF)/u;
/** A CIP-5 public key text (acct_xvk1…, addr_vk1…, stake_xvk1…), which names no address. */
const PUBLIC_KEY_PREFIX = /^(?:[a-z]+_)+x?vk1/u;
const WHAT_TO_ENTER = "Enter a Cardano mainnet address (addr1…) or stake address (stake1…).";

/**
 * `value` as the canonical lower-case text of a Cardano mainnet base or enterprise address or stake
 * address. Bech32 is written in one case, so an upper-case text is read in lower case; any other
 * text is refused with a message that does not repeat it.
 */
function normalizeCardanoLookup(value: string, network: PublicDataNetwork): string {
  if (network !== "mainnet") throw new Error("Cardano is read on mainnet only.");
  const text = value.trim();
  const canonical = text === text.toUpperCase() ? text.toLowerCase() : text;
  if (TESTNET_PREFIX.test(canonical))
    throw new Error(`Cardano mainnet only: testnet addresses are not read. ${WHAT_TO_ENTER}`);
  if (BYRON_PREFIX.test(text))
    throw new Error(`Byron addresses (Ae2…, DdzFF…) are not read. ${WHAT_TO_ENTER}`);
  if (PUBLIC_KEY_PREFIX.test(canonical))
    throw new Error(`A public key names no address: enter an address or its stake address.`);
  const reading = readCardanoMainnetAddress(canonical);
  if (reading === undefined)
    throw new Error(`That is no Cardano mainnet address. ${WHAT_TO_ENTER}`);
  if (reading.kind === "pointer")
    throw new Error(
      "Pointer addresses are not read: enter a base or enterprise address (addr1…) or a stake address (stake1…).",
    );
  return canonical;
}

/** Cardano's lookup check: a mainnet base or enterprise address, or a stake address. */
export const CARDANO_LOOKUP_FORM: LookupForm = Object.freeze({
  id: "cardano",
  normalize: normalizeCardanoLookup,
});
