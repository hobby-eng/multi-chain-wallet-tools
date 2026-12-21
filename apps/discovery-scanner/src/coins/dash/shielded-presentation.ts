import { ShieldedActivityState } from "@ckd/dash-network/shielded-activity-state.js";
import type { ShieldedActivity, ViewerKeyKind } from "@ckd/dash-network/types.js";
import { formatDashFromCredits } from "./util.js";

export function shieldedFindingPresentation(
  record: ShieldedActivity,
  complete: boolean,
  keyKind: ViewerKeyKind = "full",
): {
  balanceAtomic: bigint | null;
  balanceLabel: string;
  spendState: string;
} {
  if (record.incoming === undefined) {
    // A full key tries the incoming keys of both ZIP 32 scopes, so an output it sees only as sent
    // left the account. Once the scan is complete, the output adds a known zero to the balance,
    // which the overview and the candidate summary then count as known (AUD-042-FUN001).
    const knownZero = keyKind === "full" && complete;
    return {
      balanceAtomic: knownZero ? 0n : null,
      balanceLabel: knownZero
        ? "0 DASH · outgoing from this account"
        : "Current balance unavailable · outgoing view only",
      spendState: "Outgoing view only",
    };
  }
  const spendStatus = ShieldedActivityState.noteSpendStatus(record, complete, keyKind);
  if (spendStatus === "spent") {
    return {
      balanceAtomic: 0n,
      balanceLabel: "0 DASH · already spent",
      spendState: "Spent",
    };
  }
  if (spendStatus === "spendable") {
    return {
      balanceAtomic: record.incoming.value,
      balanceLabel: formatDashFromCredits(record.incoming.value),
      spendState: "Unspent",
    };
  }
  if (keyKind === "full" && !complete) {
    return {
      balanceAtomic: null,
      balanceLabel: "Current balance unavailable · scan incomplete",
      spendState: "Unknown · scan incomplete",
    };
  }
  return {
    balanceAtomic: null,
    balanceLabel: "Current balance unavailable · spend state unknown",
    spendState: "Unknown · FVK required",
  };
}
