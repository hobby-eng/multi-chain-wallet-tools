import { equalBytes } from "@ckd/core/bytes.js";
import { pair, type PsbtPair } from "./psbt-binary.js";
import type { PsbtChain, PsbtVerificationCheck, SuppliedUtxo } from "./psbt-types.js";
import { PsbtFieldRegistry } from "./psbt-field-registry.js";
import type { InspectorCoin } from "./inspector-coin.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import { scriptCommitmentDetail } from "./psbt-utxo.js";

type InputFields = ReturnType<PsbtFieldRegistry["interpreted"]>;

/**
 * Whether an input's supplied UTXO is bound to its prevout: only a previous transaction whose ID
 * and selected output were checked proves it. The verification matrix and the input's referenced
 * output card both read this one verdict (AUD-034-UI003).
 */
export function utxoBindingCheck(utxo: SuppliedUtxo | null): PsbtVerificationCheck {
  if (utxo === null)
    return {
      relationship: "UTXO binding",
      status: "not-verified",
      detail: "No UTXO record was supplied for this input.",
    };
  return utxo.binding === "non-witness"
    ? {
        relationship: "UTXO binding",
        status: "verified",
        detail: "The previous transaction ID and selected output were checked.",
      }
    : {
        relationship: "UTXO binding",
        status: "not-verified",
        detail:
          utxo.binding === "witness-only"
            ? "A witness UTXO was supplied, but this offline file cannot prove it matches the referenced blockchain output."
            : "A UTXO amount and script were supplied, but this offline file cannot prove they match the referenced blockchain output.",
      };
}

/**
 * The outputs of the previous transaction that this input does not spend but the page shows, when
 * one holds more than the coin's supply; null when none does. The spent output's own amount is
 * refused on reading (validateMoney).
 */
function impossibleSiblingAmounts(
  utxo: SuppliedUtxo | null,
  coin: InspectorCoin,
): PsbtVerificationCheck | null {
  const outputs = (utxo?.previousTransaction?.outputs ?? []).flatMap(({ value }, index) =>
    value > coin.maxMoney ? [index] : [],
  );
  return outputs.length === 0
    ? null
    : {
        relationship: "Other amounts of the previous transaction",
        status: "failed",
        detail: `Previous transaction output ${outputs.join(", ")} holds more than ${coin.name}'s MAX_MONEY. ${coin.node} accepts no such transaction, so this input cannot exist on its chain.`,
      };
}

export function inputVerification(
  rawMap: readonly PsbtPair[],
  utxo: SuppliedUtxo | null,
  chain: PsbtChain,
  commitmentFailure: string | null,
  mixedLockKinds: boolean,
): readonly PsbtVerificationCheck[] {
  const registry = new PsbtFieldRegistry(chain);
  const map = registry.interpreted(rawMap, "input");
  const coin = InspectorNetworkChoice.coin(chain);
  const checks: PsbtVerificationCheck[] = [
    {
      relationship: "PSBT framing and field schema",
      status: "verified",
      detail:
        "Canonical lengths, unique keys, known field encodings and the ranges of the amounts this transaction spends and pays passed.",
    },
  ];
  checks.push(utxoBindingCheck(utxo));
  const impossible = impossibleSiblingAmounts(utxo, coin);
  if (impossible !== null) checks.push(impossible);
  const hasScripts = pair(map, 0x04) !== undefined || pair(map, 0x05) !== undefined;
  checks.push(
    scriptCommitmentCheck(
      registry.defines("input", 0x05n),
      hasScripts,
      utxo,
      commitmentFailure,
      (anchor) => scriptCommitmentDetail(rawMap, anchor, chain),
    ),
  );
  // A format without the hash-preimage fields has none to check; every coin's format defines all
  // four (inputs 10 to 13) or none, so input 10 stands for them.
  if (registry.defines("input", 10n)) checks.push(preimageCheck(map));
  if (coin.psbt.musig) {
    const participantFields = map.filter(({ type }) => type === 0x1an).length;
    const referenceFields = map.filter(({ type }) => type === 0x1bn || type === 0x1cn).length;
    checks.push(
      participantFields > 0
        ? {
            relationship: "MuSig2 participant aggregation",
            status: "verified",
            detail: `${participantFields} participant list(s) matched BIP327 KeyAgg; linked nonce/signature participants were checked where lists were supplied.`,
          }
        : referenceFields > 0
          ? {
              relationship: "MuSig2 participant aggregation",
              status: "not-verified",
              detail:
                "Nonce or partial-signature metadata is present without a participant list for independent KeyAgg membership checks.",
            }
          : {
              relationship: "MuSig2 participant aggregation",
              status: "not-applicable",
              detail: "No MuSig2 fields were supplied.",
            },
    );
  }
  // A format without the Taproot leaf-script field (input 0x15) has no control block to check.
  if (registry.defines("input", 0x15n)) checks.push(taprootControlCheck(map));
  const signatures = map.filter(({ type }) => [2n, 19n, 20n, 28n].includes(type)).length;
  checks.push(
    signatures === 0
      ? {
          relationship: "Cryptographic signatures",
          status: "not-applicable",
          detail: "No signature fields were supplied.",
        }
      : {
          relationship: "Cryptographic signatures",
          status: "not-verified",
          detail: `${signatures} signature field(s) are structurally valid; this inspector does not calculate sighashes or verify signatures.`,
        },
  );
  if (coin.psbt.versions.includes(2)) checks.push(lockTimeCheck(map, mixedLockKinds));
  return checks;
}

/**
 * Whether the input's script metadata matches its supplied UTXO. A format without the witness
 * script (input 0x05), such as Dash's, Dogecoin's and Bitcoin Cash's, has a redeem script only.
 */
function scriptCommitmentCheck(
  witnessScripts: boolean,
  hasScripts: boolean,
  utxo: SuppliedUtxo | null,
  failure: string | null,
  detail: (utxo: SuppliedUtxo) => string,
): PsbtVerificationCheck {
  const relationship = witnessScripts
    ? "Redeem/witness script commitments"
    : "Redeem script commitment";
  if (failure !== null) return { relationship, status: "failed", detail: failure };
  if (!hasScripts)
    return {
      relationship,
      status: "not-applicable",
      detail: witnessScripts
        ? "No redeemScript or witnessScript metadata was supplied."
        : "No redeemScript metadata was supplied.",
    };
  if (utxo === null)
    return {
      relationship,
      status: "not-verified",
      detail: "Script metadata is present, but no supplied UTXO scriptPubKey anchors it.",
    };
  // Only what was compared: a generic sentence claimed a SHA256 and a nested witness program for
  // a legacy redeemScript too (AUD-037-FUN001).
  return { relationship, status: "verified", detail: detail(utxo) };
}

/** Whether every supplied hash preimage matches its hash. */
function preimageCheck(map: InputFields): PsbtVerificationCheck {
  const preimages = map.filter(({ type }) => type >= 10n && type <= 13n).length;
  return preimages === 0
    ? {
        relationship: "Hash preimages",
        status: "not-applicable",
        detail: "No hash-preimage fields were supplied.",
      }
    : {
        relationship: "Hash preimages",
        status: "verified",
        detail: `${preimages} supplied preimage commitment(s) matched.`,
      };
}

/** Whether every Taproot control block names the input's internal key. */
function taprootControlCheck(map: InputFields): PsbtVerificationCheck {
  const taprootInternal = pair(map, 0x17)?.value;
  const taprootLeaves = map.filter(({ type }) => type === 0x15n);
  const mismatchedControl =
    taprootInternal !== undefined &&
    taprootLeaves.some(({ keyData }) => !equalBytes(taprootInternal, keyData.slice(1, 33)));
  return mismatchedControl
    ? {
        relationship: "Taproot control-block internal key",
        status: "failed",
        detail:
          "A tapleaf control block contains a different internal key than PSBT_IN_TAP_INTERNAL_KEY.",
      }
    : taprootLeaves.length === 0
      ? {
          relationship: "Taproot control-block internal key",
          status: "not-applicable",
          detail: "No Taproot leaf/control-block metadata was supplied.",
        }
      : taprootInternal === undefined
        ? {
            relationship: "Taproot control-block internal key",
            status: "not-verified",
            detail: "Taproot leaves are present without PSBT_IN_TAP_INTERNAL_KEY for comparison.",
          }
        : {
            relationship: "Taproot control-block internal key",
            status: "verified",
            detail: `${taprootLeaves.length} control block(s) match PSBT_IN_TAP_INTERNAL_KEY.`,
          };
}

/** Whether the input's BIP370 locktime requirements can be met by one nLockTime. */
function lockTimeCheck(map: InputFields, mixedLockKinds: boolean): PsbtVerificationCheck {
  if (mixedLockKinds)
    return {
      relationship: "PSBT v2 locktime requirements",
      status: "failed",
      detail:
        "The PSBT contains both height-based and time-based requirements; one transaction nLockTime cannot satisfy both kinds.",
    };
  if (pair(map, 17) !== undefined || pair(map, 18) !== undefined)
    return {
      relationship: "PSBT v2 locktime requirements",
      status: "verified",
      detail:
        pair(map, 17) !== undefined && pair(map, 18) !== undefined
          ? "This input supplies alternative time and height requirements; the transaction-wide BIP370 calculation selects a compatible unit."
          : "Required locktime values are compatible with the transaction-wide BIP370 calculation.",
    };
  return {
    relationship: "PSBT v2 locktime requirements",
    status: "not-applicable",
    detail: "No required locktime field was supplied.",
  };
}
