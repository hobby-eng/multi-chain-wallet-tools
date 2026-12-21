// A finished Orchard pass reports the proof height and protocol of the pages that proved it
// complete, also when those pages are empty: each admitted page reaches the ledger once, an empty
// one included, and a page read again adds no note twice (AUD-042-FUN013). All-zero synthetic
// actions decrypt for no key; the one real action is the official Platform wallet fixture's, which
// its public test FVK recovers. No network.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ShieldedActivityLedger } from "@ckd/dash-network/activity.js";
import type { ShieldedEncryptedNote } from "@ckd/dash-network/types.js";
import type { RecoveryNetworkApi } from "@ckd/network-boundary/protocol.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import { sectionFromLedger } from "../src/coins/dash/shielded-section.js";
import { streamShieldedPool } from "../src/coins/dash/shielded-stream.js";
import { RecoveryNetworkGateway } from "../src/network-gateway.js";

vi.mock("@ckd/dash-wasm/dash_shielded_wasm_bg.wasm", async () => {
  const { readFileSync: read } = await import("node:fs");
  return {
    default: read(
      new URL(
        "../../../packages/dash-shielded-wasm/generated/dash_shielded_wasm_bg.wasm",
        import.meta.url,
      ),
    ),
  };
});

const fixture = JSON.parse(
  readFileSync(
    new URL(
      "../../../packages/dash-shielded-wasm/rust/fixtures/official-platform-wallet-note.json",
      import.meta.url,
    ),
    "utf8",
  ),
) as Record<string, string>;
const bytes = (hex: string): Uint8Array => Uint8Array.from(Buffer.from(hex, "hex"));

const zeroAction = (): ShieldedEncryptedNote => ({
  cmx: new Uint8Array(32),
  nullifier: new Uint8Array(32).fill(1),
  cvNet: new Uint8Array(32),
  encryptedNote: new Uint8Array(216),
});
const fixtureAction = (): ShieldedEncryptedNote => ({
  cmx: bytes(fixture.cmx!),
  nullifier: bytes(fixture.actionNullifier!),
  cvNet: bytes(fixture.cvNet!),
  encryptedNote: bytes(fixture.encryptedNote!),
});
const fullPage = (): ShieldedEncryptedNote[] => Array.from({ length: 2048 }, zeroAction);

/** What the provider serves at `position` on its `read`-th read there. */
type Plan = (
  position: bigint,
  read: number,
) => { notes: ShieldedEncryptedNote[]; height: number; protocol: number };

const PLANS: ReadonlyArray<
  readonly [string, Plan, { height: bigint; protocol: number; notes: bigint; found: bigint[] }]
> = [
  [
    "two empty pages",
    () => ({ notes: [], height: 120, protocol: 11 }),
    { height: 120n, protocol: 11, notes: 0n, found: [] },
  ],
  [
    "a full page, then empty pages at a newer height",
    (position) =>
      position === 0n
        ? { notes: fullPage(), height: 100, protocol: 10 }
        : { notes: [], height: 120, protocol: 11 },
    { height: 120n, protocol: 11, notes: 2048n, found: [] },
  ],
  [
    // The page at 2048 is empty, then holds three actions, and is read again once the pool moves
    // on to a newer height.
    "an empty middle page and a partial page read again",
    (position, read) =>
      position === 0n
        ? { notes: fullPage(), height: 100, protocol: 10 }
        : position === 2048n && read > 1
          ? {
              notes: [zeroAction(), fixtureAction(), zeroAction()],
              height: read === 2 ? 120 : 130,
              protocol: read === 2 ? 11 : 12,
            }
          : {
              notes: [],
              height: position === 2048n ? 110 : 130,
              protocol: position === 2048n ? 10 : 12,
            },
    { height: 130n, protocol: 12, notes: 2051n, found: [2049n] },
  ],
];

describe("the Scanner's Orchard pass over empty pages", () => {
  it.each(PLANS)("keeps the proof of %s", async (_name, plan, expected) => {
    const reads = new Map<bigint, number>();
    // The pass asks the network side for pool pages only.
    const networkApi = {
      shieldedPage: async (_network: string, start: string) => {
        const position = BigInt(start);
        const read = (reads.get(position) ?? 0) + 1;
        reads.set(position, read);
        const { notes, height, protocol } = plan(position, read);
        return {
          notes,
          metadata: {
            height: String(height),
            coreChainLockedHeight: 7,
            protocolVersion: protocol,
            timeMs: "1",
          },
        };
      },
    } as unknown as RecoveryNetworkApi;
    const ledger = new ShieldedActivityLedger("full");
    const outcome = await streamShieldedPool(
      [
        {
          inputId: "seed-1",
          viewingKey: { kind: "full", hex: fixture.recipientFullViewingKey! },
          ledger,
        },
      ],
      "testnet",
      new RecoveryNetworkGateway(new SecretEgressGuard(), networkApi),
      new AbortController().signal,
      () => {},
    );
    const snapshot = ledger.snapshot(outcome.complete);
    const section = sectionFromLedger(
      ledger,
      { includeUsedZeroBalance: true, accountPathLabel: "synthetic" },
      outcome,
      false,
      () => {},
    );
    expect(outcome.complete).toBe(true);
    expect([snapshot.proofHeight, snapshot.protocolVersion]).toEqual([
      expected.height,
      expected.protocol,
    ]);
    expect(section.proof).toContain(
      `proof height ${expected.height} · protocol ${expected.protocol}`,
    );
    expect(snapshot.scannedNotes).toBe(expected.notes);
    expect(snapshot.records.map(({ position }) => position)).toEqual(expected.found);
    if (expected.found.length > 0) expect(reads.get(2048n)).toBe(3);
  });
});
