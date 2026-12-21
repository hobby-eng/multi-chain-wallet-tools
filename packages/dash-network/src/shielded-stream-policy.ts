import type { ShieldedPage } from "./types.js";
/** Orchard actions in one DAPI page; every page request starts at a multiple of it. */
export const SHIELDED_PAGE_SIZE = 2048;
/**
 * Empty pages in a row at one position that end a scan as complete, so that one transient empty
 * answer cannot.
 */
export const SHIELDED_EMPTY_CONFIRMATIONS = 2;
/** The most pages, empty ones included, that one scan reads before it stops incomplete. */
export const SHIELDED_MAX_PAGES_PER_SCAN = 4096;
const SHIELDED_MAX_RECONCILIATIONS = 16;

interface ShieldedStreamCursor {
  /** Chunk-aligned DAPI start index for the next request. */
  position: bigint;
  /** Includes non-empty and empty proof responses. */
  pageCount: number;
  consecutiveEmpty: number;
}

interface ShieldedStreamStep extends ShieldedStreamCursor {
  decision: "continue" | "complete" | "limit";
}

/**
 * How a scan of the shielded pool ended: complete, or stopped at the page limit or because the
 * pool's tip kept changing, with the pages read and the aligned position it reached.
 */
export interface ShieldedStreamOutcome {
  complete: boolean;
  pageCount: number;
  terminalPosition: bigint;
  limitReason?: "changing-tip";
}

interface ShieldedPageVisit {
  position: bigint;
  pageNumber: number;
  emptyConfirmation: number;
}

export function initialShieldedStreamCursor(): ShieldedStreamCursor {
  return { position: 0n, pageCount: 0, consecutiveEmpty: 0 };
}

/** A short non-empty page is not proof of end-of-pool; only an empty successor is. */
export function isTerminalShieldedPage(noteCount: number): boolean {
  if (!Number.isSafeInteger(noteCount) || noteCount < 0 || noteCount > SHIELDED_PAGE_SIZE) {
    throw new Error("Orchard page count is outside the reviewed range.");
  }
  return noteCount === 0;
}

/**
 * Advances the reviewed Orchard DAPI stream.
 *
 * DAPI requires `start_index` to be aligned to the requested 2,048-action
 * chunk. A short page therefore advances by the chunk size, not by its item
 * count. Two verified empty reads at the same aligned cursor are required so
 * a single transient empty response cannot produce a false complete result.
 */
export function advanceShieldedStream(
  cursor: ShieldedStreamCursor,
  noteCount: number,
  maximumPages = SHIELDED_MAX_PAGES_PER_SCAN,
): ShieldedStreamStep {
  if (
    cursor.position < 0n ||
    cursor.position % BigInt(SHIELDED_PAGE_SIZE) !== 0n ||
    !Number.isSafeInteger(cursor.pageCount) ||
    cursor.pageCount < 0 ||
    !Number.isSafeInteger(cursor.consecutiveEmpty) ||
    cursor.consecutiveEmpty < 0 ||
    cursor.consecutiveEmpty >= SHIELDED_EMPTY_CONFIRMATIONS
  ) {
    throw new Error("Orchard stream cursor is outside the reviewed state space.");
  }
  if (!Number.isSafeInteger(maximumPages) || maximumPages < SHIELDED_EMPTY_CONFIRMATIONS) {
    throw new Error("Orchard stream page ceiling is invalid.");
  }
  isTerminalShieldedPage(noteCount);

  const pageCount = cursor.pageCount + 1;
  if (noteCount === 0) {
    const consecutiveEmpty = cursor.consecutiveEmpty + 1;
    if (consecutiveEmpty >= SHIELDED_EMPTY_CONFIRMATIONS) {
      return { position: cursor.position, pageCount, consecutiveEmpty, decision: "complete" };
    }
    if (pageCount >= maximumPages) {
      return { position: cursor.position, pageCount, consecutiveEmpty, decision: "limit" };
    }
    return { position: cursor.position, pageCount, consecutiveEmpty, decision: "continue" };
  }

  const position = cursor.position + BigInt(SHIELDED_PAGE_SIZE);
  if (pageCount >= maximumPages) {
    return { position, pageCount, consecutiveEmpty: 0, decision: "limit" };
  }
  return { position, pageCount, consecutiveEmpty: 0, decision: "continue" };
}

/**
 * Refuses a pool page request that this stream never makes: a count other than its page size, or
 * a position that is not one of its aligned cursors below its page ceiling. Such a request holds
 * only the stream's own values, so a future change cannot carry anything else in its numbers
 * (R67 L-1).
 */
export function assertShieldedStreamRequest(position: bigint, count: number): void {
  if (
    count !== SHIELDED_PAGE_SIZE ||
    position < 0n ||
    position % BigInt(SHIELDED_PAGE_SIZE) !== 0n ||
    position >= BigInt(SHIELDED_MAX_PAGES_PER_SCAN) * BigInt(SHIELDED_PAGE_SIZE)
  ) {
    throw new Error("Orchard page request is outside the reviewed stream.");
  }
}

/** Stops a scan whose run was cancelled. */
function stopIfCancelled(cancelled: boolean): void {
  if (cancelled) throw new DOMException("Shielded pool scan cancelled.", "AbortError");
}

/** How a pass that several keys share waits between two keys' work, and learns of a Cancel. */
export interface ShieldedKeyTurns {
  /**
   * In the pages, the shared BrowserTurn: a pass takes one per key, so a turn that a background tab
   * throttles, as it throttles timers, slows the pass there to its rate (R68 Scanner/Viewer M-1).
   */
  yieldTurn(): Promise<void>;
  isCancelled(): boolean;
}

/**
 * Yields one turn of the event loop, then stops if the scan was cancelled. A pass that several
 * keys share takes one between two keys' work (a key's derivation, or its trial decryption of a
 * page), so that Cancel, Clear and the page's progress wait for one key's work at most, not for
 * every key of the pass: the Scanner's phrases (R66 M-1) and a Viewer batch's up to 100 keys,
 * whose frame shares the page's thread (R67 M-1).
 */
export async function nextShieldedKeyTurn(turns: ShieldedKeyTurns): Promise<void> {
  await turns.yieldTurn();
  stopIfCancelled(turns.isCancelled());
}

/**
 * Checks one verified page with each key in order, one key's check per turn: the first at once,
 * each later one after `nextShieldedKeyTurn`. The stream wipes the page only once its `onPage`
 * settles, so the page outlives the last key's check.
 */
export async function checkPageKeyByKey<Key>(
  keys: readonly Key[],
  turns: ShieldedKeyTurns,
  check: (key: Key) => void,
): Promise<void> {
  for (const [index, key] of keys.entries()) {
    if (index > 0) await nextShieldedKeyTurn(turns);
    check(key);
  }
}

/** Shared loop used by both the Viewer and Recovery vault. */
export async function runShieldedPageStream<Page>(options: {
  fetchPage(position: bigint): Promise<Page>;
  noteCount(page: Page): number;
  /** Platform height authenticated by this page's proof. */
  revision(page: Page): bigint;
  onPage(page: Page, visit: ShieldedPageVisit): void | Promise<void>;
  disposePage(page: Page): void;
  isCancelled?(): boolean;
  yieldTurn?(): Promise<void>;
  maximumPages?: number;
  maximumReconciliations?: number;
}): Promise<ShieldedStreamOutcome> {
  const maximumPages = options.maximumPages ?? SHIELDED_MAX_PAGES_PER_SCAN;
  if (!Number.isSafeInteger(maximumPages) || maximumPages < SHIELDED_EMPTY_CONFIRMATIONS) {
    throw new Error("Orchard stream page ceiling is invalid.");
  }
  const maximumReconciliations = options.maximumReconciliations ?? SHIELDED_MAX_RECONCILIATIONS;
  if (!Number.isSafeInteger(maximumReconciliations) || maximumReconciliations < 1) {
    throw new Error("Orchard reconciliation ceiling is invalid.");
  }
  let reconciliations = 0;
  const checkCancellation = (): void => stopIfCancelled(options.isCancelled?.() === true);
  let cursor = initialShieldedStreamCursor();
  let lastPartial: { position: bigint; revision: bigint } | undefined;
  let terminalRevision: bigint | undefined;
  let highestRevision: bigint | undefined;
  for (;;) {
    checkCancellation();
    const page = await options.fetchPage(cursor.position);
    let noteCount: number;
    let revision: bigint;
    let refreshPosition: bigint | undefined;
    try {
      checkCancellation();
      noteCount = options.noteCount(page);
      isTerminalShieldedPage(noteCount);
      revision = options.revision(page);
      if (typeof revision !== "bigint" || revision < 0n) {
        throw new Error("Orchard proof revision must be a non-negative bigint.");
      }
      // A proof authenticates a state, not its freshness relative to earlier
      // pages. Never combine an older tail with a newer ledger snapshot.
      if (highestRevision !== undefined && revision < highestRevision) {
        throw new Error(
          "Orchard proof height decreased during the scan. Retry with a synchronized provider.",
        );
      }
      highestRevision = revision;
      const partialMatchesRevision = lastPartial === undefined || lastPartial.revision === revision;
      const emptyConfirmation =
        noteCount === 0
          ? partialMatchesRevision && terminalRevision === revision
            ? cursor.consecutiveEmpty + 1
            : 1
          : 0;
      // A nonempty successor can also prove that the earlier partial chunk
      // grew. Reconcile it first, before applying later nullifiers out of order.
      if (
        lastPartial !== undefined &&
        cursor.position !== lastPartial.position &&
        !partialMatchesRevision
      ) {
        refreshPosition = lastPartial.position;
      } else
        await options.onPage(page, {
          position: cursor.position,
          pageNumber: cursor.pageCount + 1,
          emptyConfirmation,
        });
      checkCancellation();
    } finally {
      options.disposePage(page);
    }
    const pageCount = cursor.pageCount + 1;
    if (refreshPosition !== undefined) {
      terminalRevision = undefined;
      reconciliations += 1;
      if (reconciliations >= maximumReconciliations || pageCount >= maximumPages) {
        return {
          complete: false,
          pageCount,
          terminalPosition: refreshPosition,
          ...(reconciliations >= maximumReconciliations
            ? { limitReason: "changing-tip" as const }
            : {}),
        };
      }
      cursor = { position: refreshPosition, pageCount, consecutiveEmpty: 0 };
      await options.yieldTurn?.();
      continue;
    }
    const transition = advanceShieldedStream(
      {
        ...cursor,
        consecutiveEmpty:
          noteCount === 0 && terminalRevision !== revision ? 0 : cursor.consecutiveEmpty,
      },
      noteCount,
      maximumPages,
    );
    if (noteCount > 0) {
      lastPartial =
        noteCount < SHIELDED_PAGE_SIZE ? { position: cursor.position, revision } : undefined;
      terminalRevision = undefined;
    } else {
      terminalRevision = revision;
    }
    if (transition.decision !== "continue") {
      return {
        complete: transition.decision === "complete",
        pageCount: transition.pageCount,
        terminalPosition: transition.position,
      };
    }
    cursor = transition;
    await options.yieldTurn?.();
  }
}

/** Zeroes the encrypted notes of a page that was scanned, and empties it. */
export function wipeShieldedPage(page: ShieldedPage): void {
  for (const note of page.notes) {
    note.cmx.fill(0);
    note.nullifier.fill(0);
    note.cvNet.fill(0);
    note.encryptedNote.fill(0);
  }
  page.notes.length = 0;
}

/**
 * The stream over verified Orchard pool pages: each page counted by its notes, ordered by the
 * height its proof authenticates, and wiped once its turn is over.
 */
export function streamShieldedPages(
  options: Omit<
    Parameters<typeof runShieldedPageStream<ShieldedPage>>[0],
    "noteCount" | "revision" | "disposePage"
  >,
): Promise<ShieldedStreamOutcome> {
  return runShieldedPageStream<ShieldedPage>({
    ...options,
    noteCount: (page) => page.notes.length,
    revision: (page) => page.proofHeight,
    disposePage: wipeShieldedPage,
  });
}
