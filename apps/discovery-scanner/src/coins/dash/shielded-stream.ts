import { ShieldedActivityLedger } from "@ckd/dash-network/activity.js";
import { scanEncryptedPage } from "@ckd/dash-network/orchard-scanner.js";
import {
  assertShieldedStreamRequest,
  checkPageKeyByKey,
  nextShieldedKeyTurn,
  streamShieldedPages,
  SHIELDED_EMPTY_CONFIRMATIONS,
  SHIELDED_PAGE_SIZE,
  type ShieldedKeyTurns,
  type ShieldedStreamOutcome,
} from "@ckd/dash-network/shielded-stream-policy.js";
import { readShieldedPageWire } from "@ckd/dash-network/shielded-page-wire.js";
import type { ShieldedPage } from "@ckd/dash-network/types.js";
import type { NormalizedViewingKey } from "@ckd/dash-network/viewing-key.js";
import { validateShieldedPagePayload } from "@ckd/network-boundary/request-validation.js";
import { BrowserTurn } from "@ckd/ui/browser-turn.js";
import { RecoveryNetworkGateway } from "../../network-gateway.js";
import type { RecoveryNetwork, RecoveryProgress } from "../../types.js";

export interface ShieldedParticipant {
  inputId: string;
  viewingKey: NormalizedViewingKey;
  ledger: ShieldedActivityLedger;
}

/**
 * The run's turns between two pages or two keys' work: the shared browser turn, which a background
 * tab does not throttle as it throttles a timer (R68 Scanner/Viewer M-1), and the run's Cancel.
 */
function runTurns(signal: AbortSignal): ShieldedKeyTurns {
  return {
    yieldTurn: () => BrowserTurn.yield(),
    isCancelled: () => signal.aborted,
  };
}

/**
 * One turn between two phrases' key derivations, after which a cancelled run stops (R66 M-1);
 * the turn is the stream policy's, which the Viewer's batch takes too (R67 M-1).
 */
export const nextKeyTurn = (signal: AbortSignal): Promise<void> =>
  nextShieldedKeyTurn(runTurns(signal));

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
  // phrases share, one such refusal stopped every phrase's Orchard check (R66 L-1). The vault
  // also refuses any count but the page size and any position the stream never reaches, so that
  // the request stays the stream's own whatever changes around it (R67 L-1).
  validateShieldedPagePayload(payload);
  assertShieldedStreamRequest(position, payload.count);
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
  const turns = runTurns(signal);
  return streamShieldedPages({
    fetchPage: (position) => fetchShieldedPage(network, gateway, position, signal),
    onPage: async (page, visit) => {
      const noteCount = page.notes.length;
      if (noteCount > 0) {
        // One key's trial decryption of the page per turn (R66 M-1).
        await checkPageKeyByKey(participants, turns, (participant) => {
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
        });
      } else {
        for (const participant of participants) {
          // An empty page has nothing to decrypt, but its proof height and protocol are the ones
          // that show the pool complete, so every ledger takes it too (AUD-042-FUN013).
          participant.ledger.applyPage(visit.position, page, []);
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
    ...turns,
  });
}
