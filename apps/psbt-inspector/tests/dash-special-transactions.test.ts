import { describe, expect, it } from "vitest";
import { InspectorNetworkChoice } from "../src/network-choice.js";

// Dash Core v24.0.6, src/primitives/transaction.h: TRANSACTION_NORMAL = 0 to
// TRANSACTION_PROVIDER_UPDATE_SHARED_REGISTRAR = 12.
const DASH_CORE_TYPES: Readonly<Record<number, RegExp>> = {
  0: /^Classic transaction$/u,
  1: /\(ProRegTx\)$/u,
  2: /\(ProUpServTx\)$/u,
  3: /\(ProUpRegTx\)$/u,
  4: /\(ProUpRevTx\)$/u,
  5: /\(CbTx\)$/u,
  6: /\(QcTx\)$/u,
  7: /\(MnHfTx\)$/u,
  8: /^Asset lock/u,
  9: /^Asset unlock/u,
  10: /\(ProDisTx\)$/u,
  11: /\(ProUpShareTx\)$/u,
  12: /\(ProUpSharedRegTx\)$/u,
};

describe("a Dash special transaction is named by its type", () => {
  const dash = InspectorNetworkChoice.coin("dash");
  it("names every type Dash Core v24 defines", () => {
    for (const [type, name] of Object.entries(DASH_CORE_TYPES))
      expect(dash.specialTransactionName?.(Number(type))).toMatch(name);
  });

  it("names no type Dash Core does not define, and no coin without special transactions", () => {
    expect(dash.specialTransactionName?.(13)).toBeNull();
    for (const chain of ["bitcoin", "bitcoin-cash", "dogecoin", "litecoin"] as const)
      expect(InspectorNetworkChoice.coin(chain).specialTransactionName).toBeUndefined();
  });
});
