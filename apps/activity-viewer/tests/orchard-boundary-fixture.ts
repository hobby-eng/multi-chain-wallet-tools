// What the Orchard boundary's tests share: the official wallet fixture and its scan, the boundary
// in a loopback over it, a scan's view, and the public test secrets they type.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { vi } from "vitest";
import { ShieldedActivityLedger } from "@ckd/dash-network/activity.js";
import { streamShieldedPages } from "@ckd/dash-network/shielded-stream-policy.js";
import type { ScannedMatch, ShieldedEncryptedNote, ShieldedPage } from "@ckd/dash-network/types.js";
import { normalizeViewingKey, type NormalizedViewingKey } from "@ckd/dash-network/viewing-key.js";
import { BrowserTurn } from "@ckd/ui/browser-turn.js";
import type { LookupForm } from "../src/lookup-input.js";
import { orchardLoopback, type OrchardLoopback } from "./orchard-boundary-loopback.js";

// The public scanner-compatibility fixture of the official Dash Platform wallet: a testnet FVK, the
// sender's OVK and the one encrypted action they recover. No funds are behind it.
export const fixture = JSON.parse(
  readFileSync(
    resolve(
      import.meta.dirname,
      "../../../packages/dash-shielded-wasm/rust/fixtures/official-platform-wallet-note.json",
    ),
    "utf8",
  ),
) as Record<string, string> & { expected: Record<string, string> };
export const bytes = (hex: string): Uint8Array => Uint8Array.from(Buffer.from(hex, "hex"));
export const hex = (value: Uint8Array): string => Buffer.from(value).toString("hex");
export const fixtureNote = (): ShieldedEncryptedNote => ({
  cmx: bytes(fixture.cmx!),
  nullifier: bytes(fixture.actionNullifier!),
  cvNet: bytes(fixture.cvNet!),
  encryptedNote: bytes(fixture.encryptedNote!),
});
export const page = (notes: ShieldedEncryptedNote[]): ShieldedPage => ({
  notes,
  proofHeight: 120n,
  coreChainLockedHeight: 7,
  protocolVersion: 11,
  timeMs: 1n,
});
/** Every port message as text: bigints in decimal, bytes in hex, so that a key cannot hide. */
export const transcript = (messages: unknown[]): string =>
  JSON.stringify(messages, (_key, value: unknown) =>
    typeof value === "bigint" ? value.toString() : value instanceof Uint8Array ? hex(value) : value,
  );

/** A stand-in for the WASM trial decryption: the fixture's action is the FVK's note. */
function fixtureScan(
  key: { hex: string },
  start: bigint,
  notes: readonly ShieldedEncryptedNote[],
): ScannedMatch[] {
  return notes.flatMap((note, index) =>
    key.hex === fixture.recipientFullViewingKey && hex(note.cmx) === fixture.cmx
      ? [
          {
            position: start + BigInt(index),
            cmx: fixture.cmx!,
            actionNullifier: fixture.actionNullifier!,
            incoming: {
              value: BigInt(fixture.expected.value!),
              addressRaw: fixture.expected.addressRaw!,
              address: "fixture-address",
              memoHex: "",
              memo: "",
              noteNullifier: "00".repeat(32),
            },
          },
        ]
      : [],
  );
}

const loopbacks: OrchardLoopback[] = [];
/** The keys the boundary opened, so that a test can see each dropped (its hex replaced). */
export const opened: NormalizedViewingKey[] = [];
/**
 * The boundary over `text` with `forms` composed in; a scan yields its turn between pages, and
 * between two batch keys' checks of a page, with `yieldTurn`: the frame's BrowserTurn, unless a test
 * holds it to keep a scan there. `pageAt` serves the pool: unless a test gives its own pages, the
 * fixture's action at position 0 and empty pages after it. `checked` holds the page position of
 * each key's check, in order.
 */
export function boundary(
  text = { single: "", batch: "" },
  forms: readonly LookupForm[] = [],
  yieldTurn: () => Promise<void> = () => BrowserTurn.yield(),
  pageAt: (position: bigint) => ShieldedPage = (position) =>
    page(position === 0n ? [fixtureNote()] : []),
) {
  const fetched: bigint[] = [];
  const checked: bigint[] = [];
  const loopback = orchardLoopback(
    text,
    {
      ShieldedActivityLedger,
      normalizeViewingKey: (value, mode) => {
        const key = normalizeViewingKey(value, mode);
        opened.push(key);
        return key;
      },
      assertCanonicalViewingKey: () => {},
      scanEncryptedPage: (key, start, notes) => {
        checked.push(start);
        return fixtureScan(key, start, notes);
      },
      streamShieldedPages,
      pageSize: 2048,
      emptyConfirmations: 2,
      maxPagesPerScan: 16,
      yieldTurn,
    },
    () => ({
      connect: async () => {},
      fetchPage: async (position) => {
        fetched.push(position);
        return pageAt(position);
      },
    }),
    forms,
  );
  loopbacks.push(loopback);
  return { ...loopback, fetched, checked };
}
export const view = () => ({
  setStatus: vi.fn(),
  setDiagnosticDetail: vi.fn(),
  setDiagnosticProof: vi.fn(),
  setDiagnosticRemoteTime: vi.fn(),
  addRemoteDuration: vi.fn(),
  addLocalDuration: vi.fn(),
  recordRequest: vi.fn(),
  updateTiming: vi.fn(),
  renderShielded: vi.fn(),
  finishDiagnostics: vi.fn(),
  failDiagnostics: vi.fn(),
});

/** The ports of the tests that answer for the boundary themselves. */
export const openPorts: MessagePort[] = [];

/** Closes every boundary and port a test opened, and forgets the keys it opened. */
export function closeBoundaries(): void {
  for (const loopback of loopbacks.splice(0)) loopback.close();
  for (const port of openPorts.splice(0)) port.close();
  opened.length = 0;
  vi.useRealTimers();
  vi.unstubAllGlobals();
}

/** Every 64-hex run of the fixture's keys: a message that holds one carries key material. */
export const keyRuns = (): string[] => {
  const fvk = fixture.recipientFullViewingKey!;
  return [fixture.senderOutgoingViewingKey!, fvk.slice(0, 64), fvk.slice(64, 128), fvk.slice(128)];
};

/** Lets the messages already posted on in-memory ports arrive. */
export const delivered = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** Whether `text` holds any `size` characters in a row of `secret`, in any letter case. */
export const holdsPartOf = (text: string, secret: string, size = 8): boolean => {
  const haystack = text.toLowerCase();
  for (let at = 0; at + size <= secret.length; at += 1)
    if (haystack.includes(secret.slice(at, at + size).toLowerCase())) return true;
  return false;
};

/** `hex` wrapped at `width` characters a line, as a document wraps a key. */
export const wrapped = (value: string, width: number): string =>
  Array.from({ length: Math.ceil(value.length / width) }, (_, at) =>
    value.slice(at * width, (at + 1) * width),
  ).join("\n");

// Public test secrets: BIP32's first test-vector master key, and the private key 1 as WIF.
export const HEX_PRIVATE_KEY = "e8f32e723decf4051aefac8e2c93c9c5b214313817cdb01a1494b917c8436b35";
export const WIF_COMPRESSED = "KwDiBf89QgGbjEhKnhXJuH7LrciVrZi3qYjgd9M7rFU73sVHnoWn";
export const WIF_UNCOMPRESSED = "5HpHagT65TZzG1PH3CSu63k8DbpvD8s5ip4nEB3kEsreAnchuDf";
// BIP39's vector "legal winner thank year wave sausage worth useful legal winner thank yellow".
export const LEGAL_WINNER =
  "legal winner thank year wave sausage worth useful legal winner thank yellow";

/** The routes under which values of a public type may cross when a lookup starts. */
export const PUBLIC_DASH_TYPES = ["auto", "identity"] as const;

/** A boundary whose scans wait at their first turn until the test resumes them. */
export function heldBoundary() {
  let resume: () => void = () => {};
  const between = new Promise<void>((resolve) => (resume = resolve));
  const loop = boundary({ single: "", batch: "" }, [], () => between);
  return { loop, resume: () => resume() };
}
