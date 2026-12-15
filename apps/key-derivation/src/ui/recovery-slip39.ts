import { SHARE_QR_IMPORT } from "./recovery-share-qr-choice.js";
import { Slip39Create } from "./recovery-slip39-create.js";
import { Slip39Restore } from "./recovery-slip39-restore.js";
import {
  installSecretToggle,
  installMnemonicSourceDiagnostic,
  required,
  type RecoveryFeatureContext,
  installFieldImports,
} from "./recovery-workspace-shared.js";
import { PHRASE_ONLY_NOTE, type RecoveryFeature } from "./recovery-feature.js";
function installSlip39(context: RecoveryFeatureContext): void {
  installSecretToggle("#toggle-slip39-source", "#slip39-source-mnemonic", {
    subject: "recovery phrase",
    short: true,
  });
  installMnemonicSourceDiagnostic(
    context,
    "slip39",
    "#slip39-source-mnemonic",
    "#toggle-slip39-source",
  );
  installSecretToggle("#toggle-slip39-shares", "#slip39-shares", {
    subject: "shares",
    short: true,
  });
  installSecretToggle("#toggle-slip39-created", "#slip39-create-result .share-secret", {
    subject: "shares",
  });
  new Slip39Create(context);
  const restore = new Slip39Restore(context);
  // As in SSKR, Codex32 and Envelope: a refusal retires a restored phrase through its owner, and
  // here a pending "Restore anyway" with its warning (R65 L-3).
  installFieldImports(
    required<HTMLTextAreaElement>("#slip39-shares"),
    (message) => restore.say(message),
    { qr: SHARE_QR_IMPORT },
  );
}

export const recoveryFeature: RecoveryFeature = {
  phraseSlot: {
    target: "slip39",
    panelId: "slip39-panel",
    phraseField: "#slip39-source-mnemonic",
    linkedNote: PHRASE_ONLY_NOTE,
  },
  install: installSlip39,
};
