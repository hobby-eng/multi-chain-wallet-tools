// What a query leaves on the page goes with it: its results and the batch's list of them, its export
// and its diagnostics, on a coin or network change, a new lookup and Clear all, so that no part of
// one query's outcome stays beside another's (AUD-042-API009, AUD-042-UI009, AUD-042-UI006).
import { afterEach, describe, expect, it, vi } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { PublicExportSession } from "@ckd/export/public-export-session.js";
import { emptyPublicHistory as emptyHistory } from "@ckd/public-data-providers/history.js";
import { clearAll } from "@ckd/test-support/clear-all.js";
import { createBitcoinActivityAdapter } from "../src/activity-bitcoin.js";
import { BatchResults } from "../src/batch-session.js";
import { installExternalActivity } from "../src/external-activity.js";
import { createPublicAddressActivityView } from "../src/public-address-view.js";
import { Control, fixture, network, settle } from "./multichain-fixture.js";

const saved = vi.hoisted(() => ({ downloadBlob: vi.fn(), downloadText: vi.fn() }));
vi.mock("@ckd/export/download.js", () => saved);
afterEach(() => vi.clearAllMocks());

// Public test addresses: Bitcoin's from BIP173's examples and a common P2PKH, Dash's a placeholder
// that no lookup reads, standing for the published Dash batch.
const BTC = ["1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA", "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4"];
const DASH_ADDRESS = "XdashFixtureAddressFromThePublishedBatch";
const DIAGNOSTICS = ["state", "mode", "source", "requests", "proof", "remote-time", "timing"];

type Element = (id: string) => Control;

function change(control: Control, value: string): void {
  control.value = value;
  control.dispatchEvent(new Event("change"));
}

function submit(element: Element): void {
  element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
}

/** A promise that the test resolves when the answers it holds may arrive. */
function held(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** Every Bitcoin lookup answers, once `gate` resolves, with a complete history from `source`. */
function bitcoinAnswers(gate: Promise<void> = Promise.resolve(), source = "Esplora fixture"): void {
  network.addressHistory.mockImplementation(async () => {
    await gate;
    return { ...emptyHistory("BTC", "satoshi", 8), status: "complete", source };
  });
  network.utxoAddresses.mockResolvedValue([{ balance: "1" }]);
}

/** The diagnostics panel's figures, by the suffix of their ids. */
function diagnostics(element: Element): Record<string, string> {
  return Object.fromEntries(DIAGNOSTICS.map((id) => [id, element(`diagnostic-${id}`).textContent]));
}

/** The text of the file the export button of `format` saves. */
async function exported(element: Element, format: "csv" | "xlsx" | "json"): Promise<string> {
  const before = saved.downloadBlob.mock.calls.length;
  element(`viewer-export-${format}`).click();
  await vi.waitFor(() => expect(saved.downloadBlob.mock.calls.length).toBe(before + 1));
  const blob = saved.downloadBlob.mock.calls.at(-1)![0] as Blob;
  if (format !== "xlsx") return blob.text();
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  return Object.values(files)
    .map((bytes) => strFromU8(bytes))
    .join("\n");
}

/** Publishes a Dash batch of one Core result, as a mixed Dash batch ends (batch-session.ts). */
function publishDashBatch(view: ReturnType<typeof fixture>["view"], element: Element) {
  const session = PublicExportSession.forHost(view);
  vi.spyOn(view, "renderCore").mockImplementation(() => {
    element("viewer-results").hidden = false;
  });
  const results = new BatchResults(view);
  results.addItem({ id: "query-1", line: 1, value: DASH_ADDRESS }, {
    mode: "core",
    network: "mainnet",
    snapshot: { address: DASH_ADDRESS },
  } as never);
  let published: unknown = null;
  results.publish("mixed", "mainnet", "Mixed batch", (state) => {
    published = state;
    session.replace(state);
    view.setExportAvailable(true);
  });
  return { session, published };
}

/** Expects nothing of an earlier query on the page: no results, no batch list, no export. */
function expectRetired(element: Element): void {
  expect(element("viewer-results").hidden).toBe(true);
  expect(element("viewer-batch-results").hidden).toBe(true);
  expect(element("viewer-batch-results").replaceChildren).toHaveBeenLastCalledWith();
  expect(element("viewer-export-actions").hidden).toBe(true);
  expect(element("diagnostic-state").textContent).toBe("Idle");
}

describe("a Dash batch's results after Bitcoin is selected", () => {
  it("are gone after the switch, Clear all and a delayed lookup, and no download holds them", async () => {
    const { element, view, document } = fixture(true);
    await settle();
    change(element("viewer-coin"), "dash");
    await settle();
    const { session, published } = publishDashBatch(view, element);
    expect(element("viewer-batch-results").hidden).toBe(false);
    change(element("viewer-coin"), "bitcoin");
    await settle();
    expectRetired(element);
    expect(session.contains(published)).toBe(false);
    clearAll(document);
    expectRetired(element);
    // A lookup whose answers come late shows only its own results, and never the batch list.
    const answers = held();
    bitcoinAnswers(answers.promise);
    element("viewer-batch-input").value = BTC.join("\n");
    submit(element);
    await vi.waitFor(() => expect(network.addressHistory).toHaveBeenCalled());
    expect(element("viewer-results").hidden).toBe(true);
    expect(element("viewer-batch-results").hidden).toBe(true);
    expect(element("viewer-export-actions").hidden).toBe(true);
    expect(element("diagnostic-state").textContent).toBe("Running");
    answers.resolve();
    await vi.waitFor(() => expect(element("viewer-results").hidden).toBe(false));
    expect(element("viewer-batch-results").hidden).toBe(true);
    expect(element("viewer-results-heading").textContent).toBe("Bitcoin address activity");
    for (const format of ["csv", "xlsx", "json"] as const) {
      const text = await exported(element, format);
      expect(text, format).not.toContain(DASH_ADDRESS);
      for (const address of BTC) expect(text, format).toContain(address);
    }
  });
});

describe("a Bitcoin result after the network changes", () => {
  it.each([false, true])(
    "is cleared with its export and diagnostics, both ways (batch: %s)",
    async (batchMode) => {
      const { element } = fixture(batchMode);
      await settle();
      bitcoinAnswers();
      if (batchMode) element("viewer-batch-input").value = BTC.join("\n");
      else element("full-viewing-key").value = BTC[0]!;
      submit(element);
      await vi.waitFor(() => expect(element("viewer-results").hidden).toBe(false));
      expect(element("viewer-export-actions").hidden).toBe(false);
      expect(element("diagnostic-state").textContent).toBe("Complete");
      for (const next of ["testnet", "mainnet"]) {
        element("viewer-summary").replaceChildren.mockClear();
        element("viewer-activity").replaceChildren.mockClear();
        change(element("viewer-network"), next);
        await settle();
        expectRetired(element);
        expect(element("viewer-summary").replaceChildren).toHaveBeenLastCalledWith();
        expect(element("viewer-activity").replaceChildren).toHaveBeenLastCalledWith();
        expect(element("diagnostic-mode").textContent).toBe(`bitcoin · ${next}`);
        element("viewer-export-json").click();
        await settle();
        expect(saved.downloadBlob).not.toHaveBeenCalled();
      }
    },
  );
});

describe("the diagnostics of a lookup of a coin besides Dash", () => {
  it("keep nothing of a Dash query and say what the lookup does not measure", async () => {
    const { element, view } = fixture();
    await settle();
    change(element("viewer-coin"), "dash");
    await settle();
    // A finished Dash lookup's diagnostics, as the Dash controller leaves them.
    view.startDiagnostics("core", "mainnet", "DashScan Core API · synchronization checked");
    view.setRequestCount(7);
    view.setDiagnosticProof("DashScan Core height 123");
    view.setDiagnosticRemoteTime(1_700_000_000_000);
    view.finishDiagnostics("Dash lookup finished.");
    change(element("viewer-coin"), "bitcoin");
    await settle();
    expect(diagnostics(element)).toEqual({
      state: "Idle",
      mode: "bitcoin · mainnet",
      source: "Not connected",
      requests: "0",
      proof: "—",
      "remote-time": "—",
      timing: "—",
    });
    network.addressHistory.mockRejectedValue(new Error("Synthetic provider failure."));
    network.utxoAddresses.mockResolvedValue([{ balance: "1" }]);
    element("full-viewing-key").value = BTC[0]!;
    submit(element);
    await vi.waitFor(() => expect(element("diagnostic-state").textContent).toBe("Stopped"));
    expect(diagnostics(element)).toMatchObject({
      mode: "bitcoin · mainnet",
      source: "—",
      requests: "Not measured",
      proof: "—",
      "remote-time": "—",
    });
    expect(diagnostics(element).timing).toMatch(/^total \d+ ms$/u);
    expect(element("diagnostic-detail").textContent).toContain("Synthetic provider failure.");
    bitcoinAnswers();
    submit(element);
    await vi.waitFor(() => expect(element("diagnostic-state").textContent).toBe("Complete"));
    expect(diagnostics(element)).toMatchObject({
      source: "Esplora fixture",
      requests: "Not measured",
      proof: "Confirmed history",
      "remote-time": "—",
    });
  });

  it("go from Idle through Running to Complete in a build without Dash, and Idle again on a network change", async () => {
    const controls = new Map<string, Control>();
    const element = (id: string): Control => {
      if (!controls.has(id)) controls.set(id, new Control());
      return controls.get(id)!;
    };
    const document = {
      getElementById: element,
      querySelector: (selector: string) =>
        selector === '[data-query-mode="batch"].active' ? null : element(selector.slice(1)),
      querySelectorAll: (selector: string) =>
        selector === "[data-query-mode]" ? [element(selector)] : [],
      addEventListener: () => {},
      body: element("body"),
      createElement: () => new Control(),
      dispatchEvent: () => true,
    } as unknown as Document;
    element("viewer-coin").value = "bitcoin";
    element("viewer-network").value = "mainnet";
    const host = createPublicAddressActivityView(document, { fingerprint: "test" } as never);
    installExternalActivity(document, host, [
      createBitcoinActivityAdapter({
        addressHistory: network.addressHistory,
        utxoAddresses: network.utxoAddresses,
      }),
    ]);
    await settle();
    expect(element("diagnostic-state").textContent).toBe("Idle");
    const answers = held();
    bitcoinAnswers(answers.promise);
    element("full-viewing-key").value = BTC[0]!;
    submit(element);
    await vi.waitFor(() => expect(element("diagnostic-state").textContent).toBe("Running"));
    expect(element("diagnostic-requests").textContent).toBe("Not measured");
    answers.resolve();
    await vi.waitFor(() => expect(element("diagnostic-state").textContent).toBe("Complete"));
    expect(element("diagnostic-source").textContent).toBe("Esplora fixture");
    expect(element("viewer-results").hidden).toBe(false);
    change(element("viewer-network"), "testnet");
    await settle();
    expect(element("viewer-results").hidden).toBe(true);
    expect(element("viewer-export-actions").hidden).toBe(true);
    expect(element("diagnostic-state").textContent).toBe("Idle");
  });
});
