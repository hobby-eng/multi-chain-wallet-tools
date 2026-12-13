import { RenderedSecrets } from "./secrets.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import {
  decodeCompactSeedQr,
  decodeStandardSeedQr,
  encodeCompactSeedQr,
  encodeStandardSeedQr,
  isCompactSeedQr,
  isStandardSeedQr,
} from "@ckd/recovery-backup/seedqr.js";
import { createQrAction } from "@ckd/ui/payment-qr.js";
import { QrImageView } from "@ckd/ui/qr-image-view.js";
import {
  installFieldImports,
  installSecretToggle,
  installMnemonicSourceDiagnostic,
  renderRecoveredMnemonic,
  required,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";
import { PHRASE_ONLY_NOTE, type RecoveryFeature } from "./recovery-feature.js";
import { InputRevision } from "./recovery-input-revision.js";
import { SectionOutput } from "./recovery-section-output.js";
import { hiddenSeedQr } from "./recovery-seedqr-hidden-selection.js";
import { RecoverySecretToggle } from "./recovery-secret-toggle.js";

/** The error correction of an ordinary SeedQR, as SeedSigner makes one. */
const SEEDQR_ECC = "L";

/** What Decode says of an image that gives no SeedQR while its hidden record went unread. */
const NO_SEEDQR = "This QR image holds no SeedQR.";

/**
 * Decode's image import: a PNG's hidden SeedQR first where the build has one, then the QR, each
 * refusal said on `say`. Its chooser is marked as the other restore fields' are, so that Decode's
 * own result owner leaves a refusal shown (installFieldImports, R65 M-1).
 */
function installSeedQrImport(say: (message: string) => void): void {
  installFieldImports(required<HTMLTextAreaElement>("#seedqr-payload"), say, {
    qr: {
      ...(hiddenSeedQr === undefined ? {} : { readHidden: hiddenSeedQr.readHidden }),
      onDecoded(decoded) {
        const compact = decoded.binaryData;
        if (compact !== undefined && isCompactSeedQr(compact)) {
          required<HTMLSelectElement>("#seedqr-restore-format").value = "compact";
          return bytesToHex(compact);
        }
        const text = decoded.text.trim();
        // Without its hidden record, a decoy QR gives what ordinary scanners show: rather than fill
        // the field with it, say why the record went unread (the import adds the reason).
        if (decoded.hiddenUnread !== undefined && !isStandardSeedQr(text))
          throw new Error(NO_SEEDQR);
        required<HTMLSelectElement>("#seedqr-restore-format").value = "standard";
        return text;
      },
    },
  });
}

/**
 * The card of an ordinary SeedQR of `mnemonic` in `format`: its payload and QR image, concealed
 * until shown, and its QR action while `current` holds. Returns the image, which the caller wipes
 * when the result goes.
 */
function renderOrdinarySeedQr(
  result: HTMLElement,
  mnemonic: string,
  format: string,
  current: () => boolean,
): QrImageView {
  let compact: Uint8Array | undefined;
  try {
    const payload =
      format === "compact"
        ? (compact = encodeCompactSeedQr(mnemonic))
        : encodeStandardSeedQr(mnemonic);
    const displayed = typeof payload === "string" ? payload : bytesToHex(payload);
    const encoded = typeof payload === "string" ? payload : Array.from(payload);
    const card = document.createElement("article");
    const title = document.createElement("strong");
    title.textContent = format === "compact" ? "CompactSeedQR" : "Standard SeedQR";
    const text = document.createElement("p");
    text.className = "concealed share-secret";
    text.textContent = displayed;
    const image = QrImageView.ofQrCode(document, encoded, SEEDQR_ECC, {
      label: title.textContent,
      concealed: true,
    });
    const qr = createQrAction(document, encoded, title.textContent, displayed, {
      heading: title.textContent,
      description:
        format === "compact" ? "Binary payload shown below as hexadecimal:" : "Numeric payload:",
      ecc: SEEDQR_ECC,
      current: () => current() && card.isConnected && !text.classList.contains("concealed"),
    });
    qr.classList.add("share-qr-action");
    card.append(title, text, image.element, qr);
    result.append(card);
    return image;
  } finally {
    compact?.fill(0);
  }
}

function installSeedQr(context: RecoveryFeatureContext): void {
  installSecretToggle("#toggle-seedqr-source", "#seedqr-source", "Show", "Hide", "recovery phrase");
  installMnemonicSourceDiagnostic(context, "seedqr", "#seedqr-source", "#toggle-seedqr-source");
  installSecretToggle(
    "#toggle-seedqr-created",
    "#seedqr-create-result .share-secret",
    "Show payload",
    "Hide payload",
  );
  installSecretToggle("#toggle-seedqr-payload", "#seedqr-payload", "Show", "Hide", "payload");
  const seedQrCreateResult = required<HTMLElement>("#seedqr-create-result");
  /** The image of the ordinary SeedQR shown; a hidden one's goes with its PNG. */
  let image: QrImageView | undefined;
  // The payload text is emptied before its card is removed, as for created shares (R64 L-3), and
  // the image of either form is wiped.
  const retire = (): void => {
    image?.wipe();
    image = undefined;
    RenderedSecrets.replace(seedQrCreateResult);
    hidden?.wipe();
  };
  const inputs = new InputRevision(required("#seedqr-source"), retire);
  inputs.watch(required("#seedqr-format"));
  const hidden = hiddenSeedQr?.install(inputs);
  inputs.bindPageLifetime();
  context.jobs.onChange((change) => {
    if (change === "ready" && !context.jobs.ready) inputs.revise();
  });
  document.addEventListener("recovery-source-change", (event) => {
    if (event instanceof CustomEvent && event.detail === "seedqr") inputs.revise();
  });
  required<HTMLButtonElement>("#create-seedqr").addEventListener("click", () => {
    const captured = inputs.capture();
    const current = (): boolean => captured() && context.jobs.ready;
    retire();
    try {
      const mnemonic = context.readMnemonic("seedqr", "#seedqr-source");
      if (hidden?.chosen === true) hidden.show(seedQrCreateResult, mnemonic, current);
      else
        image = renderOrdinarySeedQr(
          seedQrCreateResult,
          mnemonic,
          required<HTMLSelectElement>("#seedqr-format").value,
          current,
        );
      // A new SeedQR of either form starts concealed, with Show payload and its actions to match.
      seedQrCreateResult
        .closest<HTMLElement>(RecoverySecretToggle.SCOPE)
        ?.dispatchEvent(new CustomEvent("secret-content-reset"));
    } catch (cause) {
      RenderedSecrets.text(
        seedQrCreateResult,
        cause instanceof Error ? cause.message : "SeedQR creation failed.",
      );
    }
  });

  const seedQrRestoreResult = required<HTMLElement>("#seedqr-restore-result");
  // The restored phrase belongs to the payload and format it came from, as in the other restore
  // sections: an edit, an import, Clear all, leaving the page or readiness loss retires it (R65 M-1).
  const restored = new SectionOutput(
    context.jobs,
    required("#seedqr-restore-panel"),
    seedQrRestoreResult,
  );
  installSeedQrImport((message) => RenderedSecrets.text(seedQrRestoreResult, message));
  required<HTMLButtonElement>("#restore-seedqr").addEventListener("click", () => {
    const current = restored.begin();
    let compact: Uint8Array | undefined;
    try {
      const format = required<HTMLSelectElement>("#seedqr-restore-format").value;
      const payload = required<HTMLTextAreaElement>("#seedqr-payload").value.trim();
      const mnemonic =
        format === "compact"
          ? decodeCompactSeedQr((compact = hexToBytes(payload)))
          : decodeStandardSeedQr(payload);
      renderRecoveredMnemonic(
        seedQrRestoreResult,
        mnemonic,
        context.writeClipboard,
        context.useMnemonicInDeriver,
        context.mnemonicToSeed,
        "",
        current,
      );
    } catch (cause) {
      RenderedSecrets.text(
        seedQrRestoreResult,
        cause instanceof Error ? cause.message : "SeedQR restoration failed.",
      );
    } finally {
      compact?.fill(0);
    }
  });
}

export const recoveryFeature: RecoveryFeature = {
  phraseSlot: {
    target: "seedqr",
    panelId: "seedqr-panel",
    phraseField: "#seedqr-source",
    linkedNote: PHRASE_ONLY_NOTE,
  },
  install: installSeedQr,
};
