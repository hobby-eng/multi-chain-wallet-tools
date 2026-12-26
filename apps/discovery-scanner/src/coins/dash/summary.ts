import { RECOVERY_SECTION_GROUPS } from "../../recovery-section-groups.js";
import { fundedMetric, INCOMPLETE_TOTAL } from "../../wallet-result.js";
import { CREDITS_PER_DUFF } from "@ckd/core/dash-units.js";
import type { RecoveryMetric, RecoverySection } from "../../types.js";
import { formatDashFromCredits, formatDashFromDuffs } from "./util.js";

function positiveBalance(section: RecoverySection | undefined): bigint {
  if (section?.state !== "complete" || section.balanceAvailable === false) return 0n;
  return section.findings.reduce(
    (sum, finding) =>
      sum +
      (finding.balanceAtomic !== null && finding.balanceAtomic > 0n ? finding.balanceAtomic : 0n),
    0n,
  );
}

/** Coin-owned overview keeps Dash unit conversion out of the generic renderer. */
export function summarizeDashSections(sections: readonly RecoverySection[]): RecoveryMetric[] {
  const coreIds = RECOVERY_SECTION_GROUPS.members("core");
  const coreResources = new Map<string, bigint | null>();
  const confirmedCore = new Set<string>();
  for (const section of sections.filter((section) => coreIds.includes(section.id))) {
    for (const finding of section.findings) {
      const key = finding.title;
      if (!coreResources.has(key)) coreResources.set(key, finding.balanceAtomic);
      else if (coreResources.get(key) !== finding.balanceAtomic) coreResources.set(key, null);
      if (section.state === "complete" && section.balanceAvailable !== false)
        confirmedCore.add(key);
    }
  }
  const coreConflict = [...coreResources.values()].some((value) => value === null);
  const coinjoin = positiveBalance(sections.find(({ id }) => id === "coinjoin"));
  const providerCollateral = positiveBalance(
    sections.find(({ id }) => id === "providerCollateral"),
  );
  const platform = positiveBalance(sections.find(({ id }) => id === "platform"));
  const identity = positiveBalance(sections.find(({ id }) => id === "identity"));
  const shielded = positiveBalance(sections.find(({ id }) => id === "shielded"));
  // Dash Platform consensus expresses transparent address, identity, and
  // Orchard note values in credits. One Core duff is exactly 1,000 credits;
  // `note.value().inner()` is therefore already in the same credit unit.
  // Independently pinned to dashpay/platform commit 1c128acaf92e68a147086f9b87810dae5cc21993:
  // rs-unified-sdk-jni/src/funding.rs documents 1 DASH = 1e11 credits, while
  // rs-platform-wallet/.../memo_roundtrip_tests.rs passes `value_credits`
  // directly to `NoteValue::from_raw` (the production builder does likewise).
  const coreChain = [...coreResources.values()].reduce<bigint>(
    (sum, value) => sum + (value !== null && value > 0n ? value : 0n),
    0n,
  );
  const totalCredits = coreChain * CREDITS_PER_DUFF + platform + identity + shielded;
  const unavailable = (ids?: readonly string[]): boolean =>
    (coreConflict && (ids === undefined || coreIds.every((id) => ids.includes(id)))) ||
    sections.some(
      (section) =>
        (!ids || ids.includes(section.id)) &&
        (section.state === "partial" ||
          section.state === "failed" ||
          section.balanceAvailable === false ||
          section.findings.some((finding) => finding.balanceAtomic === null)),
    );
  const fundedResources =
    [...confirmedCore].filter((key) => (coreResources.get(key) ?? 0n) > 0n).length +
    sections
      .filter(
        (section) =>
          !coreIds.includes(section.id) &&
          section.state === "complete" &&
          section.balanceAvailable !== false,
      )
      .reduce(
        (sum, section) =>
          sum + section.findings.filter(({ balanceAtomic }) => (balanceAtomic ?? 0n) > 0n).length,
        0,
      );
  // A component that was not asked for says nothing, least of all zero (AUD-047-UI001).
  const checked = (ids: readonly string[], metric: RecoveryMetric): RecoveryMetric[] =>
    sections.some(({ id, state }) => ids.includes(id) && state !== "skipped") ? [metric] : [];
  return [
    {
      label: "Total located value",
      value: unavailable() ? INCOMPLETE_TOTAL : formatDashFromCredits(totalCredits),
      tone: !unavailable() && totalCredits > 0n ? "positive" : "neutral",
    },
    fundedMetric(
      fundedResources,
      unavailable() ? "Confirmed funded resources" : "Funded resources",
    ),
    ...checked(coreIds, {
      label: "Core L1",
      value: unavailable(RECOVERY_SECTION_GROUPS.members("core"))
        ? "Unavailable"
        : formatDashFromDuffs(coreChain),
      tone:
        !unavailable(RECOVERY_SECTION_GROUPS.members("core")) && coreChain > 0n
          ? "positive"
          : "neutral",
    }),
    ...checked(["coinjoin"], {
      label: "Dash Mobile CoinJoin · DIP9",
      value: unavailable(["coinjoin"]) ? "Unavailable" : formatDashFromDuffs(coinjoin),
      tone: !unavailable(["coinjoin"]) && coinjoin > 0n ? "positive" : "neutral",
    }),
    ...checked(["providerCollateral"], {
      label: "Provider holdings",
      value: unavailable(["providerCollateral"])
        ? "Unavailable"
        : formatDashFromDuffs(providerCollateral),
      tone:
        !unavailable(["providerCollateral"]) && providerCollateral > 0n ? "positive" : "neutral",
    }),
    ...checked(["platform"], {
      label: "Platform addresses",
      value: unavailable(["platform"]) ? "Unavailable" : formatDashFromCredits(platform),
      tone: !unavailable(["platform"]) && platform > 0n ? "positive" : "neutral",
    }),
    ...checked(["identity"], {
      label: "Identity credits",
      value: unavailable(["identity"]) ? "Unavailable" : formatDashFromCredits(identity),
      tone: !unavailable(["identity"]) && identity > 0n ? "positive" : "neutral",
    }),
    ...checked(["shielded"], {
      label: "Shielded spendable",
      value: unavailable(["shielded"]) ? "Unavailable" : formatDashFromCredits(shielded),
      tone: !unavailable(["shielded"]) && shielded > 0n ? "positive" : "neutral",
    }),
  ];
}
