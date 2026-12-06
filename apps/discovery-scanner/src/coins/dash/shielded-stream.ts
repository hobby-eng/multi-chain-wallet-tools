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
import { RecoveryNetworkGateway } from "../../network-gateway.js";
import type { RecoveryNetwork, RecoveryProgress } from "../../types.js";

export interface ShieldedParticipant {
  inputId: string;
  viewingKey: NormalizedViewingKey;
  ledger: ShieldedActivityLedger;
}

async function fetchShieldedPage(
  network: RecoveryNetwork,
  gateway: RecoveryNetworkGateway,
  position: bigint,
  signal: AbortSignal,
): Promise<ShieldedPage> {
  return readShieldedPageWire(
    await gateway.runPublic(
      { network, startPosition: position.toString(), count: SHIELDED_PAGE_SIZE },
      "shielded.page",
      () =>
        gateway.networkApi.shieldedPage(network, position.toString(), SHIELDED_PAGE_SIZE, signal),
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
    onPage: (page, visit) => {
      const noteCount = page.notes.length;
      if (noteCount > 0) {
        for (const participant of participants) {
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
    yieldTurn: () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
  });
}
