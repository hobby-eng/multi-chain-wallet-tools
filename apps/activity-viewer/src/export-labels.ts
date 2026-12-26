// The labels a Dash lookup's exports name it by (AUD-042-API005). They read Dash's hash prefixes, so
// they live apart from export-common.ts, which the exports of the coins besides Dash share and
// which must hold no Dash module.
import { CORE_HASH_PREFIXES } from "@ckd/dash-network/core-hash-lookup-input.js";
import type { ActivitySnapshot } from "@ckd/dash-network/types.js";
import {
  isCoreHashState,
  type ViewerBatchExportItem,
  type ViewerSingleExportState,
} from "./export-model.js";

/**
 * The label an export names a lookup's query by: the address, the prefixed hash or the Identity
 * lookup it read, in full; an Orchard lookup by its key's capability alone.
 */
export function exportQueryLabel(state: ViewerSingleExportState): string {
  if (state.mode === "core" || state.mode === "platform") return state.snapshot.address;
  if (isCoreHashState(state))
    return `${CORE_HASH_PREFIXES[state.snapshot.lookup]}:${state.snapshot.hash}`;
  if (state.mode === "identity")
    return state.snapshot.resolvedDpnsName ?? state.snapshot.inputLabel;
  return `${state.snapshot.keyKind} viewing key`;
}

/**
 * The caption of an Orchard result: the number of its `line` in a batch (null for a single lookup)
 * and its key's capability, never the key.
 */
export function orchardCaption(line: number | null, keyKind: ActivitySnapshot["keyKind"]): string {
  return `${line === null ? "" : `${line} · `}ORCHARD · ${keyKind.toUpperCase()} viewing key`;
}

/**
 * The label a batch's exports name a result by (AUD-042-API005): its query's full label, as a
 * single lookup's export names it, or an Orchard key's numbered caption, since the number of its
 * line is all that tells two keys apart.
 */
export function exportItemLabel(item: ViewerBatchExportItem): string {
  return item.state.mode === "shielded"
    ? orchardCaption(item.line, item.state.snapshot.keyKind)
    : exportQueryLabel(item.state);
}
