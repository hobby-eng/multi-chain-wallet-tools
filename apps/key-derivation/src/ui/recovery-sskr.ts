// The Shamir shares (SSKR) panel: standard SSKR shares of a BIP39 phrase in groups, made and read
// by MnemoCode's WebAssembly (packages/recovery-backup/src/sskr.ts). Shares are written as Compact
// UR or Bytewords; Decode reads shares in any form MnemoCode reads, mixed.
import { RenderedSecrets } from "./secrets.js";
import { describeUnknownError, freeThrownValue } from "@ckd/core/error-handling.js";
import { SskrGroupPolicy } from "@ckd/recovery-backup/sskr-groups.js";
import {
  restoreSskrShares,
  splitSskrShares,
  SSKR_SHARE_FORMATS,
  type SskrShareFormat,
} from "@ckd/recovery-backup/sskr.js";
import {
  installSecretToggle,
  installMnemonicSourceDiagnostic,
  lines,
  installThresholdGroupEditor,
  renderRecoveredMnemonic,
  renderSensitiveShares,
  required,
  type RecoveryFeatureContext,
  installFieldImports,
  paragraph,
  QR_IMAGES_IMPORT,
} from "./recovery-workspace-shared.js";
import { PHRASE_ONLY_NOTE, type RecoveryFeature } from "./recovery-feature.js";
import { SectionOutput } from "./recovery-section-output.js";

function selectedFormat(selector: string): SskrShareFormat {
  const value = required<HTMLSelectElement>(selector).value;
  const format = SSKR_SHARE_FORMATS.find((candidate) => candidate === value);
  if (format === undefined) throw new Error("Select an SSKR encoding.");
  return format;
}
function displayFailure(cause: unknown, fallback: string): string {
  const message = describeUnknownError(cause, fallback);
  freeThrownValue(cause);
  return message;
}

function installSskr(context: RecoveryFeatureContext): void {
  const groupThreshold = required<HTMLInputElement>("#sskr-group-threshold");
  const parameters = SskrGroupPolicy.parameters();
  groupThreshold.min = String(parameters.minimum);
  groupThreshold.max = String(parameters.maximumGroups);
  const groupEditor = installThresholdGroupEditor("#sskr-groups", {
    initial: [{ threshold: 2, count: 3 }],
    minimumRows: 1,
    layout: "table",
    help: "Each group creates a separate set of shares. First satisfy Shares required inside a group; then satisfy Groups required with that many completed groups. With Groups required set to 1, any one completed group can restore the secret. A group needs at least 2 of its shares, unless it has only one.",
  });
  installSecretToggle("#toggle-sskr-source", "#sskr-source", "Show", "Hide", "recovery phrase");
  installMnemonicSourceDiagnostic(context, "sskr", "#sskr-source", "#toggle-sskr-source");
  installSecretToggle("#toggle-sskr-shares", "#sskr-shares", "Show", "Hide", "shares");
  installSecretToggle(
    "#toggle-sskr-created",
    "#sskr-create-result .share-secret",
    "Show shares",
    "Hide shares",
  );
  const created = required<HTMLElement>("#sskr-create-result");
  const creation = new SectionOutput(context.jobs, required("#sskr-create-panel"), created, {
    source: "sskr",
    toggle: required("#toggle-sskr-created"),
  });
  required<HTMLButtonElement>("#create-sskr").addEventListener("click", () => {
    const current = creation.begin();
    try {
      const shares = splitSskrShares(
        context.readMnemonic("sskr", "#sskr-source"),
        Number(groupThreshold.value),
        groupEditor.read(),
        selectedFormat("#sskr-create-encoding"),
      );
      renderSensitiveShares(created, shares, context.writeClipboard, [], [], current);
    } catch (e) {
      created.textContent = displayFailure(e, "SSKR creation failed.");
    }
  });
  const restored = required<HTMLElement>("#sskr-restore-result");
  new SectionOutput(context.jobs, required("#sskr-restore-panel"), restored);
  required<HTMLButtonElement>("#restore-sskr").addEventListener("click", () => {
    RenderedSecrets.replace(restored);
    try {
      const { phrase, warning } = restoreSskrShares(
        lines(required<HTMLTextAreaElement>("#sskr-shares").value),
      );
      renderRecoveredMnemonic(
        restored,
        phrase,
        context.writeClipboard,
        context.useMnemonicInDeriver,
        context.mnemonicToSeed,
      );
      if (warning !== undefined) restored.append(paragraph(warning, "warning-callout"));
    } catch (e) {
      RenderedSecrets.text(restored, displayFailure(e, "SSKR restoration failed."));
    }
  });
  installFieldImports(
    required<HTMLTextAreaElement>("#sskr-shares"),
    (message) => RenderedSecrets.text(restored, message),
    { qr: QR_IMAGES_IMPORT },
  );
}

export const recoveryFeature: RecoveryFeature = {
  phraseSlot: {
    target: "sskr",
    panelId: "sskr-panel",
    phraseField: "#sskr-source",
    linkedNote: PHRASE_ONLY_NOTE,
  },
  install: installSskr,
};
