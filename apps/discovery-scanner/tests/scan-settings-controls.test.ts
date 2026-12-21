// The settings that the page's custom path and Scan coverage controls give a seed scan: a setting
// the chosen scan leaves out keeps its value in its field and takes no part (AUD-042-UI001).
import { describe, expect, it } from "vitest";
import { BITCOIN_COIN } from "../src/coins/bitcoin/coin.js";
import { CustomPathControls } from "../src/custom-path-controls.js";
import { ScanCoverageControls } from "../src/scan-coverage-controls.js";
import { recoveryScanConfig } from "../src/seed-scan-input.js";
import { ALL_DISCOVERY_FEATURES } from "./all-discovery-features.js";

/** A stand-in for one of the page's controls: the state a reading touches, and inert methods. */
interface FakeControl {
  value: string;
  checked: boolean;
  hidden: boolean;
  disabled: boolean;
  dataset: Record<string, string>;
  parentElement: { hidden: boolean };
}

/** The page's controls, faked: each selector's control made on its first use, as the page has them. */
function fakePage() {
  const controls = new Map<string, FakeControl>();
  const control = (selector: string): FakeControl => {
    const known = controls.get(selector);
    if (known !== undefined) return known;
    const made = {
      value: "",
      checked: false,
      hidden: false,
      disabled: false,
      dataset: {},
      parentElement: { hidden: false },
      ownerDocument: { createElement: () => ({}) },
      addEventListener: () => {},
      replaceChildren: () => {},
    };
    controls.set(selector, made);
    return made;
  };
  // The DOM stands outside the program: the fakes give the controls what they read of it.
  const document = { querySelectorAll: () => [] } as unknown as Document;
  const required = control as unknown as <T extends HTMLElement>(selector: string) => T;
  return { document, required, control };
}

describe("the settings that the page's controls give a seed scan", () => {
  it("leaves a ticked custom path out of a scan whose coin offers none", () => {
    const page = fakePage();
    const customPath = new CustomPathControls(page.document, page.required, ALL_DISCOVERY_FEATURES);
    page.control("#scan-custom-path").checked = true;
    page.control("#custom-path-template").value = "m/44'/0'/0'/0";
    expect(customPath.read(undefined).scanCustomPath).toBe(false);
    // Back on Bitcoin the same template is read, and the scan refuses it by name.
    const bitcoin = customPath.read(BITCOIN_COIN.customPath);
    expect(bitcoin.scanCustomPath).toBe(true);
    expect(bitcoin.customPathTemplate).toBe("m/44'/0'/0'/0");
  });

  it("reads a minimum whose field the chosen coin's form hides as none", () => {
    const page = fakePage();
    const coverage = new ScanCoverageControls(page.document, page.required);
    for (const [selector, value] of [
      ["#core-receive-count", "20"],
      ["#core-change-count", ""],
      ["#identity-start-index", "0"],
      ["#identity-gap-limit", ""],
      ["#identity-scan-limit", "100"],
    ] as const)
      page.control(selector).value = value;
    // An EVM network's form shows no change minimum; Dash's Identity settings stay ticked.
    page.control("#core-change-count").parentElement.hidden = true;
    page.control("#scan-platform-identities").checked = true;
    const settings = coverage.settings(false);
    expect(settings).toMatchObject({
      coreReceiveCount: "20",
      coreChangeCount: "0",
      scanPlatformIdentities: false,
    });
    // The custom path's fields hold an invalid count, which an unticked custom path leaves out.
    const unticked = {
      network: "mainnet",
      account: "0",
      scanCustomPath: false,
      customPathTemplate: "",
      scanCustomRange: false,
      customPathRangeEnd: "",
      customPathFormat: "",
      customPathCount: "",
    };
    expect(recoveryScanConfig({ ...unticked, ...settings })).toMatchObject({
      coreReceiveCount: 20,
      coreChangeCount: 0,
      scanCustomPath: false,
      scanPlatformIdentities: false,
    });
    // With Dash chosen the Identity settings are read, and the cleared gap is refused by name.
    expect(() => recoveryScanConfig({ ...unticked, ...coverage.settings(true) })).toThrow(
      "Identity gap limit must be a whole number of at least 1.",
    );
  });
});
