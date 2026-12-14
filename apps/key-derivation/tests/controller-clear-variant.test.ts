import { afterEach, describe, expect, it, vi } from "vitest";
import { clearAll } from "@ckd/test-support/clear-all.js";
import { ControllerTestControl as TestControl } from "@ckd/test-support/controller-events.js";
import { controllerHarness, settle } from "./controller-harness.js";

describe("Key Derivation coin after Clear and after leaving the page", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the chosen coin when the page is left and opens the default one on Clear", async () => {
    const bitcoin = { id: "bitcoin-bip44", label: "Bitcoin", variantLabel: "BIP44", defaults: {} };
    const dash = { id: "dash-bip44", label: "Dash", variantLabel: "BIP44", defaults: {} };
    const byFamily: Record<string, typeof bitcoin> = { bitcoin, dash };
    const adapters = [bitcoin, dash];
    const { controller, view } = controllerHarness({
      coinFamilies: [
        { id: "bitcoin", label: "Bitcoin", adapters: [bitcoin] },
        { id: "dash", label: "Dash", adapters: [dash] },
      ],
      getAdapterFamilyId: (adapter: { id: string }) =>
        adapter.id === "dash-bip44" ? "dash" : "bitcoin",
      getCoinAdapter: (id: string) => adapters.find((adapter) => adapter.id === id),
      getDefaultCoinAdapter: (family: string) => byFamily[family],
    });
    // The page-leave listener goes to the window, which the harness gives no dispatch.
    const windowEvents = new TestControl();
    (window as unknown as { addEventListener: TestControl["addEventListener"] }).addEventListener =
      windowEvents.addEventListener.bind(windowEvents);
    controller.start();
    (view.controls.coin as unknown as TestControl).value = "dash";
    view.controls.coin.dispatchEvent(new Event("change"));
    expect(vi.mocked(view.configureControls).mock.lastCall?.[0]).toBe(dash);

    // Leaving the page still wipes, and reconfigures the controls for the chosen coin.
    const configured = vi.mocked(view.configureControls).mock.calls.length;
    vi.mocked(view.clearMessages).mockClear();
    windowEvents.dispatchEvent(new Event("pagehide"));
    await settle();
    expect(view.clearMessages).toHaveBeenCalledOnce();
    expect(vi.mocked(view.configureControls).mock.calls.length).toBe(configured + 1);
    expect(vi.mocked(view.configureControls).mock.lastCall?.[0]).toBe(dash);

    clearAll(view.document);
    await settle();
    expect(vi.mocked(view.configureControls).mock.lastCall?.[0]).toBe(bitcoin);
  });
});
