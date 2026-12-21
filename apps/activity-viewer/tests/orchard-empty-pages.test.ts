// A finished Orchard scan in the Viewer reports the proof height and protocol of the pages that
// proved it complete, also when those pages are empty: in a single scan, in each key's result of a
// batch scan and in the exports. Each admitted page reaches each active key's ledger once, an empty
// one included, and a page read again adds no note twice (AUD-042-FUN013). The boundary's test
// scanner recovers the official Platform wallet fixture's one action for its public test FVK; the
// other actions are all-zero synthetic bytes.
import { afterEach, describe, expect, it } from "vitest";
import type {
  ActivitySnapshot,
  ShieldedEncryptedNote,
  ShieldedPage,
} from "@ckd/dash-network/types.js";
import { createViewerExport } from "../src/export.js";
import { csvRecords } from "./export-test-support.js";
import {
  boundary,
  closeBoundaries,
  fixture,
  fixtureNote,
  view,
} from "./orchard-boundary-fixture.js";

afterEach(closeBoundaries);

const zeroAction = (): ShieldedEncryptedNote => ({
  cmx: new Uint8Array(32),
  nullifier: new Uint8Array(32).fill(1),
  cvNet: new Uint8Array(32),
  encryptedNote: new Uint8Array(216),
});
const pageOf = (
  notes: ShieldedEncryptedNote[],
  height: number,
  protocol: number,
): ShieldedPage => ({
  notes,
  proofHeight: BigInt(height),
  coreChainLockedHeight: 7,
  timeMs: 1n,
  protocolVersion: protocol,
});
const fullPage = (): ShieldedEncryptedNote[] => Array.from({ length: 2048 }, zeroAction);

/** What the provider serves at `position` on its `read`-th read there. */
type Plan = (position: bigint, read: number) => ShieldedPage;

const PLANS: ReadonlyArray<
  readonly [string, Plan, { height: bigint; protocol: number; notes: bigint; found: bigint[] }]
> = [
  [
    "two empty pages",
    () => pageOf([], 120, 11),
    { height: 120n, protocol: 11, notes: 0n, found: [] },
  ],
  [
    "a full page, then empty pages at a newer height",
    (position) => (position === 0n ? pageOf(fullPage(), 100, 10) : pageOf([], 120, 11)),
    { height: 120n, protocol: 11, notes: 2048n, found: [] },
  ],
  [
    // The page at 2048 is empty, then holds three actions, and is read again once the pool moves
    // on to a newer height.
    "an empty middle page and a partial page read again",
    (position, read) =>
      position === 0n
        ? pageOf(fullPage(), 100, 10)
        : position === 2048n && read > 1
          ? pageOf(
              [zeroAction(), fixtureNote(), zeroAction()],
              read === 2 ? 120 : 130,
              read === 2 ? 11 : 12,
            )
          : position === 2048n
            ? pageOf([], 110, 10)
            : pageOf([], 130, 12),
    { height: 130n, protocol: 12, notes: 2051n, found: [2049n] },
  ],
];

/** The pool of `plan`, counting the reads of each position. */
function pool(plan: Plan): (position: bigint) => ShieldedPage {
  const reads = new Map<bigint, number>();
  return (position) => {
    const read = (reads.get(position) ?? 0) + 1;
    reads.set(position, read);
    return plan(position, read);
  };
}

const generatedAt = new Date("2026-09-01T21:30:00.000Z");

function expectProof(
  snapshot: ActivitySnapshot,
  expected: { height: bigint; protocol: number; notes: bigint; found: bigint[] },
): void {
  expect(snapshot.complete).toBe(true);
  expect([snapshot.proofHeight, snapshot.protocolVersion]).toEqual([
    expected.height,
    expected.protocol,
  ]);
  expect(snapshot.scannedNotes).toBe(expected.notes);
  expect(snapshot.records.map(({ position }) => position)).toEqual(expected.found);
}

describe("the Viewer's Orchard scan over empty pages", () => {
  it.each(PLANS)(
    "keeps the proof of %s in a single scan and its exports",
    async (_name, plan, expected) => {
      const loop = boundary(undefined, [], undefined, pool(plan));
      loop.client.selectDashType("auto", "testnet");
      loop.type("single", fixture.recipientFullViewingKey!);
      await loop.client.prepare("testnet", "detected", "single");
      const progress = view();
      await loop.client.scanSingle("testnet", progress);
      const final = progress.renderShielded.mock.calls.at(-1)![0] as ActivitySnapshot;
      expectProof(final, expected);
      expect(progress.setDiagnosticProof).toHaveBeenLastCalledWith(
        `${expected.height} · protocol ${expected.protocol}`,
      );
      if (expected.found.length > 0)
        expect(loop.fetched.filter((at) => at === 2048n)).toHaveLength(3);
      const state = { mode: "shielded" as const, network: "testnet" as const, snapshot: final };
      const json = JSON.parse(createViewerExport(state, "json", generatedAt).text) as {
        data: { summary: { proofHeight: string; protocolVersion: number } };
      };
      expect(json.data.summary).toMatchObject({
        proofHeight: expected.height.toString(),
        protocolVersion: expected.protocol,
      });
      const row = csvRecords(createViewerExport(state, "csv", generatedAt).text).find(
        ({ record_type }) => record_type === "scan_summary",
      );
      expect(row?.block_height).toBe(expected.height.toString());
      expect(row?.metadata).toContain(`protocol_version=${expected.protocol}`);
    },
  );

  it.each(PLANS)(
    "keeps the proof of %s for each key of a batch scan",
    async (_name, plan, expected) => {
      const loop = boundary(undefined, [], undefined, pool(plan));
      const fvk = fixture.recipientFullViewingKey!;
      loop.client.selectDashType("orchard", "testnet");
      loop.type("batch", [fvk, fvk.toUpperCase()].join("\n"));
      await loop.client.settle();
      await loop.client.prepare("testnet", "automatic", "batch");
      const { complete, snapshots } = await loop.client.scanBatch(
        "testnet",
        true,
        view(),
        () => {},
      );
      expect(complete).toBe(true);
      expect(snapshots).toHaveLength(2);
      for (const { snapshot } of snapshots) expectProof(snapshot, expected);
    },
  );
});
