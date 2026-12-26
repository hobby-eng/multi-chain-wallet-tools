import { SHARE_QR_IMPORT, ShareQrChoice } from "./recovery-share-qr-choice.js";
import { RenderedSecrets } from "./secrets.js";
import { englishMnemonicToEntropy, entropyToEnglishMnemonic } from "@ckd/core/bip39.js";
import { describeUnknownError, freeThrownValue } from "@ckd/core/error-handling.js";
import {
  createProtectedGordianSeedEnvelope,
  deriveGordianRecipientKeys,
  recoverProtectedGordianSeedEnvelopeBundle,
} from "@ckd/recovery-backup/gordian-envelope.js";
import {
  installSecretToggle,
  installMnemonicSourceDiagnostic,
  lines,
  renderRecoveredMnemonicBundle,
  renderSensitiveShares,
  required,
  type RecoveryFeatureContext,
  installFieldImports,
} from "./recovery-workspace-shared.js";
import { installThresholdGroupEditor } from "./recovery-threshold-groups.js";
import type { RecoveryFeature } from "./recovery-feature.js";
import { SectionOutput } from "./recovery-section-output.js";
import { IntegerInput } from "@ckd/core/validation.js";

/**
 * The envelope library's terse refusals of an unlock password or a recipient private key that
 * opens nothing, in the words of the Restore fields: "secret not found" reads as an envelope that
 * holds no secret (R70 tools L-1). Only Restore meets them.
 */
const CREDENTIAL_REFUSALS: ReadonlyMap<string, string> = new Map([
  [
    "secret not found",
    "This password does not unlock the envelope. The password may be wrong, or the envelope may be locked to a recipient key instead.",
  ],
  [
    "unknown recipient",
    "This recipient private key does not unlock the envelope. The key may be wrong, or the envelope may be locked with a password instead.",
  ],
]);

function displayFailure(cause: unknown, fallback: string): string {
  const message = describeUnknownError(cause, fallback);
  freeThrownValue(cause);
  return CREDENTIAL_REFUSALS.get(message) ?? message;
}

/** Owns the native controls and independent create, recipient and restore operations. */
export class GordianEnvelopeFeature {
  readonly #context: RecoveryFeatureContext;
  readonly #recipientSource: HTMLSelectElement;
  readonly #includePassphrase: HTMLInputElement;
  readonly #groupEditor: ReturnType<typeof installThresholdGroupEditor>;
  readonly #result: HTMLElement;
  readonly #recipientResult: HTMLElement;
  readonly #restored: HTMLElement;
  /** The records Create made from the create section. */
  readonly #creation: SectionOutput;
  /** The records' QR codes: their own, or each in its own decoy QR. */
  readonly #qrs = new ShareQrChoice("envelope");
  /**
   * The recipient key pair Derive made. It is made only from the key source, the phrase and the
   * passphrase, so an edit of the name, note, password or groups leaves it shown (R64 L-4).
   */
  readonly #recipient: SectionOutput;
  /** Bind controls; every secret operation admits the current readiness gate. */
  constructor(context: RecoveryFeatureContext) {
    this.#context = context;
    this.#recipientSource = required<HTMLSelectElement>("#envelope-recipient-source");
    this.#includePassphrase = required<HTMLInputElement>("#envelope-include-passphrase");
    this.#groupEditor = installThresholdGroupEditor("#envelope-sskr-groups", {
      initial: [],
      minimumRows: 0,
      layout: "inline",
    });
    this.#result = required<HTMLElement>("#envelope-create-result");
    this.#recipientResult = required<HTMLElement>("#envelope-recipient-result");
    this.#restored = required<HTMLElement>("#envelope-restore-result");
    this.#creation = new SectionOutput(
      context.jobs,
      required("#gordian-envelope-create-panel"),
      this.#result,
      {
        source: "gordian-envelope",
        toggle: required("#toggle-envelope-created"),
        onRetire: () => this.#qrs.wipe(),
      },
    );
    this.#recipient = new SectionOutput(
      context.jobs,
      required("#envelope-recipient-section"),
      this.#recipientResult,
      {
        source: "gordian-envelope",
        toggle: required("#toggle-envelope-recipient-keys"),
        // The current source: the phrase typed above when no wallet is linked.
        fields: [required("#envelope-source")],
      },
    );
    new SectionOutput(context.jobs, required("#gordian-envelope-restore-panel"), this.#restored);
    this.#installControls();
  }
  #installControls(): void {
    installSecretToggle("#toggle-envelope-recipient-mnemonic", "#envelope-recipient-mnemonic", {
      subject: "recipient recovery phrase",
      short: true,
    });
    this.#recipientSource.addEventListener("change", this.#synchronizeRecipientSource);
    this.#synchronizeRecipientSource();
    this.#includePassphrase.addEventListener("change", this.#synchronizeIncludedPassphrase);
    this.#synchronizeIncludedPassphrase();
    installSecretToggle("#toggle-envelope-source", "#envelope-source", {
      subject: "recovery phrase",
      short: true,
    });
    installMnemonicSourceDiagnostic(
      this.#context,
      "gordian-envelope",
      "#envelope-source",
      "#toggle-envelope-source",
      {
        fields: ["#envelope-include-passphrase", "#envelope-included-passphrase"],
        read: (linked) => this.#protectedPassphrase(linked) ?? "",
      },
    );
    installSecretToggle("#toggle-envelope-records", "#envelope-records, #envelope-private-key", {
      subject: "records and private key",
      short: true,
    });
    installSecretToggle("#toggle-envelope-created", "#envelope-create-result .share-secret", {
      subject: "records",
    });
    installSecretToggle(
      "#toggle-envelope-recipient-keys",
      "#envelope-recipient-result .share-secret",
      { subject: "keys" },
    );
    required<HTMLButtonElement>("#create-envelope").addEventListener("click", this.#create);
    required<HTMLButtonElement>("#derive-envelope-recipient").addEventListener(
      "click",
      this.#deriveRecipient,
    );
    required<HTMLButtonElement>("#restore-envelope").addEventListener("click", this.#restore);
    installFieldImports(
      required<HTMLTextAreaElement>("#envelope-records"),
      (message) => RenderedSecrets.text(this.#restored, message),
      { qr: SHARE_QR_IMPORT },
    );
  }
  readonly #synchronizeRecipientSource = (): void => {
    const manual = this.#recipientSource.value === "manual";
    required<HTMLElement>("#envelope-current-recipient-source").hidden = manual;
    required<HTMLElement>("#envelope-manual-recipient-source").hidden = !manual;
  };
  readonly #synchronizeIncludedPassphrase = (): void => {
    required<HTMLElement>("#envelope-included-passphrase-field").hidden =
      !this.#includePassphrase.checked;
  };
  /**
   * The BIP39 passphrase the envelope stores; none while the option is off. A linked phrase brings
   * its passphrase; the typed field is hidden and empty meanwhile. The recipient's passphrase never
   * enters the envelope.
   */
  readonly #protectedPassphrase = (linked: string | undefined): string | undefined =>
    this.#includePassphrase.checked
      ? (linked ?? required<HTMLInputElement>("#envelope-included-passphrase").value)
      : undefined;
  readonly #create = () => {
    const current = this.#creation.begin();
    let entropy: Uint8Array | null = null;
    try {
      this.#context.jobs.assertReady();
      entropy = englishMnemonicToEntropy(
        this.#context.readMnemonic("gordian-envelope", "#envelope-source"),
      );
      const specs = this.#groupEditor.read();
      const records = createProtectedGordianSeedEnvelope(
        entropy,
        required<HTMLInputElement>("#envelope-name").value,
        required<HTMLInputElement>("#envelope-note").value,
        {
          password: required<HTMLInputElement>("#envelope-password").value,
          bip39Passphrase: this.#protectedPassphrase(
            this.#context.linkedValue("gordian-envelope")?.passphrase,
          ),
          recipientPublicKeys: lines(required<HTMLTextAreaElement>("#envelope-public-keys").value),
          sskrGroupThreshold: specs.length
            ? IntegerInput.wholeNumber(
                required<HTMLInputElement>("#envelope-group-threshold").value,
              )
            : undefined,
          sskrGroups: specs,
        },
      );
      const qr = this.#qrs.qrFor(records);
      renderSensitiveShares(
        this.#result,
        records,
        this.#context.writeClipboard,
        records.length === 1
          ? ["Seed Envelope record"]
          : records.map((_, index) => `SSKR Envelope record ${index + 1}`),
        [],
        current,
        { qr },
      );
    } catch (e) {
      RenderedSecrets.text(this.#result, displayFailure(e, "Envelope creation failed."));
    } finally {
      entropy?.fill(0);
    }
  };
  /**
   * The recipient's wallet: the one entered for the recipient, or the linked or typed one that is
   * backed up. The link is read only for the latter: ended, it stops no recipient entered by hand
   * (AUD-044-FUN001).
   */
  readonly #recipientWallet = (): { mnemonic: string; passphrase: string } => {
    if (this.#recipientSource.value === "manual")
      return {
        mnemonic: required<HTMLTextAreaElement>("#envelope-recipient-mnemonic").value,
        passphrase: required<HTMLInputElement>("#envelope-recipient-manual-passphrase").value,
      };
    return (
      this.#context.linkedValue("gordian-envelope") ?? {
        mnemonic: required<HTMLTextAreaElement>("#envelope-source").value,
        passphrase: required<HTMLInputElement>("#envelope-bip39-passphrase").value,
      }
    );
  };
  readonly #deriveRecipient = () => {
    const current = this.#recipient.begin();
    let seed: Uint8Array | null = null;
    try {
      this.#context.jobs.assertReady();
      const { mnemonic, passphrase } = this.#recipientWallet();
      seed = this.#context.mnemonicToSeed(mnemonic, passphrase);
      const keys = deriveGordianRecipientKeys(seed);
      const recipients = required<HTMLTextAreaElement>("#envelope-public-keys");
      const existing = lines(recipients.value);
      if (!existing.includes(keys.publicKey)) {
        recipients.value = [...existing, keys.publicKey].join("\n");
        // Create reads this list: records made before the key was added go, as on a typed edit.
        recipients.dispatchEvent(new Event("input", { bubbles: true }));
      }
      renderSensitiveShares(
        this.#recipientResult,
        [keys.privateKey, keys.publicKey],
        this.#context.writeClipboard,
        ["Recipient private key", "Recipient public key"],
        [],
        current,
      );
    } catch (e) {
      RenderedSecrets.text(
        this.#recipientResult,
        displayFailure(e, "Recipient derivation failed."),
      );
    } finally {
      seed?.fill(0);
    }
  };
  readonly #restore = () => {
    RenderedSecrets.replace(this.#restored);
    let entropy: Uint8Array | null = null;
    try {
      this.#context.jobs.assertReady();
      const bundle = recoverProtectedGordianSeedEnvelopeBundle(
        lines(required<HTMLTextAreaElement>("#envelope-records").value),
        required<HTMLInputElement>("#envelope-unlock-password").value,
        required<HTMLTextAreaElement>("#envelope-private-key").value.trim(),
      );
      entropy = bundle.entropy;
      renderRecoveredMnemonicBundle(
        this.#restored,
        entropyToEnglishMnemonic(entropy),
        bundle.bip39Passphrase,
        this.#context.writeClipboard,
        this.#context.useMnemonicInDeriver,
        this.#context.mnemonicToSeed,
      );
    } catch (e) {
      RenderedSecrets.text(this.#restored, displayFailure(e, "Envelope restoration failed."));
    } finally {
      entropy?.fill(0);
    }
  };
  /** Compose this feature without lending unbound native callbacks. */
  static install(this: void, context: RecoveryFeatureContext): void {
    new GordianEnvelopeFeature(context);
  }
}

export const recoveryFeature: RecoveryFeature = {
  phraseSlot: {
    target: "gordian-envelope",
    panelId: "gordian-envelope-panel",
    phraseField: "#envelope-source",
    // Recipient keys and an included passphrase both take the linked wallet's passphrase.
    passphraseFields: ["#envelope-bip39-passphrase", "#envelope-included-passphrase"],
    linkedNote:
      "Only mnemonic entropy is backed up, unless Include the BIP39 passphrase is ticked: then the linked wallet's BIP39 passphrase is included.",
  },
  install: GordianEnvelopeFeature.install,
};
