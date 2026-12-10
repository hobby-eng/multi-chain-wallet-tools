// The person's own provider keys of a scan's coins (Cardano's Blockfrost project ID), read once at
// the start from the texts of their fields; the scan alone holds them, and nothing stores them.
import type { RevealedOnRequest } from "@ckd/network-boundary/protocol.js";
import type { RecoveryCoinAdapter } from "./types.js";
import type { RecoveryInputSnapshot } from "./view.js";

/**
 * The keys of the coins of `adapters` that read with one, by coin id, each read from its field's
 * text in `snapshot`; a coin whose key is missing or malformed refuses the start, with a message
 * that does not repeat the text.
 */
export function openProviderKeys(
  snapshot: Pick<RecoveryInputSnapshot, "providerKeyTexts">,
  adapters: readonly Pick<RecoveryCoinAdapter, "id" | "providerKey">[],
): Map<string, RevealedOnRequest> {
  const keys = new Map<string, RevealedOnRequest>();
  for (const { id, providerKey } of adapters)
    if (providerKey !== undefined)
      keys.set(id, providerKey.open(snapshot.providerKeyTexts?.[id] ?? ""));
  return keys;
}
