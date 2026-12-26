import { SecretToggle } from "@ckd/ui/secret-toggle.js";
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import { nonEmptyLines } from "@ckd/core/text-lines.js";
import { downloadText } from "@ckd/export/download.js";
import { isRangedDescriptorKey, materializeDescriptorKey } from "@ckd/core/descriptor-key.js";
import { buildDashCoreImport, type DashCoreImportArtifacts } from "./dash-import.js";
import { PanelCopyButtons } from "./panel-copy-buttons.js";
import {
  buildPolicy,
  policyHex,
  type PolicyMode,
  type PolicyRequest,
  type PolicyThreshold,
} from "./policy.js";
import type { CustomMiniscriptContext } from "./custom-miniscript.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import { PolicyLock } from "./policy-lock.js";
import { calculatePhrasePreimage } from "./preimage.js";
import type { HashlockKind } from "./descriptor-fragments.js";
import { CONSENSUS_LIMITS } from "./consensus-limits.js";
import { required, selectedNetwork, syncNetworkChoice, typedWholeNumber } from "./ui-common.js";
import { defined } from "@ckd/core/defined.js";

/** One threshold row; a policy with a single branch shows its bare count. */
function thresholdText(thresholds: readonly PolicyThreshold[]): string {
  const [only] = thresholds;
  if (thresholds.length === 1 && only !== undefined) return `${only.required} of ${only.keys}`;
  return thresholds.map((item) => `${item.branch}: ${item.required} of ${item.keys}`).join("\n");
}

/**
 * Disables the options of `select` that `offered` refuses, and moves a refused selection to
 * `fallback`.
 */
function offerOnly(
  select: HTMLSelectElement,
  offered: (value: string) => boolean,
  fallback: string,
): void {
  for (const option of Array.from(select.options)) option.disabled = !offered(option.value);
  if (!offered(select.value)) select.value = fallback;
}

/**
 * Offers the selected coin's output forms and, where its consensus has them, relative locks
 * (inspector-coin.ts). A chain the page does not offer is left to the Build button's refusal.
 */
function offerCoinChoices(
  chain: string,
  wrapper: HTMLSelectElement,
  [lockKind, secondLockKind]: readonly [HTMLSelectElement, HTMLSelectElement],
): void {
  const coin = InspectorNetworkChoice.find(chain);
  if (coin === undefined) return;
  const wrappers: readonly string[] = coin.policyWrappers;
  offerOnly(wrapper, (value) => wrappers.includes(value), defined(wrappers[0]));
  wrapper.disabled = wrappers.length === 1;
  const lockOffered = (value: string): boolean =>
    coin.relativeLocks || !value.startsWith("relative");
  offerOnly(lockKind, lockOffered, "none");
  offerOnly(secondLockKind, lockOffered, "height");
}

/**
 * The multipath branch and wildcard index of staged ranged keys, as the menu and the field give
 * them: a branch other than 0 or 1, or an index that is not a whole number, is refused, never read
 * as 0 (AUD-036-API002). The index is read by the one rule for typed numbers (AUD-041-FUN004).
 */
function stagedPosition(
  branch: string,
  index: HTMLInputElement,
): { multipathChoice: 0 | 1; wildcardIndex: number } {
  if (branch !== "0" && branch !== "1")
    throw new Error("The multipath branch is not one the policy builder offers.");
  const wildcardIndex = typedWholeNumber(index, "Enter a wildcard index.");
  if (!Number.isSafeInteger(wildcardIndex) || wildcardIndex < 0)
    throw new Error("Enter the wildcard index as a whole number.");
  return { multipathChoice: branch === "1" ? 1 : 0, wildcardIndex };
}

/** A typed number of the policy form: a threshold or a lock value. */
type PolicyNumber = "required" | "lock" | "second-lock" | "recovery" | "emergency";

/** The presets with a recovery, backup, decayed or expanded threshold of their own. */
const LATER_THRESHOLD_MODES: readonly string[] = [
  "htlc",
  "delayed-recovery-multisig",
  "backup-committee",
  "escalating-recovery",
  "decaying-multisig",
  "expanding-multisig",
];

/**
 * The typed numbers that the policy of `mode` with a first lock of `lockKind` reads. The form shows
 * the fields of exactly these, and Build reads only these, refusing one left blank, so that a
 * number hidden by another preset is never read (AUD-041-FUN004).
 */
function policyNumbers(mode: string, lockKind: string): ReadonlySet<PolicyNumber> {
  if (mode === "custom-miniscript") return new Set();
  const numbers = new Set<PolicyNumber>(["required"]);
  if (lockKind !== "none") numbers.add("lock");
  if (mode === "escalating-recovery" || mode === "staged-recovery") numbers.add("second-lock");
  if (LATER_THRESHOLD_MODES.includes(mode)) numbers.add("recovery");
  if (mode === "escalating-recovery") numbers.add("emergency");
  return numbers;
}

// oxlint-disable-next-line max-lines-per-function -- one closure holds the page's DOM and state; it is split into modules after 0.2.0
export function installPolicyBuilderFeature(): void {
  let dashImportArtifacts: DashCoreImportArtifacts | null = null;
  const preimagePhrase = required<HTMLInputElement>("preimage-phrase");
  const togglePreimageVisibilityButton = required<HTMLButtonElement>("toggle-preimage-visibility");
  const calculatePreimageButton = required<HTMLButtonElement>("calculate-preimage");
  const clearPreimageButton = required<HTMLButtonElement>("clear-preimage");
  const usePreimageBuilderButton = required<HTMLButtonElement>("use-preimage-builder");
  const preimageError = required<HTMLDivElement>("preimage-error");
  const preimageResults = required<HTMLElement>("preimage-results");
  const preimageRaw = required<HTMLElement>("preimage-raw");
  const preimageNormalized = required<HTMLElement>("preimage-normalized");
  const preimageNormalization = required<HTMLElement>("preimage-normalization");
  const preimageSha256 = required<HTMLElement>("preimage-sha256");
  const preimageHash256 = required<HTMLElement>("preimage-hash256");
  const preimageRipemd160 = required<HTMLElement>("preimage-ripemd160");
  const preimageHash160 = required<HTMLElement>("preimage-hash160");
  const copyPreimageButton = required<HTMLButtonElement>("copy-preimage-normalized");
  /** The phrase's UTF-8 bytes and preimage, written to the page only while the phrase is shown. */
  let preimageSecrets: { readonly raw: string; readonly preimage: string } | undefined;
  let preimageRevealed = false;
  const builderChain = required<HTMLSelectElement>("builder-chain");
  const builderNetwork = required<HTMLSelectElement>("builder-network");
  const builderWrapper = required<HTMLSelectElement>("builder-wrapper");
  const builderKeyOrder = required<HTMLSelectElement>("builder-key-order");
  const policyMode = required<HTMLSelectElement>("policy-mode");
  const requiredSignatures = required<HTMLInputElement>("required-signatures");
  // Each threshold counts the keys of one CHECKMULTISIG script, which holds at most 20.
  for (const id of ["required-signatures", "recovery-required", "emergency-required"])
    required<HTMLInputElement>(id).max = String(CONSENSUS_LIMITS.maximumCheckMultisigKeys);
  const publicKeys = required<HTMLTextAreaElement>("public-keys");
  const publicKeysLabel = required<HTMLLabelElement>("public-keys-label");
  const lockKind = required<HTMLSelectElement>("lock-kind");
  const lockValueField = required<HTMLElement>("lock-value-field");
  const lockValue = required<HTMLInputElement>("lock-value");
  const timeUnitField = required<HTMLElement>("time-unit-field");
  const timeUnit = required<HTMLSelectElement>("time-unit");
  const recoveryKeyField = required<HTMLElement>("recovery-key-field");
  const recoveryPublicKey = required<HTMLTextAreaElement>("recovery-public-key");
  const recoveryRequiredField = required<HTMLElement>("recovery-required-field");
  const recoveryRequired = required<HTMLInputElement>("recovery-required");
  const secondLockField = required<HTMLElement>("second-lock-field");
  const secondLockKind = required<HTMLSelectElement>("second-lock-kind");
  const secondLockValue = required<HTMLInputElement>("second-lock-value");
  const secondLockValueLabel = required<HTMLLabelElement>("second-lock-value-label");
  const secondTimeUnit = required<HTMLSelectElement>("second-time-unit");
  const emergencyKeyField = required<HTMLElement>("emergency-key-field");
  const emergencyRequiredControl = required<HTMLElement>("emergency-required-control");
  const emergencyPublicKeys = required<HTMLTextAreaElement>("emergency-public-keys");
  const emergencyRequired = required<HTMLInputElement>("emergency-required");
  const htlcHashField = required<HTMLElement>("htlc-hash-field");
  const htlcHashKind = required<HTMLSelectElement>("htlc-hash-kind");
  const htlcHashDigest = required<HTMLInputElement>("htlc-hash-digest");
  const stagedDerivationField = required<HTMLElement>("staged-derivation-field");
  const stagedMultipathChoice = required<HTMLSelectElement>("staged-multipath-choice");
  const stagedWildcardIndex = required<HTMLInputElement>("staged-wildcard-index");
  const customMiniscriptField = document.querySelector<HTMLElement>("#custom-miniscript-field");
  const customMiniscriptContext = document.querySelector<HTMLSelectElement>(
    "#custom-miniscript-context",
  );
  const customMiniscript = document.querySelector<HTMLTextAreaElement>("#custom-miniscript");
  const presetPolicyFields = [...document.querySelectorAll<HTMLElement>(".preset-policy-field")];
  const buildButton = required<HTMLButtonElement>("build-policy");
  const builderCardinalityNote = required<HTMLElement>("builder-cardinality-note");
  const builderError = required<HTMLDivElement>("builder-error");
  const policyResults = required<HTMLElement>("policy-results");
  const policyAddress = required<HTMLElement>("policy-address");
  const policyThresholdRow = required<HTMLElement>("policy-threshold-row");
  const policyThreshold = required<HTMLElement>("policy-threshold");
  const policyRequirement = required<HTMLElement>("policy-requirement");
  const policyCompatibility = required<HTMLElement>("policy-compatibility");
  const policyDescriptor = required<HTMLElement>("policy-descriptor");
  const policyMiniscript = required<HTMLElement>("policy-miniscript");
  const policyMiniscriptAsm = required<HTMLElement>("policy-miniscript-asm");
  const policyMiniscriptAnalysis = required<HTMLElement>("policy-miniscript-analysis");
  const policyExpression = required<HTMLElement>("policy-expression");
  const redeemScript = required<HTMLElement>("redeem-script");
  const redeemScriptRow = required<HTMLElement>("redeem-script-row");
  const policyScriptPubKey = required<HTMLElement>("policy-script-pubkey");
  const dashImportRow = required<HTMLElement>("dash-import-row");
  const dashImportCommand = required<HTMLElement>("dash-import-command");
  const dashGuiRow = required<HTMLElement>("dash-gui-row");
  const dashGuiCommand = required<HTMLElement>("dash-gui-command");
  const dashDescriptorRow = required<HTMLElement>("dash-descriptor-row");
  const dashDescriptorCommand = required<HTMLElement>("dash-descriptor-command");
  const dashImportWarning = required<HTMLElement>("dash-import-warning");
  const dashRpcRow = required<HTMLElement>("dash-rpc-row");
  const dashRpcMethod = required<HTMLElement>("dash-rpc-method");
  const downloadDashJson = required<HTMLButtonElement>("download-dash-json");
  const preimageOutputs = [
    preimageRaw,
    preimageNormalized,
    preimageNormalization,
    preimageSha256,
    preimageHash256,
    preimageRipemd160,
    preimageHash160,
  ];
  const policyOutputs = [
    policyAddress,
    policyThreshold,
    policyRequirement,
    policyCompatibility,
    policyDescriptor,
    policyMiniscript,
    policyMiniscriptAsm,
    policyMiniscriptAnalysis,
    policyExpression,
    redeemScript,
    policyScriptPubKey,
    dashImportCommand,
    dashGuiCommand,
    dashDescriptorCommand,
    dashRpcMethod,
  ];
  // Every input the Build button reads; the custom Miniscript fields are absent from pages without
  // Bitcoin.
  const policyInputs = [
    builderChain,
    builderNetwork,
    builderWrapper,
    builderKeyOrder,
    policyMode,
    requiredSignatures,
    publicKeys,
    lockKind,
    lockValue,
    timeUnit,
    recoveryPublicKey,
    recoveryRequired,
    secondLockKind,
    secondLockValue,
    secondTimeUnit,
    emergencyPublicKeys,
    emergencyRequired,
    htlcHashKind,
    htlcHashDigest,
    stagedMultipathChoice,
    stagedWildcardIndex,
    customMiniscriptContext,
    customMiniscript,
  ];
  function syncBuilderControls(): void {
    const custom = policyMode.value === "custom-miniscript";
    if (custom && builderChain.value !== "bitcoin") {
      builderChain.value = "bitcoin";
      // The network menu and the coin's own help follow the forced coin as they follow a choice;
      // the listener comes back here with Bitcoin already selected.
      builderChain.dispatchEvent(new Event("change"));
    }
    builderChain.disabled = custom;
    offerCoinChoices(builderChain.value, builderWrapper, [lockKind, secondLockKind]);
    const primaryCount = nonEmptyLines(publicKeys.value).length;
    const musig2 = !custom && builderWrapper.value === "p2tr-musig2";
    if (musig2) {
      policyMode.value = "locked-multisig";
      lockKind.value = "none";
    }
    policyMode.disabled = musig2;
    lockKind.disabled = musig2;
    builderKeyOrder.disabled = musig2;
    // The order alone: which fragment holds the keys depends on the preset, and the result names it.
    const sortedOption = builderKeyOrder.querySelector<HTMLOptionElement>('option[value="bip67"]');
    const suppliedOption = builderKeyOrder.querySelector<HTMLOptionElement>(
      'option[value="supplied"]',
    );
    if (sortedOption !== null)
      sortedOption.textContent =
        builderWrapper.value === "p2tr"
          ? "Lexicographic x-only order"
          : builderWrapper.value === "p2tr-musig2"
            ? "BIP327 KeySort · required"
            : "BIP67 sorted order";
    if (suppliedOption !== null)
      suppliedOption.textContent =
        builderWrapper.value === "p2tr" ? "Supplied x-only order" : "Supplied order";
    if (musig2) builderKeyOrder.value = "bip67";
    presetPolicyFields.forEach((field) => {
      field.hidden = custom;
    });
    if (customMiniscriptField !== null) customMiniscriptField.hidden = !custom;
    const selectedMode = policyMode.value;
    const numbers = policyNumbers(selectedMode, lockKind.value);
    lockValueField.hidden = !numbers.has("lock");
    timeUnitField.hidden = lockKind.value !== "relative-time";
    recoveryKeyField.hidden = selectedMode === "locked-multisig";
    recoveryRequiredField.hidden = !numbers.has("recovery");
    secondLockField.hidden = !numbers.has("second-lock");
    emergencyKeyField.hidden =
      selectedMode !== "escalating-recovery" && selectedMode !== "staged-recovery";
    emergencyRequiredControl.hidden = !numbers.has("emergency");
    const stagedRecovery = selectedMode === "staged-recovery";
    requiredSignatures.disabled = stagedRecovery || musig2;
    if (stagedRecovery) requiredSignatures.value = "1";
    if (musig2) requiredSignatures.value = String(Math.max(1, primaryCount));
    publicKeysLabel.textContent = stagedRecovery
      ? "Primary compressed public key · exactly one"
      : musig2
        ? "MuSig2 participant compressed public keys · one per line, all must sign"
        : builderWrapper.value === "p2tr"
          ? "Compressed public keys · converted to x-only for Tapscript"
          : "Compressed public keys · one per line, in committed order";
    required<HTMLLabelElement>("emergency-public-keys-label").textContent =
      selectedMode === "staged-recovery"
        ? "Second delayed recovery compressed public key"
        : "Emergency compressed public keys · one per line";
    required<HTMLLabelElement>("emergency-required-label").textContent =
      selectedMode === "staged-recovery"
        ? "Second recovery required signatures"
        : "Emergency required signatures";
    htlcHashField.hidden = selectedMode !== "htlc";
    stagedDerivationField.hidden = selectedMode !== "staged-recovery";
    if (custom) {
      lockValueField.hidden = true;
      timeUnitField.hidden = true;
      recoveryKeyField.hidden = true;
      recoveryRequiredField.hidden = true;
      secondLockField.hidden = true;
      emergencyKeyField.hidden = true;
      htlcHashField.hidden = true;
      stagedDerivationField.hidden = true;
    }
    required<HTMLLabelElement>("recovery-public-key-label").textContent =
      selectedMode === "staged-recovery"
        ? "First delayed recovery compressed public key"
        : selectedMode === "htlc"
          ? "Timelocked fallback compressed public keys · one per line"
          : selectedMode === "delayed-recovery"
            ? "Recovery compressed public key"
            : selectedMode === "backup-committee"
              ? "Backup committee compressed public keys · one per line"
              : selectedMode === "expanding-multisig"
                ? "Additional expansion compressed public keys · one per line"
                : "Recovery compressed public keys · one per line";
    if (selectedMode === "decaying-multisig") recoveryKeyField.hidden = true;
    const labels: Record<string, string> = {
      height: "Absolute block height",
      time: "Unix locktime",
      "relative-blocks": "Delay in blocks",
      "relative-time": "Delay amount",
      none: "Lock value",
    };
    required<HTMLLabelElement>("lock-value-label").textContent =
      labels[lockKind.value] ?? "Lock value";
    secondLockValueLabel.textContent = `Second ${labels[secondLockKind.value]?.toLowerCase() ?? "lock value"}`;
    secondTimeUnit.hidden = secondLockKind.value !== "relative-time";
    const singleRecovery = selectedMode === "delayed-recovery" || stagedRecovery;
    const recoveryCount = nonEmptyLines(recoveryPublicKey.value).length;
    const emergencyCount = nonEmptyLines(emergencyPublicKeys.value).length;
    publicKeys.setCustomValidity(
      stagedRecovery && primaryCount > 1 ? "Staged recovery accepts exactly one primary key." : "",
    );
    recoveryPublicKey.setCustomValidity(
      singleRecovery && recoveryCount > 1 ? "This recovery branch accepts exactly one key." : "",
    );
    emergencyPublicKeys.setCustomValidity(
      stagedRecovery && emergencyCount > 1
        ? "Staged recovery accepts exactly one second recovery key."
        : "",
    );
    const tooManyKeys =
      (stagedRecovery && (primaryCount > 1 || emergencyCount > 1)) ||
      (singleRecovery && recoveryCount > 1);
    buildButton.disabled = tooManyKeys;
    builderCardinalityNote.textContent = musig2
      ? "MuSig2 creates one aggregate Taproot key and one cooperative Schnorr signature. Every listed participant must sign; this is N-of-N and has no Tapscript fallback."
      : stagedRecovery
        ? "Staged recovery is fixed to three 1-of-1 branches: one primary key, one first recovery key, and one second recovery key. Additional key lines are not accepted."
        : selectedMode === "delayed-recovery"
          ? "The delayed recovery branch accepts exactly one recovery key; the immediate primary branch may remain M-of-N."
          : selectedMode === "decaying-multisig"
            ? "Both branches use the same primary key set; only the required signature count decreases after the lock."
            : "Thresholds are validated against the number of keys supplied for each branch.";
  }

  // Commitments and Use in HTLC belong to the phrase they were calculated from: an edit retires
  // them, so the builder never imports the digest of a replaced phrase (R62 M-2).
  function retirePreimage(): void {
    preimageSecrets = undefined;
    for (const output of preimageOutputs) output.textContent = "";
    presentPreimageSecrets();
    preimageResults.hidden = true;
    preimageError.hidden = true;
    usePreimageBuilderButton.hidden = true;
  }

  // A shown address, descriptor or export belongs to the inputs now shown: an edit of any of them
  // retires it until Build runs again, as the Script decoder does (R62 M-1).
  function retirePolicyResult(): void {
    policyResults.hidden = true;
    builderError.hidden = true;
    builderError.textContent = "";
    dashImportArtifacts = null;
    for (const output of policyOutputs) output.textContent = "";
  }

  function showBuilderError(message: string): void {
    builderError.textContent = message;
    builderError.hidden = false;
  }

  /**
   * The UTF-8 bytes spell the phrase out and the preimage is the hashlock's secret: while the
   * phrase is masked their fields say "Hidden" and the preimage's Copy is off, so that neither
   * selection, native copy nor assistive technology reaches them (AUD-035-SEC002).
   */
  function presentPreimageSecrets(): void {
    const shown = preimageRevealed ? preimageSecrets : undefined;
    for (const [output, value] of [
      [preimageRaw, shown?.raw],
      [preimageNormalized, shown?.preimage],
    ] as const) {
      output.textContent = value ?? (preimageSecrets === undefined ? "" : "Hidden");
      output.setAttribute("aria-hidden", String(value === undefined));
    }
    copyPreimageButton.disabled = shown === undefined;
  }

  function calculatePreimage(): void {
    retirePreimage();
    try {
      const result = calculatePhrasePreimage(preimagePhrase.value);
      preimageSecrets = {
        raw: `${result.rawByteLength} bytes · ${result.rawUtf8Hex}`,
        preimage: result.preimageHex,
      };
      presentPreimageSecrets();
      preimageNormalization.textContent = result.normalization;
      preimageSha256.textContent = result.commitments.sha256;
      preimageHash256.textContent = result.commitments.hash256;
      preimageRipemd160.textContent = result.commitments.ripemd160;
      preimageHash160.textContent = result.commitments.hash160;
      preimageResults.hidden = false;
      usePreimageBuilderButton.hidden = false;
    } catch (error) {
      preimageError.textContent = error instanceof Error ? error.message : String(error);
      preimageError.hidden = false;
    }
  }

  function buildSelectedPolicy(): void {
    retirePolicyResult();
    try {
      const enteredKeys = nonEmptyLines(publicKeys.value);
      const enteredRecoveryKeys = nonEmptyLines(recoveryPublicKey.value);
      const enteredEmergencyKeys = nonEmptyLines(emergencyPublicKeys.value);
      // A chain the page does not offer, such as the blank value of a select without that option,
      // is refused, not built as Bitcoin (R64 M-1).
      const chain = InspectorNetworkChoice.chain(builderChain.value);
      const network = selectedNetwork(builderNetwork, chain);
      const stagedRanged =
        policyMode.value === "staged-recovery" &&
        [...enteredKeys, ...enteredRecoveryKeys, ...enteredEmergencyKeys].some(
          isRangedDescriptorKey,
        );
      const { multipathChoice, wildcardIndex } = stagedRanged
        ? stagedPosition(stagedMultipathChoice.value, stagedWildcardIndex)
        : { multipathChoice: 0 as const, wildcardIndex: 0 };
      // The numbers the selected policy reads, each exactly, a blank refused in its own words;
      // the hidden ones stay unread (AUD-041-FUN004).
      const numbers = policyNumbers(policyMode.value, lockKind.value);
      const typed = (name: PolicyNumber, input: HTMLInputElement, blank: string): number =>
        numbers.has(name) ? typedWholeNumber(input, blank) : Number.NaN;
      const lockSeconds = (
        name: "lock" | "second-lock",
        [kind, input, unit]: readonly [HTMLSelectElement, HTMLInputElement, HTMLSelectElement],
        blank: string,
      ): number =>
        numbers.has(name)
          ? PolicyLock.normalizeInputValue(kind.value, typedWholeNumber(input, blank), unit.value)
          : Number.NaN;
      const materialize = (value: string): string =>
        materializeDescriptorKey(value, network, multipathChoice, wildcardIndex);
      const keys = stagedRanged ? enteredKeys.map(materialize) : enteredKeys;
      const recoveryKeys = stagedRanged
        ? enteredRecoveryKeys.map(materialize)
        : enteredRecoveryKeys;
      const emergencyKeys = stagedRanged
        ? enteredEmergencyKeys.map(materialize)
        : enteredEmergencyKeys;
      const stagedDescriptorKeys = stagedRanged
        ? {
            primary: enteredKeys[0] ?? "",
            recovery: enteredRecoveryKeys[0] ?? "",
            emergency: enteredEmergencyKeys[0] ?? "",
            multipathChoice,
            wildcardIndex,
          }
        : null;
      const policy = buildPolicy({
        chain,
        network,
        required: typed("required", requiredSignatures, "Enter how many signatures are required."),
        publicKeys: keys,
        // The menus' values as they are: buildPolicy refuses one it does not offer instead of
        // building another policy (AUD-036-API002).
        keyOrder: builderKeyOrder.value as "supplied" | "bip67",
        lockKind: PolicyLock.kind(lockKind.value),
        lockValue: lockSeconds("lock", [lockKind, lockValue, timeUnit], "Enter the lock value."),
        // A custom Miniscript's output is the one its context names; the wrapper menu is hidden then.
        bitcoinWrapper:
          policyMode.value === "custom-miniscript"
            ? customMiniscriptContext?.value === "tapscript"
              ? "p2tr"
              : "p2wsh"
            : (builderWrapper.value as PolicyRequest["bitcoinWrapper"]),
        mode: policyMode.value as PolicyMode,
        recoveryPublicKey: recoveryKeys[0] ?? "",
        recoveryPublicKeys: recoveryKeys,
        recoveryRequired: typed(
          "recovery",
          recoveryRequired,
          "Enter how many recovery signatures are required.",
        ),
        secondLockKind: PolicyLock.kind(secondLockKind.value),
        secondLockValue: lockSeconds(
          "second-lock",
          [secondLockKind, secondLockValue, secondTimeUnit],
          "Enter the second lock value.",
        ),
        emergencyPublicKeys: emergencyKeys,
        emergencyRequired: typed(
          "emergency",
          emergencyRequired,
          "Enter how many emergency signatures are required.",
        ),
        hashKind: htlcHashKind.value as HashlockKind,
        hashDigest: htlcHashDigest.value,
        customMiniscript: customMiniscript?.value ?? "",
        customContext: (customMiniscriptContext?.value ?? "p2wsh") as CustomMiniscriptContext,
        ...(stagedDescriptorKeys === null ? {} : { stagedDescriptorKeys }),
      });
      const hex = policyHex(policy);
      policyAddress.textContent = policy.address;
      policyThresholdRow.hidden = policy.thresholds.length === 0;
      policyThreshold.textContent = thresholdText(policy.thresholds);
      policyRequirement.textContent = policy.spendingRequirement;
      policyCompatibility.textContent = policy.compatibility;
      policyDescriptor.textContent = policy.descriptor;
      policyMiniscript.textContent = policy.miniscript;
      policyMiniscriptAsm.textContent = policy.miniscriptAsm;
      policyMiniscriptAnalysis.textContent = policy.miniscriptAnalysis;
      policyExpression.textContent = policy.policyExpression;
      redeemScript.textContent = hex.redeemScript;
      // A MuSig2 key-path output has no script: its row goes with its Copy, which would copy
      // nothing, and the Copy is disabled as well as hidden (AUD-041-UI010).
      redeemScriptRow.hidden = hex.redeemScript === "";
      const redeemCopy = redeemScriptRow.querySelector("button");
      if (redeemCopy !== null) redeemCopy.disabled = redeemScriptRow.hidden;
      policyScriptPubKey.textContent = hex.scriptPubKey;
      const dashCore = InspectorNetworkChoice.coin(chain).multisigImport === "dash-core";
      dashImportRow.hidden = !dashCore;
      dashImportArtifacts = dashCore
        ? buildDashCoreImport(policy.address, hex.redeemScript, policy.descriptor, network)
        : null;
      dashGuiRow.hidden = !dashCore || dashImportArtifacts?.fullPolicyGuiCommand === null;
      dashDescriptorRow.hidden = !dashCore;
      // The RPC JSON exists for every Dash output, the raw() ones included (AUD-034-UI005).
      dashRpcRow.hidden = !dashCore;
      dashImportWarning.hidden = !dashCore;
      dashImportCommand.textContent = dashImportArtifacts?.legacyCommand ?? "";
      dashGuiCommand.textContent = dashImportArtifacts?.fullPolicyGuiCommand ?? "";
      dashDescriptorCommand.textContent = dashImportArtifacts?.addressFallbackGuiCommand ?? "";
      dashRpcMethod.textContent = dashImportArtifacts?.rpcMethod ?? "";
      policyResults.hidden = false;
    } catch (error) {
      showBuilderError(error instanceof Error ? error.message : String(error));
    }
  }

  calculatePreimageButton.addEventListener("click", calculatePreimage);
  // The UTF-8 bytes and the 32-byte preimage spell the phrase out, so they are blurred while the
  // phrase is masked and revealed with it; print blurs them always (R63 L-5).
  const preimageToggle = new SecretToggle(
    togglePreimageVisibilityButton,
    { subject: "phrase", short: true },
    (visible) => {
      preimagePhrase.type = visible ? "text" : "password";
      preimageResults.classList.toggle("revealed", visible);
      preimageRevealed = visible;
      presentPreimageSecrets();
    },
  );

  togglePreimageVisibilityButton.addEventListener("click", () => preimageToggle.toggle());
  // As the BIP38 tab does: the phrase is masked again when the page loses focus or is hidden.
  window.addEventListener("blur", () => preimageToggle.conceal());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") preimageToggle.conceal();
  });
  const clearPreimage = (): void => {
    preimagePhrase.value = "";
    preimageToggle.conceal();
    retirePreimage();
  };
  clearPreimageButton.addEventListener("click", clearPreimage);
  // Leaving the page wipes the phrase and its results, as the BIP38 tab does, so that a page the
  // browser keeps in its back-forward cache comes back empty (AUD-035-SEC003).
  window.addEventListener("pagehide", clearPreimage);
  preimagePhrase.addEventListener("input", retirePreimage);
  // The tab's Clear and Clear all (ClearButtons) put every field back as the page writes it, which
  // retires the result through the fields' own events; then the calculator and the result go as
  // their own Clear leaves them.
  WipeRegistry.of(document).register(preimageResults, () => {
    clearPreimage();
    retirePolicyResult();
    syncBuilderControls();
  });
  usePreimageBuilderButton.addEventListener("click", () => {
    // MuSig2 has no script, and the controls would turn the HTLC back into its multisig
    // (AUD-046-UI001).
    preimageError.hidden = builderWrapper.value !== "p2tr-musig2";
    if (!preimageError.hidden) {
      preimageError.textContent =
        "A MuSig2 output has no script to hold a hashlock. Select another address type above, then press Use in HTLC again.";
      return;
    }
    // The values written below raise no input events, so the old result is retired here.
    retirePolicyResult();
    htlcHashKind.value = "sha256";
    htlcHashDigest.value = preimageSha256.textContent ?? "";
    policyMode.value = "htlc";
    if (lockKind.value === "none") {
      lockKind.value = "relative-blocks";
      lockValue.value = "144";
    }
    syncBuilderControls();
    document.querySelector<HTMLButtonElement>('[data-mode="builder"]')?.click();
  });
  builderChain.addEventListener("change", syncBuilderControls);
  builderWrapper.addEventListener("change", syncBuilderControls);
  lockKind.addEventListener("change", syncBuilderControls);
  secondLockKind.addEventListener("change", syncBuilderControls);
  policyMode.addEventListener("change", syncBuilderControls);
  for (const keyField of [publicKeys, recoveryPublicKey, emergencyPublicKeys])
    keyField.addEventListener("input", syncBuilderControls);
  for (const input of policyInputs) {
    input?.addEventListener("input", retirePolicyResult);
    input?.addEventListener("change", retirePolicyResult);
  }
  buildButton.addEventListener("click", buildSelectedPolicy);
  builderChain.addEventListener("change", () => syncNetworkChoice(builderChain, builderNetwork));
  syncNetworkChoice(builderChain, builderNetwork);
  downloadDashJson.addEventListener("click", () => {
    if (dashImportArtifacts !== null)
      downloadText(dashImportArtifacts.rpcJson, "dash-core-import.json", "application/json");
  });
  const copyButtons = new PanelCopyButtons("builder-panel", showBuilderError);
  copyPreimageButton.addEventListener("click", () => {
    // Read again at the click: Hide, blur or a new phrase may have run since the button was drawn.
    const shown = preimageRevealed ? preimageSecrets : undefined;
    if (shown !== undefined) copyButtons.copy(copyPreimageButton, shown.preimage);
  });

  syncBuilderControls();
}
