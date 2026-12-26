// What a wallet's report and its component tabs say of what was, and was not, established.
import { describe, expect, it } from "vitest";
import { summarizeDashSections } from "../src/coins/dash/summary.js";
import { groupSummary } from "../src/discovery-renderers.js";
import { emptyHistory } from "../src/history.js";
import type { RecoveryHistory, RecoverySection, RecoverySectionId } from "../src/types.js";
import { CANCELLED_SCAN, resultState } from "../src/wallet-result.js";

function section(
  id: RecoverySectionId,
  state: RecoverySection["state"],
  balances: readonly bigint[] = [],
  history?: RecoveryHistory["status"],
): RecoverySection {
  return {
    id,
    title: id,
    description: "fixture",
    state,
    metrics: [],
    findings: balances.map((balanceAtomic, index) => ({
      id: `${id}:${index}`,
      title: `${id}-${index}`,
      subtitle: "fixture",
      balanceAtomic,
      balanceLabel: String(balanceAtomic),
      fields: [],
      ...(history === undefined
        ? {}
        : { history: { ...emptyHistory("DASH", "duffs", 8), status: history } }),
    })),
    scanned: balances.length,
    source: "fixture",
    proof: "fixture",
  };
}

describe("a wallet's badge (AUD-047-UI006)", () => {
  const state = (sections: RecoverySection[], warnings: string[] = []) =>
    resultState({ sections, warnings });

  it("calls a scan complete with a history that was read, was bounded or does not exist", () => {
    for (const history of [undefined, "complete", "partial", "unsupported"] as const)
      expect(state([section("core", "complete", [1n], history)])).toEqual({
        label: "Scan complete",
        complete: true,
      });
  });

  it("tells a stopped and an unavailable history from complete balances", () => {
    expect(state([section("core", "complete", [1n], "unavailable")], [CANCELLED_SCAN])).toEqual({
      label: "Balances complete · history stopped",
      complete: false,
    });
    expect(state([section("core", "complete", [1n], "unavailable")])).toEqual({
      label: "Balances complete · history unavailable",
      complete: false,
    });
  });

  it.each(["partial", "failed"] as const)("puts a %s section before its history", (incomplete) => {
    expect(state([section("core", incomplete, [1n])], [CANCELLED_SCAN]).label).toBe(
      "Completed with warnings",
    );
  });
});

describe("the Dash overview (AUD-047-UI001)", () => {
  const labels = (sections: RecoverySection[]) =>
    summarizeDashSections(sections).map(({ label, value }) => `${label}: ${value}`);

  it("says nothing of a component that was skipped or is missing", () => {
    expect(
      labels([
        section("core", "complete", [100_000_000n]),
        section("platform", "skipped"),
        section("identity", "skipped"),
        section("shielded", "skipped"),
      ]),
    ).toEqual(["Total located value: 1 DASH", "Funded resources: 1", "Core L1: 1 DASH"]);
  });

  it("keeps zero for a component that was checked, and Unavailable for one that was not finished", () => {
    expect(
      labels([
        section("core", "complete"),
        section("platform", "failed"),
        section("identity", "partial"),
      ]),
    ).toEqual([
      "Total located value: Unavailable · incomplete balance coverage",
      "Confirmed funded resources: 0",
      "Core L1: 0 DASH",
      "Platform addresses: Unavailable",
      "Identity credits: Unavailable",
    ]);
  });
});

describe("the Orchard tab of a one-sided viewing key (AUD-047-UI002)", () => {
  const oneSided = (listed: number) => {
    const shielded = section("shielded", "complete", Array<bigint>(listed).fill(0n));
    return groupSummary([{ ...shielded, balanceAvailable: false }]).label;
  };
  it("counts what the key sees and claims no spendable count", () => {
    expect(oneSided(0)).toBe("0 listed · balance unknown");
    expect(oneSided(3)).toBe("3 listed · balance unknown");
    expect(groupSummary([section("shielded", "complete", [5n])]).label).toBe("1 funded");
  });
});
