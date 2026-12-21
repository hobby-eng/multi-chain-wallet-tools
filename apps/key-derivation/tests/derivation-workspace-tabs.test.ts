import { describe, expect, it, vi } from "vitest";
import { CompleteIdPage } from "@ckd/test-support/complete-id-page.js";
import { COIN_FAMILIES, getCoinAdapter } from "@ckd/coins/registry.js";
import { DerivationWorkspaceTabs } from "../src/ui/derivation-workspace-tabs.js";
import type { KeyDerivationView } from "../src/ui/view.js";

/** The original wallet's Silent Payments option, tab and panel, nested as the page's template nests them. */
function workspace(adapterId: string, silentPaymentAvailable = true) {
  const page = new CompleteIdPage();
  const option = page.add("silent-payment-option");
  option.classList.add("field-heading-row");
  const label = page.add("silent-payment-label", "label", option);
  const checkbox = page.add("include-silent-payment", "input", label);
  const tab = page.add("silent-payment-tab", "button");
  const panel = page.add("silent-payment-panel");
  tab.hidden = panel.hidden = true;
  const panelFields = [
    page.add("silent-payment-network", "select", panel),
    page.add("silent-payment-account", "input", panel),
    page.add("silent-payment-labels", "input", panel),
  ];
  /** The standard derivation's number fields, which the open panel hides. */
  const standard = {
    account: page.add("account", "input"),
    branchInput: page.add("branch-input", "input"),
    start: page.add("start", "input"),
    count: page.add("count", "input"),
  };
  let adapter = getCoinAdapter(adapterId);
  const schedule = vi.fn();
  /** The main status line, as KeyDerivationView.showStatus and clearMessages keep it. */
  const messages = { status: "" };
  const tabs: DerivationWorkspaceTabs = new DerivationWorkspaceTabs({
    view: {
      document: page.asDocument(),
      controls: {
        includeCoinJoin: page.add("include-coinjoin", "input"),
        protocolTabs: page.add("protocol-tabs"),
        ...standard,
      },
      updatePathPreview: () => undefined,
      clearMessages: () => {
        messages.status = "";
      },
    } as unknown as KeyDerivationView,
    adapter: () => adapter,
    hasResults: () => false,
    silentPaymentAvailable,
    activate: (feature) => tabs.select(feature),
    schedule,
    placeDisclosure: () => undefined,
  });
  tabs.sync();
  /** Another variant is chosen, as the controller then synchronizes the workspace tabs. */
  const choose = (id: string) => {
    adapter = getCoinAdapter(id);
    tabs.sync();
  };
  const state = () => [
    option.hidden,
    checkbox.disabled,
    checkbox.checked,
    tab.hidden,
    panel.hidden,
  ];
  return { tabs, checkbox, tab, schedule, choose, state, messages, panelFields, standard };
}

describe("Silent Payments in the original wallet", () => {
  it("are offered for Bitcoin's variants and for no other coin's", () => {
    for (const family of COIN_FAMILIES)
      for (const adapter of family.adapters)
        expect(adapter.silentPayments === true, adapter.id).toBe(family.id === "bitcoin");
  });

  it("are offered while Bitcoin is chosen, and hidden with the tick kept under another coin", () => {
    const f = workspace("bitcoin-native-segwit");
    expect(f.state()).toEqual([false, false, false, true, true]);
    f.checkbox.checked = true;
    f.checkbox.dispatchEvent(new Event("change"));
    f.tab.click();
    expect(f.tabs.active).toBe("silent-payment");
    expect(f.state()).toEqual([false, false, true, false, false]);
    for (const other of ["ethereum", "solana", "cardano", "dash-core"]) {
      f.choose(other);
      expect(f.state(), other).toEqual([true, true, true, true, true]);
      expect(f.tabs.active, other).toBeNull();
      // A hidden tab cannot be chosen by a click that reaches it anyway.
      f.tab.click();
      expect(f.tabs.active, other).toBeNull();
    }
    // The open panel gave way once. The page itself closes it before a coin change (controller.ts);
    // the tabs give way on their own as well.
    expect(f.schedule).toHaveBeenCalledOnce();
    f.choose("bitcoin-taproot");
    expect(f.state()).toEqual([false, false, true, false, true]);
  });

  it("stay hidden and unticked in a build without them, even under Bitcoin", () => {
    const f = workspace("bitcoin-legacy", false);
    f.checkbox.checked = true;
    f.choose("bitcoin-legacy");
    expect(f.state()).toEqual([true, true, false, true, true]);
  });
});

describe("The main status line", () => {
  it("is cleared when the Silent Payments panel opens, not for CoinJoin or the main results (R68 L-3)", () => {
    const f = workspace("bitcoin-native-segwit");
    const skipped =
      "Automatic generation was skipped because this selection would derive 10,000 results. Click Derive manually, then confirm the large request.";
    for (const [feature, status] of [
      ["coinjoin", skipped],
      [null, skipped],
      ["silent-payment", ""],
    ] as const) {
      f.messages.status = skipped;
      f.tabs.select(feature);
      expect(f.messages.status, String(feature)).toBe(status);
    }
  });
});

describe("The fields that the open workspace hides", () => {
  it("leave the page's form while hidden and take part again when shown (AUD-040-UI003)", () => {
    const f = workspace("bitcoin-native-segwit");
    const disabled = () => ({
      panel: f.panelFields.map((field) => field.disabled),
      standard: [f.standard.account, f.standard.start, f.standard.count].map(
        (field) => field.disabled,
      ),
    });
    const closed = { panel: [true, true, true], standard: [false, false, false] };
    expect(disabled()).toEqual(closed);
    f.checkbox.checked = true;
    f.checkbox.dispatchEvent(new Event("change"));
    f.tab.click();
    expect(f.tabs.active).toBe("silent-payment");
    expect(disabled()).toEqual({ panel: [false, false, false], standard: [true, true, true] });
    f.tabs.select("coinjoin");
    expect(disabled()).toEqual(closed);
    f.tabs.select(null);
    expect(disabled()).toEqual(closed);
    // Bitcoin's variants have no branch to choose: their branch input stays out throughout.
    expect(f.standard.branchInput.disabled).toBe(true);
  });
});
