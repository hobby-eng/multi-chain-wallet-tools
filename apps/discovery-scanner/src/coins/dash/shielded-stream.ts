import { ShieldedActivityLedger } from "@ckd/dash-network/activity.js";
import { scanEncryptedPage } from "@ckd/dash-network/orchard-scanner.js";
import {
  streamShieldedPages,
  SHIELDED_EMPTY_CONFIRMATIONS,
  SHIELDED_PAGE_SIZE,
  type ShieldedStreamOutcome,
} from "@ckd/dash-network/shielded-stream-policy.js";
import { readShieldedPageWire } from "@ckd/dash-network/shielded-page-wire.js";
import type { ShieldedPage } from "@ckd/dash-network/types.js";
import type { NormalizedViewingKey } from "@ckd/dash-network/viewing-key.js";
import { validateShieldedPagePayload } from "@ckd/network-boundary/request-validation.js";
import { RecoveryNetworkGateway } from "../../network-gateway.js";
import type { RecoveryNetwork, RecoveryProgress } from "../../types.js";

export interface ShieldedParticipant {
  inputId: string;
  viewingKey: NormalizedViewingKey;
  ledger: ShieldedActivityLedger;
}

const yieldTurn = (): Promise<void> => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Yields one turn of the event loop, then stops if the run was cancelled: between two keys'
 * derivations or trial decryptions, so that Cancel and the page's progress wait for one key's
 * work at most, not for every phrase of a shared pass (R66 M-1).
 */
export async function nextKeyTurn(signal: AbortSignal): Promise<void> {
  await yieldTurn();
  if (signal.aborted) throw new DOMException("Shielded pool scan cancelled.", "AbortError");
}

async function fetchShieldedPage(
  network: RecoveryNetwork,
  gateway: RecoveryNetworkGateway,
  position: bigint,
  signal: AbortSignal,
): Promise<ShieldedPage> {
  const payload = { network, startPosition: position.toString(), count: SHIELDED_PAGE_SIZE };
  // The request holds the run's network, the stream policy's cursor and the page size, and the
  // Network Worker's own payload check admits nothing else: the same request for every phrase,
  // with no phrase material in it. It is not given to the secret tripwire, which cannot tell a
  // short passphrase such as "0" or "2048" from the position it equals: in a pass that several
  // phrases share, one such refusal stopped every phrase's Orchard check (R66 L-1).
  validateShieldedPagePayload(payload);
  return readShieldedPageWire(
    await gateway.runPublic(
      undefined,
      "shielded.page",
      () =>
        gateway.networkApi.shieldedPage(
          payload.network,
          payload.startPosition,
          payload.count,
          signal,
        ),
      signal,
    ),
    SHIELDED_PAGE_SIZE,
  );
}

/** Streams each public page through every local viewing key and wipes it before advancing. */
export async function streamShieldedPool(
  participants: readonly ShieldedParticipant[],
  network: RecoveryNetwork,
  gateway: RecoveryNetworkGateway,
  signal: AbortSignal,
  onProgress: (progress: RecoveryProgress) => void,
): Promise<ShieldedStreamOutcome> {
  return streamShieldedPages({
    fetchPage: (position) => fetchShieldedPage(network, gateway, position, signal),
    onPage: async (page, visit) => {
      const noteCount = page.notes.length;
      if (noteCount > 0) {
        for (const [index, participant] of participants.entries()) {
          // One key's trial decryption of the page per turn; the page stays alive until the last.
          if (index > 0) await nextKeyTurn(signal);
          const matches = scanEncryptedPage(
            participant.viewingKey,
            visit.position,
            page.notes,
            network,
          );
          participant.ledger.applyPage(visit.position, page, matches);
          const checked = visit.position + BigInt(noteCount);
          onProgress({
            inputId: participant.inputId,
            section: "shielded",
            message: `Locally checked ${checked.toLocaleString()} proof-verified Orchard actions · page ${visit.pageNumber} will now be discarded`,
            completed: Number(
              checked > BigInt(Number.MAX_SAFE_INTEGER) ? BigInt(Number.MAX_SAFE_INTEGER) : checked,
            ),
            total: null,
          });
        }
      } else {
        for (const participant of participants) {
          onProgress({
            inputId: participant.inputId,
            section: "shielded",
            message: `Verified empty Orchard page ${visit.emptyConfirmation}/${SHIELDED_EMPTY_CONFIRMATIONS} at aligned position ${visit.position}`,
            completed: Number(
              visit.position > BigInt(Number.MAX_SAFE_INTEGER)
                ? BigInt(Number.MAX_SAFE_INTEGER)
                : visit.position,
            ),
            total: null,
          });
        }
      }
    },
    isCancelled: () => signal.aborted,
    yieldTurn,
  });
}
