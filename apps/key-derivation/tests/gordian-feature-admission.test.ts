import { RecoveryFeatureFixture } from "@ckd/test-support/recovery-feature.js";
import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";

// Native asset loading only: execute the committed WASM bytes if an admitted operation needs them.
// The share tabs' decoy QR form needs MnemoCode's page, which this fixture does not build.
vi.mock("../src/ui/recovery-hidden-share-qr-selection.js", () => ({ hiddenShareQrs: undefined }));
vi.mock("@ckd/recovery-envelope-wasm/recovery_envelope_wasm_bg.wasm", () => ({
  default: readFileSync(
    new URL(
      "../../../packages/recovery-envelope-wasm/generated/recovery_envelope_wasm_bg.wasm",
      import.meta.url,
    ),
  ),
}));
import { entropyToEnglishMnemonic } from "@ckd/core/bip39.js";
import {
  deriveGordianRecipientKeys,
  recoverProtectedGordianSeedEnvelopeBundle,
} from "@ckd/recovery-backup/gordian-envelope.js";
import { recoveryFeature } from "../src/ui/recovery-gordian-envelope.js";
import { LinkedSources } from "../src/ui/recovery-linked-sources.js";
import { RenderedSecrets } from "../src/ui/secrets.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  { action: "create-envelope", field: "envelope-source" },
  { action: "derive-envelope-recipient", field: "envelope-recipient-mnemonic" },
  { action: "restore-envelope", field: "envelope-records" },
])(
  "keeps $action closed before reading factors when startup readiness is absent",
  ({ action, field }) => {
    const { page, context } = new RecoveryFeatureFixture();
    page.require("envelope-recipient-source").value = "manual";
    recoveryFeature.install(context);
    let reads = 0;
    Object.defineProperty(page.require(field), "value", {
      get: () => {
        reads += 1;
        throw new Error("Synthetic private native getter detail");
      },
    });
    page.require(action).dispatchEvent(new Event("click"));
    expect(reads).toBe(0);
  },
);

const ZERO_PHRASE = `${"abandon ".repeat(11)}about`;
const ENVELOPE_PASSWORD = "public-envelope-test-password";

/** The real linked-source owner over the Envelope's own phrase slot, as the workspace composes it. */
function linkedEnvelope(linked: { passphrase: string } | null) {
  const fixture = new RecoveryFeatureFixture();
  const { page } = fixture;
  const slot = recoveryFeature.phraseSlot!;
  const links = new LinkedSources([slot]);
  links.install();
  recoveryFeature.install({
    ...fixture.context,
    linkedValue: (target) => links.linkedValue(target),
    readMnemonic: (target, selector) => links.readMnemonic(target, selector),
  });
  fixture.jobs.setReady(true);
  const include = page.require("envelope-include-passphrase");
  include.checked = true;
  include.dispatchEvent(new Event("change"));
  page.require("envelope-source").value = ZERO_PHRASE;
  page.require("envelope-included-passphrase").value = "typed-protected-passphrase";
  page.require("envelope-password").value = ENVELOPE_PASSWORD;
  if (linked !== null)
    links.use(
      {
        label: "Public vector phrase",
        read: () => ({ mnemonic: ZERO_PHRASE, passphrase: linked.passphrase }),
      },
      slot.target,
    );
  return page;
}

/**
 * The records the Create result shows once its Show button is pressed: concealed, a record holds no
 * text (AUD-035-SEC001).
 */
function shownRecords(page: ReturnType<typeof linkedEnvelope>): string[] {
  const result = page.require("envelope-create-result");
  RenderedSecrets.setVisible(result as unknown as HTMLElement, true);
  return result.querySelectorAll(".share-secret").map((record) => record.textContent);
}

it.each([
  { linked: { passphrase: "" }, restored: undefined },
  { linked: { passphrase: "deriver-passphrase" }, restored: "deriver-passphrase" },
  { linked: null, restored: "typed-protected-passphrase" },
])(
  "includes only the passphrase the page shows as included (linked $linked)",
  ({ linked, restored }) => {
    const page = linkedEnvelope(linked);
    const typed = page.require("envelope-included-passphrase");
    // While a phrase is linked, the typed field is neither shown nor kept: the linked one applies.
    expect(typed.hidden).toBe(linked !== null);
    expect(typed.value).toBe(linked === null ? "typed-protected-passphrase" : "");
    const card = page.querySelector('[data-linked-source-for="gordian-envelope"]');
    expect(card?.querySelectorAll("span").map((span) => span.textContent)).toEqual(
      linked === null
        ? undefined
        : [
            "Selected in Generate & Derive.",
            "Only mnemonic entropy is backed up, unless Include the BIP39 passphrase is ticked: then the linked wallet's BIP39 passphrase is included.",
          ],
    );
    page.require("create-envelope").dispatchEvent(new Event("click"));
    const records = shownRecords(page);
    expect(records).toHaveLength(1);
    const bundle = recoverProtectedGordianSeedEnvelopeBundle(records, ENVELOPE_PASSWORD);
    expect(entropyToEnglishMnemonic(bundle.entropy)).toBe(ZERO_PHRASE);
    expect(bundle.bip39Passphrase).toBe(restored);
  },
);

it.each([
  {
    credential: "password",
    shown:
      "This password does not unlock the envelope. The password may be wrong, or the envelope may be locked to a recipient key instead.",
  },
  {
    credential: "recipient private key",
    shown:
      "This recipient private key does not unlock the envelope. The key may be wrong, or the envelope may be locked with a password instead.",
  },
])(
  "says that the $credential may be wrong when it does not unlock the envelope (R70 tools L-1)",
  ({ credential, shown }) => {
    const page = linkedEnvelope(null);
    page.require("create-envelope").dispatchEvent(new Event("click"));
    const records = shownRecords(page);
    page.require("envelope-records").value = records.join("\n");
    if (credential === "password")
      page.require("envelope-unlock-password").value = "another-public-test-password";
    // A recipient key of a synthetic all-zero seed; the envelope is locked with a password only.
    else
      page.require("envelope-private-key").value = deriveGordianRecipientKeys(
        new Uint8Array(64),
      ).privateKey;
    page.require("restore-envelope").dispatchEvent(new Event("click"));
    expect(page.require("envelope-restore-result").textContent).toBe(shown);
  },
);
