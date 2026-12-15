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
import { QrPngExport, type QrPayload } from "@ckd/ui/payment-qr.js";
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
import { RecoverySecretLifecycle } from "./recovery-secret-lifecycle.js";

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

/** An ordinary SeedQR on the page: its image, and what Save as PNG draws again. */
interface OrdinarySeedQr {
  readonly image: QrImageView;
  readonly payload: QrPayload;
  /** The bytes of a CompactSeedQR's payload, zeroed when the result goes. */
  readonly bytes: number[] | undefined;
  readonly label: string;
  /** Its payload text, concealed until Show payload. */
  readonly text: HTMLElement;
}

/**
 * The card of an ordinary SeedQR of `mnemonic` in `format`: its payload and QR image, concealed
 * until shown. Save as PNG sits in the panel's actions (installSeedQr); the caller wipes the image
 * when the result goes.
 */
function renderOrdinarySeedQr(
  result: HTMLElement,
  mnemonic: string,
  format: string,
): OrdinarySeedQr {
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
    card.append(title, text, image.element);
    result.append(card);
    const bytes = typeof encoded === "string" ? undefined : encoded;
    return { image, payload: encoded, bytes, label: title.textContent, text };
  } finally {
    compact?.fill(0);
  }
}

function installSeedQr(context: RecoveryFeatureContext): void {
  installSecretToggle("#toggle-seedqr-source", "#seedqr-source", {
    subject: "recovery phrase",
    short: true,
  });
  installMnemonicSourceDiagnostic(context, "seedqr", "#seedqr-source", "#toggle-seedqr-source");
  installSecretToggle("#toggle-seedqr-created", "#seedqr-create-result .share-secret", {
    subject: "payload",
  });
  installSecretToggle("#toggle-seedqr-payload", "#seedqr-payload", {
    subject: "payload",
    short: true,
  });
  const seedQrCreateResult = required<HTMLElement>("#seedqr-create-result");
  const savePng = required<HTMLButtonElement>("#save-seedqr-png");
  /** The ordinary SeedQR shown; a hidden one's PNG has its own Save PNG on its card. */
  let ordinary: OrdinarySeedQr | undefined;
  let ordinaryCurrent: () => boolean = () => false;
  // Save as PNG is offered only while an ordinary SeedQR's payload is shown.
  const offerSave = (): void => {
    savePng.hidden = ordinary === undefined || ordinary.text.classList.contains("concealed");
  };
  // Show payload and Hide payload change it; so do a new SeedQR, which starts concealed, and the
  // page's concealment of every secret, on leaving the window or the page.
  required<HTMLButtonElement>("#toggle-seedqr-created").addEventListener("click", offerSave);
  RecoverySecretLifecycle.register(savePng, () => {
    savePng.hidden = true;
  });
  savePng.addEventListener("click", () => {
    const shown = ordinary;
    if (shown === undefined) return;
    const current = (): boolean =>
      ordinaryCurrent() && ordinary === shown && !shown.text.classList.contains("concealed");
    void new QrPngExport(document).save(shown.payload, SEEDQR_ECC, shown.label, current);
  });
  // The payload text is emptied before its card is removed, as for created shares (R64 L-3), and
  // the image of either form is wiped.
  const retire = (): void => {
    ordinary?.image.wipe();
    ordinary?.bytes?.fill(0);
    ordinary = undefined;
    offerSave();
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
      else {
        ordinary = renderOrdinarySeedQr(
          seedQrCreateResult,
          mnemonic,
          required<HTMLSelectElement>("#seedqr-format").value,
        );
        ordinaryCurrent = current;
      }
      // A new SeedQR of either form starts concealed, with Show payload and its actions to match.
      seedQrCreateResult
        .closest<HTMLElement>(RecoverySecretToggle.SCOPE)
        ?.dispatchEvent(new CustomEvent("secret-content-reset"));
      offerSave();
    } catch (cause) {
      RenderedSecrets.text(
        seedQrCreateResult,
        cause instanceof Error ? cause.message : "SeedQR creation failed.",
      );
    }
  });

  const seedQrRestoreResult = required<HTMLElement>("#seedqr-restore-result");
  // The restored phrase belongs to the payload and format it came from, as in the other restore
  // sections: an edit, an import, Clear or Clear all, leaving the page or readiness loss retires
  // it (R65 M-1).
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
