import { afterEach, describe, expect, it, vi } from "vitest";
import { COIN_FAMILIES, getCoinAdapter } from "@ckd/coins/registry.js";
import { DeriverViewFixture } from "@ckd/test-support/deriver-view.js";
import type { RecoveryTestElement } from "./fake-recovery-page.js";
import {
  applySharedDerivationControls,
  readControls,
  type DerivationControls,
} from "../src/ui/inputs.js";

function controls(
  count: string,
  start = "0",
  includeChange = false,
  branch = "0",
): DerivationControls {
  return {
    network: { value: "mainnet" },
    account: { value: "0" },
    branchInput: { value: branch },
    branchSelect: { value: branch },
    includeChange: { checked: includeChange },
    includeCoinJoin: { checked: false },
    start: { value: start },
    count: { value: count },
  } as unknown as DerivationControls;
}

describe("user-visible derivation count", () => {
  it("accepts 10,000 results and leaves batching to the adapter orchestrator", () => {
    const input = readControls(getCoinAdapter("bitcoin-native-segwit"), controls("10000"));
    expect(input.count).toBe(10_000);
    expect(input.includeChange).toBe(false);
  });

  it("retains only protocol index-space bounds, not the former 50-result limit", () => {
    expect(() =>
      readControls(getCoinAdapter("bitcoin-native-segwit"), controls("2147483649")),
    ).toThrow(/1 to 2147483648/u);
    expect(() =>
      readControls(getCoinAdapter("bitcoin-native-segwit"), controls("2", "2147483647")),
    ).toThrow(/range exceeds/u);
  });

  it("exposes the optional change branch only for adapters that declare it", () => {
    const bitcoin = readControls(getCoinAdapter("bitcoin-taproot"), controls("20", "0", true));
    const dash = readControls(getCoinAdapter("dash-core"), controls("20", "0", true));
    const platform = readControls(getCoinAdapter("dash-platform"), controls("20", "0", true, "7"));
    const ethereum = readControls(getCoinAdapter("ethereum"), controls("20", "0", true, "1"));

    expect(bitcoin).toMatchObject({ branch: 0, includeChange: true });
    expect(dash).toMatchObject({ branch: 0, includeChange: true });
    expect(platform).toMatchObject({ branch: 0, includeChange: true });
    expect(getCoinAdapter("dash-platform").branchControl).toBeUndefined();
    expect(ethereum).toMatchObject({ branch: 1, includeChange: false });
  });
  it("reads a legacy account and keeps receive/change controls available", () => {
    const form = controls("3", "2", true);
    form.account.value = "7";
    const adapter = getCoinAdapter("dash-legacy-mobile");
    const input = readControls(adapter, form);
    expect(input).toMatchObject({ account: 7, start: 2, count: 3, includeChange: true });
    expect(adapter.pathPreview(input)).toBe("m/7'/0/2…4");
    expect(adapter.pathPreview({ ...input, branch: 1 })).toBe("m/7'/1/2…4");
  });
});

describe("shared controls across address profiles", () => {
  it("keeps the user-entered account and range while preserving the target profile branch", () => {
    const target = getCoinAdapter("bitcoin-taproot");
    const values = applySharedDerivationControls(
      target,
      { ...target.defaults, includeChange: false, includeCoinJoin: false },
      { network: "mainnet", account: 7, start: 900, count: 1000 },
    );

    expect(values).toMatchObject({ account: 7, start: 900, count: 1000 });
    expect(values.branch).toBe(target.defaults.branch);
  });

  it("clamps a remembered range to a target profile index limit", () => {
    const target = {
      ...getCoinAdapter("bitcoin-taproot"),
      limits: { accountMax: 3, startMax: 999 },
    };
    const values = applySharedDerivationControls(
      target,
      { ...target.defaults, includeChange: false, includeCoinJoin: false },
      { network: "mainnet", account: 7, start: 900, count: 1000 },
    );

    expect(values).toMatchObject({ account: 3, start: 900, count: 100 });
  });
});

it.each(["start", "account"] as const)(
  "refuses an empty %s instead of deriving index zero",
  (name) => {
    const form = controls("1");
    form[name].value = "";
    expect(() => readControls(getCoinAdapter("bitcoin-native-segwit"), form)).toThrow();
  },
);

it("does not repeat unknown network input in a derivation refusal", () => {
  const form = controls("1");
  form.network.value = "synthetic recovery phrase in the wrong field";
  expect(() => readControls(getCoinAdapter("bitcoin-native-segwit"), form)).toThrow(
    "Choose a supported derivation network.",
  );
});

describe("the standard derivation's number fields", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Whether `field` or a holder around it is hidden. */
  const hidden = (field: RecoveryTestElement): boolean => {
    for (let node: RecoveryTestElement | null = field; node !== null; node = node.parentElement)
      if (node.hidden) return true;
    return false;
  };

  it("are disabled exactly while hidden, under every variant (AUD-040-UI003)", () => {
    const { view, page } = new DeriverViewFixture();
    const c = view.controls as unknown as Record<string, RecoveryTestElement>;
    // The page's nesting: each field stands in the holder that its variant shows or hides.
    c.accountField!.append(c.accountLabel!, c.account!);
    c.branchField!.append(c.branchLabel!, c.branchInput!, c.branchSelect!);
    for (const name of ["start", "count"])
      page.add(`${name}-holder`, "div").append(c[`${name}Label`]!, c[name]!);
    const variants = COIN_FAMILIES.flatMap(({ adapters }) => adapters);
    for (const adapter of variants) {
      view.configureControls(adapter);
      for (const name of ["account", "branchInput", "start", "count"]) {
        const field = c[name]!;
        expect({ variant: adapter.id, name, disabled: field.disabled }).toEqual({
          variant: adapter.id,
          name,
          disabled: hidden(field),
        });
      }
    }
    // A variant that hides the branch input, and one that shows its own account field.
    expect(variants.some(({ branchControl }) => branchControl === undefined)).toBe(true);
    expect(variants.some(({ accountControl }) => accountControl !== false)).toBe(true);
  });
});
