// What Cardano is to the Scanner, whichever scans a build includes: its name, unit and network, the
// person's own Demeter API key that its scan reads with, and the standard form's texts. The
// scan reads stake accounts, not addresses (seed.ts), so the form's address minimum does not apply.
import { CARDANO_FACTS, CARDANO_TEXTS } from "@ckd/public-data-providers/cardano/cardano-facts.js";
import { readProviderKey } from "@ckd/public-data-providers/cardano/provider-key-input.js";
import { ADDRESS_DISCOVERY_GAP } from "../../address-gap.js";
import type { RecoveryCoinAdapter } from "../../types.js";

/** The vault's field of the person's Demeter API key (tooling/cardano-provider.mjs). */
export const CARDANO_PROVIDER_KEY_FIELD = "cardano-provider-key";

/** What the key is called where a check refuses an export that holds it. */
export const CARDANO_KEY_LABEL = "Demeter API key";

/** The stake keys /2/1, /2/2, … looked up under a used account: up to this many unused in a row. */
export const CARDANO_STAKE_KEY_LOOKAHEAD = 5;

/** The wallet roots a phrase's scan reads: Icarus and Ledger, and Icarus-Trezor for 24 words. */
const ROOTS_TEXT = "Icarus and Ledger roots, and Icarus-Trezor for a 24-word phrase";

/** What a scan sends and to whom, said beside the key's field and in the scan's note. */
export const CARDANO_PRIVACY =
  "A scan sends the stake addresses of every checked account of this phrase and reads the addresses of the used ones, so Demeter can link them to each other and to your Demeter account.";

/** The facts and the key of Cardano's seed scan. */
export const CARDANO_COIN: Pick<
  RecoveryCoinAdapter,
  "id" | "label" | "networks" | "amountUnit" | "standardScan" | "providerKey"
> = Object.freeze({
  id: "cardano",
  label: CARDANO_FACTS.label,
  networks: ["mainnet"] as const,
  amountUnit: () => ({
    asset: CARDANO_FACTS.asset,
    atomicUnit: CARDANO_FACTS.atomicUnit,
    decimals: CARDANO_FACTS.decimals,
  }),
  providerKey: {
    fieldId: CARDANO_PROVIDER_KEY_FIELD,
    label: CARDANO_KEY_LABEL,
    notice: CARDANO_TEXTS.keyNotice,
    open: readProviderKey,
  },
  standardScan: {
    coverage: `Scan Cardano stake accounts under the ${ROOTS_TEXT}.`,
    note: `Cardano discovery reads, under the ${ROOTS_TEXT}, the stake address of each account m/1852'/1815'/i'/2/0 from the Account setting a on, through a ${ADDRESS_DISCOVERY_GAP}-account post-use gap, and under each used account the stake keys /2/1, /2/2, … until ${CARDANO_STAKE_KEY_LOOKAHEAD + 1} in a row are unused. For each stake key the chain has seen, it lists the addresses and unspent outputs under it: ADA at this phrase's payment keys (roles 0 and 1) and withdrawable rewards count in the total; ADA at script addresses and at other keys' addresses under the same stake key is shown apart. Enterprise addresses (addr1v…, no stake part), Byron addresses and transaction history are outside this scan. ${CARDANO_PRIVACY}`,
    startLabel: "Scan Cardano holdings",
    estimate: () =>
      `Cardano · ${ROOTS_TEXT} · accounts from a' with a ${ADDRESS_DISCOVERY_GAP}-account post-use gap · stake keys /2/1… under used accounts · each lookup is one Demeter request from your port's daily requests, one at a time`,
  },
});
