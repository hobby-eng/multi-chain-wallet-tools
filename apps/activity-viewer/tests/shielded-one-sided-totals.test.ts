// One 2 DASH note that a wallet sent to itself, as its full key and each one-sided key recover it:
// the summary keeps the full key's totals, and for a one-sided key shows the value the key sees as
// a total that may include change, with the external and self/change totals unavailable. The JSON
// and the CSV carry the same (AUD-042-FUN003). Synthetic note views; no key or WebAssembly is
// involved.
import { describe, expect, it } from "vitest";
import { ShieldedActivityLedger } from "@ckd/dash-network/activity.js";
import type { ActivitySnapshot, ScannedMatch, ViewerKeyKind } from "@ckd/dash-network/types.js";
import { ActivityViewerFixture } from "../../../test/support/activity-viewer-fixture.js";
import { createViewerExport } from "../src/export.js";
import { csvRecords } from "./export-test-support.js";

const TWO_DASH = 200_000_000_000n;
const VIEW = {
  value: TWO_DASH,
  addressRaw: "00",
  address: "dash1zsynthetic",
  memoHex: "",
  memo: "",
};
const generatedAt = new Date("2026-09-01T21:30:00.000Z");

/** The ledger snapshot of a key of `kind` that recovered the note: both legs with a full key. */
function snapshot(kind: ViewerKeyKind): ActivitySnapshot {
  const match: ScannedMatch = {
    position: 0n,
    cmx: "01",
    actionNullifier: "0101",
    ...(kind === "outgoing" ? {} : { incoming: { ...VIEW, noteNullifier: "aa".repeat(32) } }),
    ...(kind === "incoming" ? {} : { outgoing: VIEW }),
  };
  const ledger = new ShieldedActivityLedger(kind);
  const note = {
    cmx: new Uint8Array(32),
    nullifier: new Uint8Array(32).fill(1),
    cvNet: new Uint8Array(32),
    encryptedNote: new Uint8Array(216),
  };
  const page = {
    notes: [note],
    proofHeight: 120n,
    coreChainLockedHeight: 7,
    timeMs: 1n,
    protocolVersion: 11,
  };
  ledger.applyPage(0n, page, [match]);
  return ledger.snapshot(true);
}

/** The summary's stats in their order, as [label, value]. */
function summary(shown: ActivitySnapshot): Array<[string, string]> {
  const { page, view } = new ActivityViewerFixture();
  view.renderShielded(shown);
  return page.querySelector("#viewer-summary")!.children.map((card) => {
    if (typeof card === "string") throw new Error("The summary holds text outside a stat.");
    const [, label, value] = card.children.map((part) =>
      typeof part === "string" ? part : part.textContent,
    );
    return [label!, value!];
  });
}

/** The totals that the JSON summary and the CSV summary row's metadata hold. */
function exported(shown: ActivitySnapshot) {
  const state = { mode: "shielded" as const, network: "testnet" as const, snapshot: shown };
  const json = JSON.parse(createViewerExport(state, "json", generatedAt).text) as {
    data: { summary: Record<string, unknown> };
  };
  const { externalReceivedCredits, externalSentCredits, selfChangeCredits } = json.data.summary;
  const { visibleReceivedCredits, visibleSentCredits } = json.data.summary;
  const row = csvRecords(createViewerExport(state, "csv", generatedAt).text).find(
    ({ record_type }) => record_type === "scan_summary",
  );
  const metadata = new Map(
    row!.metadata!.split(" | ").map((entry) => {
      const at = entry.indexOf("=");
      return [entry.slice(0, at), entry.slice(at + 1)] as const;
    }),
  );
  return {
    json: {
      externalReceivedCredits,
      externalSentCredits,
      selfChangeCredits,
      visibleReceivedCredits,
      visibleSentCredits,
    },
    csv: [
      "external_received_credits",
      "external_sent_credits",
      "self_change_credits",
      "visible_received_credits",
      "visible_sent_credits",
    ].map((key) => metadata.get(key) ?? null),
  };
}

const NOTE = TWO_DASH.toString();

describe("the totals of a note a wallet sent to itself", () => {
  it("keep the full key's external and self/change accounting", () => {
    expect(summary(snapshot("full"))).toEqual([
      ["Spendable balance", "2 DASH"],
      ["External received", "0 DASH"],
      ["External sent outputs", "0 DASH"],
      ["Self / change outputs", "2 DASH"],
      ["Pool actions scanned", "1"],
      ["Recovered notes", "1"],
    ]);
    expect(exported(snapshot("full"))).toEqual({
      json: {
        externalReceivedCredits: "0",
        externalSentCredits: "0",
        selfChangeCredits: NOTE,
        visibleReceivedCredits: NOTE,
        visibleSentCredits: NOTE,
      },
      csv: ["0", "0", NOTE, NOTE, NOTE],
    });
  });

  it.each([
    ["incoming", "IVK", ["Received, may include change", "External received"]],
    ["outgoing", "OVK", ["Sent outputs, may include change", "External sent outputs"]],
  ] as const)(
    "show what the %s-only key sees, and its external and self/change totals as unavailable",
    (kind, key, [seen, external]) => {
      expect(summary(snapshot(kind))).toEqual([
        ["Spendable balance", `Unavailable with ${key}`],
        [seen, "2 DASH"],
        [external, `Unavailable with ${key}`],
        ["Self / change outputs", `Unavailable with ${key}`],
        ["Pool actions scanned", "1"],
        ["Recovered notes", "1"],
      ]);
      const incoming = kind === "incoming";
      expect(exported(snapshot(kind))).toEqual({
        json: {
          externalReceivedCredits: null,
          externalSentCredits: null,
          selfChangeCredits: null,
          visibleReceivedCredits: incoming ? NOTE : null,
          visibleSentCredits: incoming ? null : NOTE,
        },
        csv: [null, null, null, incoming ? NOTE : null, incoming ? null : NOTE],
      });
    },
  );
});
