// What a wallet's report says of what was, and was not, established.
import { describe, expect, it } from "vitest";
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
