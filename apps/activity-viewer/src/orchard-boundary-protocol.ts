// The messages between the Activity Viewer's page and its Orchard boundary, a sandboxed srcdoc frame
// with connect-src 'none' that holds the query fields, the Orchard viewing keys and the trial
// decryption. What crosses, and nothing else:
//
// page -> boundary, on the control port: the field presentation (single or batch query mode,
//   placeholders, concealment, label, disabled, the colour theme chosen on the page); what the
//   fields are read as (a Dash type or another coin of the build) and on which network; settle;
//   Clear, Cancel and release; the full self-test's request to run the Orchard WASM's known
//   answers again; and the commands that start a lookup of a scope, opening its kept values as
//   viewing keys, and scan with them (network, key mode, scope, diagnostics).
// boundary -> page, on the control port: while a person types, only what the page shows of the
//   fields: each field's kind (public input, Orchard input or refused), an Orchard value's shape
//   (bundle, FVK, IVK, 32-byte or other length), the kind of an Identity lookup, and the batch's
//   number of distinct lines and whether one is Orchard input; Enter in the single field. When a
//   lookup starts, after the scope's whole text passed the type's screen for private material: a
//   value of that scope when it passes the selected type's own check as public input, for any
//   other only that it is Orchard input and its shape or the message of the check that refused
//   it. Then the startup self-test report, and that of each run the full self-test asks for (the
//   names of the checks, or the message of the one that failed); the scan's progress texts,
//   timings and request counts;
//   the scan's snapshots (the found notes' values, addresses, memos, positions and nullifiers, the
//   pool height and the totals, as the Viewer shows and exports them); refusals as messages
//   without the refused value.
// boundary -> page, on the network port: `shielded.page` requests (network, pool position, count)
//   and their cancellations.
// page -> boundary, on the network port: the verified encrypted pool pages.
//
// The viewing keys, the IVKs derived from them, the note plaintext beyond the snapshot and every
// value that fails its type's check never leave the boundary.
import { requireRecord } from "@ckd/core/records.js";
import {
  IDENTITY_LOOKUP_KINDS,
  type IdentityLookupKind,
} from "@ckd/dash-network/identity-lookup-input.js";
import type { ActivitySnapshot, ViewerNetwork } from "@ckd/dash-network/types.js";
import type { ViewingKeyInputMode } from "@ckd/dash-network/viewing-key.js";
import { THEMES, type Theme } from "@ckd/ui/theme-switch.js";

/**
 * The boundary's announcement to its parent window, `{ type, document }` with a token of the
 * announcing document; the parent's hello, which a boundary that started first answers with it;
 * and the parent's answer to it with the ports.
 */
export const ORCHARD_BOUNDARY_READY = "ckd-viewer-orchard-boundary-ready-v1";
export const ORCHARD_BOUNDARY_HELLO = "ckd-viewer-orchard-boundary-hello-v1";
export const ORCHARD_BOUNDARY_ATTACH = "ckd-viewer-orchard-boundary-attach-v1";

/** The shape of a value kept in the boundary, which the page shows as the key's kind. */
export type OrchardInputShape = "bundle" | "full" | "incoming" | "32-byte" | "other";

/**
 * A field's value as the page sees it: the text, when it passed the selected type's check as public
 * input; or, for a value the boundary keeps, its shape as Orchard input or the message of the check
 * that refused it (`privateMaterial` when the public-input guard refused it).
 */
export type QueryFieldValue =
  | { readonly kind: "public"; readonly value: string }
  | { readonly kind: "orchard"; readonly shape: OrchardInputShape }
  | { readonly kind: "refused"; readonly message: string; readonly privateMaterial: boolean };

/** A distinct non-empty batch line, numbered as the Viewer numbers batch inputs. */
export type QueryBatchEntry = QueryFieldValue & { readonly id: string; readonly line: number };

/**
 * What the page knows of a field's value while it is typed: its kind, an Orchard value's shape and,
 * where the fields are read as Identity lookups, the lookup's kind. Never the value: a value
 * crosses only when a lookup starts (QueryFieldValue, in the answer to `prepare`).
 */
export type QueryFieldSummary =
  | { readonly kind: "public"; readonly lookup: IdentityLookupKind | null }
  | { readonly kind: "orchard"; readonly shape: OrchardInputShape }
  | { readonly kind: "refused" };

/** What the page knows of the batch while it is typed: its distinct lines, any Orchard input. */
export interface QueryBatchSummary {
  readonly lines: number;
  readonly orchard: boolean;
}

/** How the boundary opens a withheld key: from its prefix and length, or in one explicit mode. */
export type OrchardKeyMode = "detected" | ViewingKeyInputMode;

/**
 * A scope's screen of its whole text for private material, which the boundary takes from the type
 * the fields are read as, never from the page: Auto detection's, a public type's, or none in the
 * Advanced Orchard type, whose values are all kept.
 */
export type InputGuard = "auto" | "public" | "none";

/** The Dash lookup types of the Viewer: Auto detection, and the six advanced types. */
export type DashLookupType =
  "auto" | "core" | "transaction" | "masternode" | "platform" | "identity" | "orchard";

/**
 * What the boundary reads the fields as: a Dash type, or the public input of another coin of the
 * build, named by its coin id.
 */
export type FieldRoute =
  | { readonly kind: "dash"; readonly dashType: DashLookupType }
  | { readonly kind: "coin"; readonly coin: string };

/** The Orchard WASM's known answers as the boundary reports them: the checks, or why one failed. */
export interface OrchardSelfTestOutcome {
  readonly passed: boolean;
  readonly checks: readonly string[];
  /** The message of the check that failed, cut to MAX_MESSAGE_LENGTH; empty on a pass. */
  readonly message: string;
}

/** The longest text a message between the page and the boundary carries. */
export const MAX_MESSAGE_LENGTH = 4096;

/**
 * The message of `cause`, cut to MAX_MESSAGE_LENGTH where it is made, so that the reader on the
 * other side never refuses it for its length (a long provider error passed back on the network
 * port, say).
 */
export function boundedMessage(cause: unknown): string {
  const message = cause instanceof Error ? cause.message : String(cause);
  return message.length <= MAX_MESSAGE_LENGTH
    ? message
    : `${message.slice(0, MAX_MESSAGE_LENGTH - 1)}…`;
}

export type PageCommand =
  | {
      readonly type: "present";
      readonly queryMode: "single" | "batch";
      readonly label: string;
      readonly placeholders: { readonly single: string; readonly batch: string };
      readonly concealed: { readonly single: boolean; readonly batch: boolean };
      readonly disabled: boolean;
      /** The theme chosen on the page, which the fields take too; null follows the system. */
      readonly theme: Theme | null;
    }
  | { readonly type: "route"; readonly route: FieldRoute; readonly network: ViewerNetwork }
  | { readonly type: "settle"; readonly id: string }
  /** The full self-test's: run the Orchard WASM's known answers again and answer `self-tested`. */
  | { readonly type: "self-test"; readonly id: string }
  | { readonly type: "clear" }
  | { readonly type: "cancel" }
  | {
      readonly type: "prepare";
      readonly id: string;
      readonly network: ViewerNetwork;
      /** How kept values open as keys; `none` screens the scope and opens no key. */
      readonly mode: OrchardKeyMode | "none";
      readonly scope: "single" | "batch";
    }
  | {
      readonly type: "scan";
      readonly id: string;
      readonly network: ViewerNetwork;
      readonly scope: "single" | "batch";
      readonly diagnostics: boolean;
    }
  | { readonly type: "release" };

/** A refusal of one value, by message: the value itself never crosses. */
export interface OrchardRefusal {
  readonly input: string;
  readonly message: string;
}

export type BoundaryEvent =
  | {
      readonly type: "input";
      readonly single: QueryFieldSummary | null;
      readonly batch: QueryBatchSummary;
    }
  | { readonly type: "submit" }
  | { readonly type: "settled"; readonly id: string }
  | ({ readonly type: "self-test" } & OrchardSelfTestOutcome)
  | ({ readonly type: "self-tested"; readonly id: string } & OrchardSelfTestOutcome)
  | { readonly type: "view"; readonly id: string; readonly call: OrchardViewCall }
  | {
      readonly type: "prepared";
      readonly id: string;
      readonly prepared: readonly string[];
      readonly refused: readonly OrchardRefusal[];
      /** The prepared scope's values, the single field's or the batch's; the other scope's none. */
      readonly single: QueryFieldValue | null;
      readonly batch: readonly QueryBatchEntry[];
    }
  | { readonly type: "key-failed"; readonly id: string; readonly refusal: OrchardRefusal }
  | {
      readonly type: "scanned";
      readonly id: string;
      readonly complete: boolean;
      readonly snapshots: ReadonlyArray<{
        readonly input: string;
        readonly snapshot: ActivitySnapshot;
      }>;
    }
  | {
      readonly type: "failed";
      readonly id: string;
      readonly message: string;
      readonly privateMaterial: boolean;
      readonly aborted: boolean;
    };

/** A progress step of a scan, applied to the page's view as the scan in the page applied it. */
export type OrchardViewCall =
  | {
      readonly method:
        | "setStatus"
        | "setDiagnosticDetail"
        | "setDiagnosticProof"
        | "finishDiagnostics"
        | "failDiagnostics";
      readonly text: string;
    }
  | { readonly method: "setDiagnosticRemoteTime"; readonly value: bigint }
  | { readonly method: "addRemoteDuration" | "addLocalDuration"; readonly ms: number }
  | { readonly method: "recordRequest" | "updateTiming" }
  | { readonly method: "renderShielded"; readonly snapshot: ActivitySnapshot };

/** The single field's input id in batch results and refusals. */
export const SINGLE_INPUT_ID = "single";
const REQUEST_ID = /^[A-Za-z0-9._:-]{1,64}$/u;
const BATCH_INPUT_ID = /^query-[1-9][0-9]{0,5}$/u;
/** A coin id of the build's coin table, as the page's Coin menu names it. */
const COIN_ID = /^[a-z0-9-]{1,40}$/u;
const MAX_TEXT = 512;
const DASH_LOOKUP_TYPES: readonly DashLookupType[] = [
  "auto",
  "core",
  "transaction",
  "masternode",
  "platform",
  "identity",
  "orchard",
];

function exactKeys(value: Record<string, unknown>, keys: readonly string[]): void {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index]))
    throw new Error("Orchard boundary command has unexpected fields.");
}

function text(value: unknown, maximum = MAX_TEXT): string {
  if (typeof value !== "string" || value.length > maximum)
    throw new Error("Orchard boundary command text is invalid.");
  return value;
}

function flag(value: unknown): boolean {
  if (typeof value !== "boolean") throw new Error("Orchard boundary command flag is invalid.");
  return value;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value))
    throw new Error("Orchard boundary command value is not supported.");
  return value as T;
}

function requestId(value: unknown): string {
  if (typeof value !== "string" || !REQUEST_ID.test(value))
    throw new Error("Orchard boundary command id is invalid.");
  return value;
}

function fieldRoute(value: unknown): FieldRoute {
  const route = requireRecord(value, "Orchard boundary route is invalid.");
  if (route.kind === "dash") {
    exactKeys(route, ["kind", "dashType"]);
    return { kind: "dash", dashType: oneOf(route.dashType, DASH_LOOKUP_TYPES) };
  }
  exactKeys(route, ["kind", "coin"]);
  if (route.kind !== "coin" || typeof route.coin !== "string" || !COIN_ID.test(route.coin))
    throw new Error("Orchard boundary route is invalid.");
  return { kind: "coin", coin: route.coin };
}

/**
 * Reads a command from the page, which reaches the network: exact fields, known values and
 * bounded texts, so that no command can ask the boundary for anything but its listed answers.
 */
export function readPageCommand(value: unknown): PageCommand {
  const command = requireRecord(value, "Orchard boundary command is not an object.");
  switch (command.type) {
    case "present": {
      exactKeys(command, [
        "type",
        "queryMode",
        "label",
        "placeholders",
        "concealed",
        "disabled",
        "theme",
      ]);
      const placeholders = requireRecord(command.placeholders, "Placeholders are invalid.");
      const concealed = requireRecord(command.concealed, "Concealment is invalid.");
      exactKeys(placeholders, ["single", "batch"]);
      exactKeys(concealed, ["single", "batch"]);
      return {
        type: "present",
        queryMode: oneOf(command.queryMode, ["single", "batch"] as const),
        label: text(command.label),
        placeholders: { single: text(placeholders.single), batch: text(placeholders.batch) },
        concealed: { single: flag(concealed.single), batch: flag(concealed.batch) },
        disabled: flag(command.disabled),
        theme: command.theme === null ? null : oneOf(command.theme, THEMES),
      };
    }
    case "route":
      exactKeys(command, ["type", "route", "network"]);
      return {
        type: "route",
        route: fieldRoute(command.route),
        network: oneOf(command.network, ["mainnet", "testnet"] as const),
      };
    case "settle":
    case "self-test":
      exactKeys(command, ["type", "id"]);
      return { type: command.type, id: requestId(command.id) };
    case "clear":
    case "cancel":
    case "release":
      exactKeys(command, ["type"]);
      return { type: command.type };
    case "prepare":
      exactKeys(command, ["type", "id", "network", "mode", "scope"]);
      return {
        type: "prepare",
        id: requestId(command.id),
        network: oneOf(command.network, ["mainnet", "testnet"] as const),
        mode: oneOf(command.mode, ["detected", "automatic", "outgoing", "none"] as const),
        scope: oneOf(command.scope, ["single", "batch"] as const),
      };
    case "scan":
      exactKeys(command, ["type", "id", "network", "scope", "diagnostics"]);
      return {
        type: "scan",
        id: requestId(command.id),
        network: oneOf(command.network, ["mainnet", "testnet"] as const),
        scope: oneOf(command.scope, ["single", "batch"] as const),
        diagnostics: flag(command.diagnostics),
      };
    default:
      throw new Error("Orchard boundary command is not supported.");
  }
}

const SHAPES: readonly OrchardInputShape[] = ["bundle", "full", "incoming", "32-byte", "other"];

function fieldValue(value: unknown): QueryFieldValue {
  const field = requireRecord(value, "Orchard boundary field value is invalid.");
  if (field.kind === "public" && typeof field.value === "string")
    return { kind: "public", value: field.value };
  if (field.kind === "orchard") return { kind: "orchard", shape: oneOf(field.shape, SHAPES) };
  if (field.kind === "refused")
    return {
      kind: "refused",
      message: text(field.message, MAX_MESSAGE_LENGTH),
      privateMaterial: flag(field.privateMaterial),
    };
  throw new Error("Orchard boundary field value is invalid.");
}

function fieldSummary(value: unknown): QueryFieldSummary {
  const field = requireRecord(value, "Orchard boundary field summary is invalid.");
  if (field.kind === "public") {
    exactKeys(field, ["kind", "lookup"]);
    return {
      kind: "public",
      lookup: field.lookup === null ? null : oneOf(field.lookup, IDENTITY_LOOKUP_KINDS),
    };
  }
  if (field.kind === "orchard") {
    exactKeys(field, ["kind", "shape"]);
    return { kind: "orchard", shape: oneOf(field.shape, SHAPES) };
  }
  exactKeys(field, ["kind"]);
  if (field.kind !== "refused") throw new Error("Orchard boundary field summary is invalid.");
  return { kind: "refused" };
}

function batchSummary(value: unknown): QueryBatchSummary {
  const batch = requireRecord(value, "Orchard boundary batch summary is invalid.");
  exactKeys(batch, ["lines", "orchard"]);
  if (!Number.isSafeInteger(batch.lines) || Number(batch.lines) < 0)
    throw new Error("Orchard boundary batch summary is invalid.");
  return { lines: Number(batch.lines), orchard: flag(batch.orchard) };
}

function batchEntry(value: unknown): QueryBatchEntry {
  const entry = requireRecord(value, "Orchard boundary batch entry is invalid.");
  if (!Number.isSafeInteger(entry.line) || Number(entry.line) < 1)
    throw new Error("Orchard boundary batch line is invalid.");
  return { ...fieldValue(entry), id: inputId(entry.id), line: Number(entry.line) };
}

function inputId(value: unknown): string {
  if (typeof value !== "string" || (value !== SINGLE_INPUT_ID && !BATCH_INPUT_ID.test(value)))
    throw new Error("Orchard boundary input id is invalid.");
  return value;
}

function refusal(value: unknown): OrchardRefusal {
  const item = requireRecord(value, "Orchard boundary refusal is invalid.");
  return { input: inputId(item.input), message: text(item.message, MAX_MESSAGE_LENGTH) };
}

function snapshot(value: unknown): ActivitySnapshot {
  // The boundary builds the snapshot from its own ledger; the renderers read only its fields.
  const item = requireRecord(value, "Orchard boundary snapshot is invalid.");
  if (!Array.isArray(item.records) || typeof item.complete !== "boolean")
    throw new Error("Orchard boundary snapshot is invalid.");
  return item as unknown as ActivitySnapshot;
}

function viewCall(value: unknown): OrchardViewCall {
  const call = requireRecord(value, "Orchard boundary view call is invalid.");
  switch (call.method) {
    case "setStatus":
    case "setDiagnosticDetail":
    case "setDiagnosticProof":
    case "finishDiagnostics":
    case "failDiagnostics":
      return { method: call.method, text: text(call.text, MAX_MESSAGE_LENGTH) };
    case "setDiagnosticRemoteTime":
      if (typeof call.value !== "bigint") throw new Error("Orchard boundary time is invalid.");
      return { method: call.method, value: call.value };
    case "addRemoteDuration":
    case "addLocalDuration":
      if (typeof call.ms !== "number" || !Number.isFinite(call.ms) || call.ms < 0)
        throw new Error("Orchard boundary duration is invalid.");
      return { method: call.method, ms: call.ms };
    case "recordRequest":
    case "updateTiming":
      return { method: call.method };
    case "renderShielded":
      return { method: call.method, snapshot: snapshot(call.snapshot) };
    default:
      throw new Error("Orchard boundary view call is not supported.");
  }
}

function selfTestOutcome(event: Record<string, unknown>): OrchardSelfTestOutcome {
  if (!Array.isArray(event.checks)) throw new Error("Orchard boundary self-test is invalid.");
  return {
    passed: flag(event.passed),
    checks: event.checks.map((check) => text(check)),
    message: text(event.message, MAX_MESSAGE_LENGTH),
  };
}

/** Reads an event from the boundary; refuses an unknown type or a malformed field. */
export function readBoundaryEvent(value: unknown): BoundaryEvent {
  const event = requireRecord(value, "Orchard boundary event is not an object.");
  switch (event.type) {
    case "input":
      exactKeys(event, ["type", "single", "batch"]);
      return {
        type: "input",
        single: event.single === null ? null : fieldSummary(event.single),
        batch: batchSummary(event.batch),
      };
    case "submit":
      return { type: "submit" };
    case "settled":
      return { type: "settled", id: requestId(event.id) };
    case "self-test":
      return { type: "self-test", ...selfTestOutcome(event) };
    case "self-tested":
      return { type: "self-tested", id: requestId(event.id), ...selfTestOutcome(event) };
    case "view":
      return { type: "view", id: requestId(event.id), call: viewCall(event.call) };
    case "prepared":
      if (
        !Array.isArray(event.prepared) ||
        !Array.isArray(event.refused) ||
        !Array.isArray(event.batch)
      )
        throw new Error("Orchard boundary preparation is invalid.");
      return {
        type: "prepared",
        id: requestId(event.id),
        prepared: event.prepared.map(inputId),
        refused: event.refused.map(refusal),
        single: event.single === null ? null : fieldValue(event.single),
        batch: event.batch.map(batchEntry),
      };
    case "key-failed":
      return { type: "key-failed", id: requestId(event.id), refusal: refusal(event.refusal) };
    case "scanned":
      if (!Array.isArray(event.snapshots))
        throw new Error("Orchard boundary scan result is invalid.");
      return {
        type: "scanned",
        id: requestId(event.id),
        complete: flag(event.complete),
        snapshots: event.snapshots.map((raw) => {
          const item = requireRecord(raw, "Orchard boundary scan result is invalid.");
          return { input: inputId(item.input), snapshot: snapshot(item.snapshot) };
        }),
      };
    case "failed":
      return {
        type: "failed",
        id: requestId(event.id),
        message: text(event.message, MAX_MESSAGE_LENGTH),
        privateMaterial: flag(event.privateMaterial),
        aborted: flag(event.aborted),
      };
    default:
      throw new Error("Orchard boundary event is not supported.");
  }
}
