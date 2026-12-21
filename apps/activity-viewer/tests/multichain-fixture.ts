// The Viewer's page with Bitcoin, EVM and account coins besides Dash, over test controls: the
// multi-chain tests' fixture. The network answers are the fakes in `network`, which a test sets,
// and the files the page saves go to `saved`, as a test module imports this one first.
import { expect, vi } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { accountCoin, accountStatesReader } from "@ckd/public-data-providers/account-coins.js";
import { evmNetwork } from "@ckd/public-data-providers/evm-networks.js";
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import { createAccountActivityAdapter } from "../src/activity-account.js";
import { createBitcoinActivityAdapter } from "../src/activity-bitcoin.js";
import { createEvmActivityAdapter } from "../src/activity-evm.js";
import { distinctViewerBatchInputs } from "../src/batch.js";
import { installExternalActivity } from "../src/external-activity.js";
import type { OrchardBoundaryFields } from "../src/orchard-boundary-client.js";
import { DomQueryFields } from "../src/query-fields.js";
import { createActivityViewerView } from "../src/view.js";

const downloads = vi.hoisted(() => ({ downloadBlob: vi.fn(), downloadText: vi.fn() }));
vi.mock("@ckd/export/download.js", () => downloads);
/** What the page saves: each export button's file reaches `downloadBlob`. */
export const saved = downloads;

/** The providers' answers of the coins besides Dash, which a test gives. */
export const network = {
  addressHistory: vi.fn(),
  utxoAddresses: vi.fn(),
  evmAccounts: vi.fn(),
  accountStates: vi.fn(),
};

export class Control extends EventTarget {
  readonly attributes = new Map<string, string>();
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  value = "";
  disabled = false;
  hidden = false;
  textContent = "";
  className = "";
  lastChild = { textContent: "" };
  previousElementSibling = { textContent: "" };
  options = [{ textContent: "" }, { textContent: "" }];
  classList = { toggle: vi.fn(), add: vi.fn(), remove: vi.fn() };
  append = vi.fn();
  replaceChildren = vi.fn();
  click(): void {
    if (!this.disabled) this.dispatchEvent(new Event("click"));
  }
}

/**
 * The view's boundary fields over this suite's page controls. It types public addresses only, so
 * every value is public and no Orchard key is prepared or scanned; the boundary's own routing is
 * tested over the loopback (orchard-boundary-loopback.ts).
 */
export function pageFields(single: Control, batch: Control): OrchardBoundaryFields {
  const fields = new DomQueryFields(
    single as unknown as HTMLInputElement,
    batch as unknown as HTMLTextAreaElement,
  );
  const publicValue = (value: string) =>
    value.trim() === "" ? null : { kind: "public" as const, value };
  return Object.assign(fields, {
    singleSummary: () =>
      single.value.trim() === "" ? null : { kind: "public" as const, lookup: null },
    batchSummary: () => ({
      lines: distinctViewerBatchInputs(batch.value).length,
      orchard: false,
    }),
    settle: async () => {},
    onSubmit: () => {},
    setQueryMode: () => {},
    setConcealed: () => {},
    selectDashType: () => {},
    cancel: () => {},
    release: () => {},
    selfTest: async () => ({ passed: true, checks: [], message: "" }),
    prepare: async (_network: string, _mode: string, scope: "single" | "batch") => ({
      prepared: [],
      refused: [],
      single: scope === "single" ? publicValue(single.value) : null,
      batch:
        scope === "batch"
          ? distinctViewerBatchInputs(batch.value).map(({ id, line, value }) => ({
              kind: "public" as const,
              value,
              id,
              line,
            }))
          : [],
    }),
    scanSingle: async () => {},
    scanBatch: async () => ({ complete: true, snapshots: [] }),
  }) as unknown as OrchardBoundaryFields;
}

/**
 * The page with Bitcoin, EVM and account coins besides Dash. `dashWipe` stands for the Dash queries'
 * Clear: registered first and handed over as the controller does (controller.ts), so that one
 * registry runs it and the external lookups' wipe as Clear all does.
 */
export function fixture(
  batchMode = false,
  boundary?: OrchardBoundaryFields,
  dashWipe?: () => void,
) {
  const controls = new Map<string, Control>();
  const element = (id: string): Control => {
    if (!controls.has(id)) controls.set(id, new Control());
    return controls.get(id)!;
  };
  const document = {
    getElementById: element,
    querySelector: (selector: string) =>
      selector === '[data-query-mode="batch"].active'
        ? batchMode
          ? element("batch-active")
          : null
        : element(selector.replace(/^#/u, "")),
    querySelectorAll: (selector: string) => [element(selector)],
    body: element("body"),
    createElement: () => new Control(),
    dispatchEvent: () => true,
  } as unknown as Document;
  element("viewer-coin").value = "bitcoin";
  element("viewer-network").value = "mainnet";
  // The page's own default of "Inputs queried at once".
  element("viewer-batch-concurrency").value = "2";
  const view = createActivityViewerView(
    document,
    { fingerprint: "test" } as Parameters<typeof createActivityViewerView>[1],
    boundary ?? pageFields(element("full-viewing-key"), element("viewer-batch-input")),
  );
  if (dashWipe !== undefined)
    WipeRegistry.of(document).register(document, () => {
      if (!view.clearHandedOver()) dashWipe();
    });
  installExternalActivity(document, view, [
    createBitcoinActivityAdapter({
      addressHistory: network.addressHistory,
      utxoAddresses: network.utxoAddresses,
    }),
    createEvmActivityAdapter(
      evmNetwork("ethereum"),
      { accounts: network.evmAccounts },
      { addressHistory: network.addressHistory },
    ),
    createEvmActivityAdapter(evmNetwork("gnosis"), { accounts: network.evmAccounts }),
    ...["solana", "stellar", "near", "tron", "hedera", "ton"].map((id) =>
      createAccountActivityAdapter(accountStatesReader(accountCoin(id)), {
        states: network.accountStates,
      }),
    ),
  ]);
  view.setRunning(false, true, "core");
  return { element, view, document };
}

/**
 * The summaries the page's lookups rendered, each as its cards: the calls that filled the summary,
 * without those that emptied it when a query's results were retired.
 */
export function renderedSummaries(element: (id: string) => Control): Control[][] {
  return element("viewer-summary").replaceChildren.mock.calls.filter(
    (cards: unknown[]) => cards.length > 0,
  ) as Control[][];
}

/** The text of the file the export button of `format` saves; a workbook as its XML parts. */
export async function exportedText(
  element: (id: string) => Control,
  format: "csv" | "xlsx" | "json",
): Promise<string> {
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

/** One turn of the event loop: every microtask queued so far has run. */
export async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}
