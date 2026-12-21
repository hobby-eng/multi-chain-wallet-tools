// The two committed Orchard fixtures each hold one action that a full, an incoming-only and an
// outgoing-only key of the same wallet all decrypt: the official Platform wallet's self-send
// (synthetic testnet seed [0x42; 32], account 0) and the synthetic Internal-scope change note.
// Through the real WebAssembly scanner and the ledger, only the full key can tell that the note is
// the wallet's own; a one-sided key totals what it sees and leaves the external and self split
// unknown (AUD-042-FUN003). Public test keys only; no network.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { deriveDashShielded } from "@ckd/coins/dash/shielded.js";
import { rowValue, value } from "@ckd/test-support/helpers.js";
import { ShieldedActivityLedger } from "../src/activity.js";
import { scanEncryptedPage } from "../src/orchard-scanner.js";
import type { ActivitySnapshot, ViewerKeyKind } from "../src/types.js";

vi.mock("@ckd/dash-wasm/dash_shielded_wasm_bg.wasm", async () => {
  const { readFileSync: read } = await import("node:fs");
  return {
    default: read(
      new URL("../../dash-shielded-wasm/generated/dash_shielded_wasm_bg.wasm", import.meta.url),
    ),
  };
});

/** The fields of a committed fixture that this test reads. */
interface Fixture {
  readonly position: number;
  readonly cmx: string;
  readonly actionNullifier: string;
  readonly cvNet: string;
  readonly encryptedNote: string;
  readonly recipientFullViewingKey: string;
  readonly recipientIncomingViewingKey?: string;
  readonly senderOutgoingViewingKey: string;
  readonly expected: { readonly value: string };
}

function load(name: string): Fixture {
  const folder = new URL("../../dash-shielded-wasm/rust/fixtures/", import.meta.url);
  return JSON.parse(readFileSync(new URL(name, folder), "utf8")) as Fixture;
}

const bytes = (hex: string): Uint8Array => Uint8Array.from(Buffer.from(hex, "hex"));

/** The snapshot of a ledger of `kind` after the fixture's one action, scanned with `key`. */
function replay(fixture: Fixture, kind: ViewerKeyKind, key: string): ActivitySnapshot {
  const position = BigInt(fixture.position);
  const notes = [
    {
      cmx: bytes(fixture.cmx),
      nullifier: bytes(fixture.actionNullifier),
      cvNet: bytes(fixture.cvNet),
      encryptedNote: bytes(fixture.encryptedNote),
    },
  ];
  const page = {
    notes,
    proofHeight: 120n,
    coreChainLockedHeight: 7,
    timeMs: 1n,
    protocolVersion: 11,
  };
  const ledger = new ShieldedActivityLedger(kind);
  ledger.applyPage(
    position,
    page,
    scanEncryptedPage({ kind, hex: key }, position, notes, "testnet"),
  );
  return ledger.snapshot(true);
}

function totals(snapshot: ActivitySnapshot) {
  const { receivedExternal, sentExternal, selfOrChange, receivedVisible, sentVisible } = snapshot;
  return { receivedExternal, sentExternal, selfOrChange, receivedVisible, sentVisible };
}

const official = load("official-platform-wallet-note.json");
// The fixture's README: the official test's seed [0x42; 32], account 0, on testnet. The fixture
// gives the FVK and the OVK; the IVK of the same wallet is derived here.
const derived = deriveDashShielded({
  seed: new Uint8Array(32).fill(0x42),
  network: "testnet",
  account: 0,
  start: 0,
  count: 1,
});
const internal = load("internal-scope-note.json");
const CASES = [
  [
    "official self-send",
    official,
    {
      full: official.recipientFullViewingKey,
      incoming: value(derived.summary, "incomingViewingKey"),
      outgoing: official.senderOutgoingViewingKey,
    },
  ],
  [
    "Internal-scope change note",
    internal,
    {
      full: internal.recipientFullViewingKey,
      incoming: internal.recipientIncomingViewingKey!,
      outgoing: internal.senderOutgoingViewingKey,
    },
  ],
] as const;

describe.each(CASES)("the %s", (_name, fixture, keys) => {
  const note = BigInt(fixture.expected.value);

  it("is the wallet's own note to its full key, whose totals stay as they were", () => {
    const snapshot = replay(fixture, "full", keys.full);
    expect(snapshot.records.map(({ direction }) => direction)).toEqual(["self"]);
    expect(totals(snapshot)).toEqual({
      receivedExternal: 0n,
      sentExternal: 0n,
      selfOrChange: note,
      receivedVisible: note,
      sentVisible: note,
    });
  });

  it.each([
    ["incoming", "received"],
    ["outgoing", "sent"],
  ] as const)(
    "is a note of the %s-only key, its value seen and its attribution unknown",
    (kind, direction) => {
      const snapshot = replay(fixture, kind, keys[kind]);
      expect(snapshot.records.map((record) => record.direction)).toEqual([direction]);
      expect(totals(snapshot)).toEqual({
        receivedExternal: null,
        sentExternal: null,
        selfOrChange: null,
        receivedVisible: kind === "incoming" ? note : null,
        sentVisible: kind === "outgoing" ? note : null,
      });
    },
  );
});

it("derives the IVK of the official fixture's own wallet", () => {
  expect(rowValue(derived, "fullViewingKey")).toBe(official.recipientFullViewingKey);
});
