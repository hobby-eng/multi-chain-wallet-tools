// A lookup takes its coin and network at submit, then waits for the fields' text (a round trip to
// the Orchard boundary in a build with Dash), while Coin and Network stay open. A change there ends
// the lookup: the page never shows one coin's results under another selection.
import { describe, expect, it, vi } from "vitest";
import { evmNetwork } from "@ckd/public-data-providers/evm-networks.js";
import { emptyPublicHistory as emptyHistory } from "@ckd/public-data-providers/history.js";
import { createBitcoinActivityAdapter } from "../src/activity-bitcoin.js";
import { createEvmActivityAdapter } from "../src/activity-evm.js";
import { distinctViewerBatchInputs } from "../src/batch.js";
import { installExternalActivity } from "../src/external-activity.js";
import { DomQueryFields } from "../src/query-fields.js";
import { createActivityViewerView } from "../src/view.js";
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";

describe("a lookup of a coin besides Dash", () => {
  const network = { addressHistory: vi.fn(), utxoAddresses: vi.fn(), evmAccounts: vi.fn() };
  class Control extends EventTarget {
    readonly attributes = new Map<string, string>();
    setAttribute(n: string, v: string): void {
      this.attributes.set(n, v);
    }
    getAttribute(n: string): string | null {
      return this.attributes.get(n) ?? null;
    }
    value = "";
    disabled = false;
    hidden = false;
    textContent = "";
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
  it("ends a lookup whose coin changed while its input was read", async () => {
    const controls = new Map<string, Control>();
    const element = (id: string): Control => {
      if (!controls.has(id)) controls.set(id, new Control());
      return controls.get(id)!;
    };
    const document = {
      getElementById: element,
      querySelector: (s: string) =>
        s === '[data-query-mode="batch"].active' ? null : element(s.replace(/^#/u, "")),
      querySelectorAll: (s: string) => [element(s)],
      body: element("body"),
      createElement: () => new Control(),
      dispatchEvent: () => true,
    } as unknown as Document;
    element("viewer-coin").value = "bitcoin";
    element("viewer-network").value = "mainnet";
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const single = element("full-viewing-key"),
      batch = element("viewer-batch-input");
    const fields = new DomQueryFields(
      single as unknown as HTMLInputElement,
      batch as unknown as HTMLTextAreaElement,
    );
    Object.assign(fields, {
      lookupText: async (_n: string, scope: string) => {
        await gate;
        return scope === "batch" ? batch.value : single.value;
      },
      singleSummary: () => ({ kind: "public", lookup: null }),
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
    });
    const view = createActivityViewerView(
      document,
      { fingerprint: "test" } as never,
      fields as never,
    );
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
    ]);
    view.setRunning(false, true, "core");
    await new Promise((r) => setTimeout(r, 0));
    network.addressHistory.mockResolvedValue({
      ...emptyHistory("BTC", "satoshi", 8),
      status: "complete",
    });
    network.utxoAddresses.mockResolvedValue([{ balance: "1" }]);
    single.value = "1BoatSLRHtKNngkdXEeobR76b53LETtpyT";
    element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
    await new Promise((r) => setTimeout(r, 0));
    // Coin and Network are still open while the input is read.
    expect(element("viewer-coin").disabled).toBe(false);
    // The person picks Ethereum while the input is being read.
    element("viewer-coin").value = "ethereum";
    element("viewer-coin").dispatchEvent(new Event("change"));
    await new Promise((r) => setTimeout(r, 0));
    release();
    await new Promise((r) => setTimeout(r, 10));
    expect(network.addressHistory).not.toHaveBeenCalled();
    expect(network.utxoAddresses).not.toHaveBeenCalled();
    expect(element("viewer-results").hidden).not.toBe(false);
    expect(element("viewer-coin").value).toBe("ethereum");
  });

  it.each([
    ["a refusal", () => Promise.reject(new Error("Invalid public address input."))],
    ["an empty input", () => Promise.resolve("")],
  ])(
    "shows nothing when the input read ends in %s after Clear, and runs the next lookup (AUD-035-API002)",
    async (_name, outcome) => {
      const controls = new Map<string, Control>();
      const element = (id: string): Control => {
        if (!controls.has(id)) controls.set(id, new Control());
        return controls.get(id)!;
      };
      const document = {
        getElementById: element,
        querySelector: (s: string) =>
          s === '[data-query-mode="batch"].active' ? null : element(s.replace(/^#/u, "")),
        querySelectorAll: (s: string) => [element(s)],
        body: element("body"),
        createElement: () => new Control(),
        dispatchEvent: () => true,
      } as unknown as Document;
      element("viewer-coin").value = "bitcoin";
      element("viewer-network").value = "mainnet";
      let release: () => void = () => {};
      let read: () => Promise<string> = () =>
        new Promise<string>((resolve) => {
          release = () => resolve("");
        });
      const single = element("full-viewing-key"),
        batch = element("viewer-batch-input");
      const fields = new DomQueryFields(
        single as unknown as HTMLInputElement,
        batch as unknown as HTMLTextAreaElement,
      );
      Object.assign(fields, {
        lookupText: () => read(),
        singleSummary: () => ({ kind: "public", lookup: null }),
        batchSummary: () => ({ lines: 0, orchard: false }),
        settle: async () => {},
        onSubmit: () => {},
        setQueryMode: () => {},
        setConcealed: () => {},
        selectDashType: () => {},
        cancel: () => {},
        release: () => {},
        selfTest: async () => ({ passed: true, checks: [], message: "" }),
      });
      const view = createActivityViewerView(
        document,
        { fingerprint: "test" } as never,
        fields as never,
      );
      installExternalActivity(document, view, [
        createBitcoinActivityAdapter({
          addressHistory: network.addressHistory,
          utxoAddresses: network.utxoAddresses,
        }),
      ]);
      view.setRunning(false, true, "core");
      await new Promise((r) => setTimeout(r, 0));
      // The read ends only after Clear, with `outcome`.
      read = () =>
        new Promise<string>((resolve, reject) => {
          release = () => void outcome().then(resolve, reject);
        });
      element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
      await new Promise((r) => setTimeout(r, 0));
      WipeRegistry.of(document).wipeAll();
      release();
      await new Promise((r) => setTimeout(r, 10));
      expect(element("viewer-error").hidden).toBe(true);
      expect(element("viewer-error").textContent).toBe("");

      // A newer lookup runs and shows its results.
      network.addressHistory.mockResolvedValue({
        ...emptyHistory("BTC", "satoshi", 8),
        status: "complete",
      });
      network.utxoAddresses.mockResolvedValue([{ balance: "1" }]);
      read = () => Promise.resolve("1BoatSLRHtKNngkdXEeobR76b53LETtpyT");
      element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
      await new Promise((r) => setTimeout(r, 10));
      expect(network.utxoAddresses).toHaveBeenCalled();
      expect(element("viewer-error").hidden).toBe(true);
    },
  );
});
