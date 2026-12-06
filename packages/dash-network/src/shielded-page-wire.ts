// A verified Orchard pool page as it crosses a MessagePort from the network side to the side that
// holds the viewing keys: the public encrypted actions and the proof metadata, heights and times as
// decimal text. The Scanner's Network Worker and the Activity Viewer's page send it; the Scanner's
// Secret Vault and the Viewer's Orchard boundary read it back with the checks below.
import { requireRecord } from "@ckd/core/records.js";
import { exactSafeInteger, exactUnsigned } from "@ckd/core/numeric-limits.js";
import type { ShieldedEncryptedNote, ShieldedPage } from "./types.js";

/** Byte widths of an Orchard action's public fields, as the pool returns them. */
export const ORCHARD_NOTE_FIELD_WIDTHS: Readonly<Record<keyof ShieldedEncryptedNote, number>> =
  Object.freeze({ cmx: 32, nullifier: 32, cvNet: 32, encryptedNote: 216 });

/** The page in the form that crosses a port. */
export interface ShieldedPageWire {
  notes: ShieldedEncryptedNote[];
  metadata: {
    height: string;
    coreChainLockedHeight: number;
    protocolVersion: number;
    timeMs: string;
  };
}

/** The wire form of a page the network side fetched. */
export function shieldedPageWire(page: ShieldedPage): ShieldedPageWire {
  return {
    notes: page.notes,
    metadata: {
      height: page.proofHeight.toString(),
      coreChainLockedHeight: page.coreChainLockedHeight,
      protocolVersion: page.protocolVersion,
      timeMs: page.timeMs.toString(),
    },
  };
}

function exactBytes(value: unknown, length: number, context: string): Uint8Array {
  if (!(value instanceof Uint8Array) || value.length !== length) {
    throw new Error(`${context} must contain exactly ${length} bytes.`);
  }
  return value;
}

const record = (value: unknown, context: string): Record<string, unknown> =>
  requireRecord(value, `${context} returned malformed data.`);

/**
 * Reads a page that came across a port: at most `maximumCount` actions, every field of its exact
 * width, and integer proof metadata. Refuses anything else.
 */
export function readShieldedPageWire(value: unknown, maximumCount: number): ShieldedPage {
  const response = record(value, "Isolated Orchard page response");
  if (!Array.isArray(response.notes) || response.notes.length > maximumCount) {
    throw new Error("Isolated Orchard page response contained an invalid note count.");
  }
  const notes = response.notes.map((raw) => {
    const note = record(raw, "Isolated Orchard action");
    return {
      cmx: exactBytes(note.cmx, ORCHARD_NOTE_FIELD_WIDTHS.cmx, "Orchard note commitment"),
      nullifier: exactBytes(
        note.nullifier,
        ORCHARD_NOTE_FIELD_WIDTHS.nullifier,
        "Orchard action nullifier",
      ),
      cvNet: exactBytes(note.cvNet, ORCHARD_NOTE_FIELD_WIDTHS.cvNet, "Orchard value commitment"),
      encryptedNote: exactBytes(
        note.encryptedNote,
        ORCHARD_NOTE_FIELD_WIDTHS.encryptedNote,
        "Orchard encrypted note",
      ),
    };
  });
  const metadata = record(response.metadata, "Isolated Orchard proof metadata");
  return {
    notes,
    proofHeight: exactUnsigned(metadata.height, "Orchard proof height"),
    coreChainLockedHeight: exactSafeInteger(
      metadata.coreChainLockedHeight,
      "Orchard Core ChainLock height",
    ),
    protocolVersion: exactSafeInteger(metadata.protocolVersion, "Orchard protocol version"),
    timeMs: exactUnsigned(metadata.timeMs, "Orchard proof response time"),
  };
}
