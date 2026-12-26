// The source diagnostic of a tool whose backup may hold the BIP39 passphrase, over the real phrase
// slots and KDF: its fingerprint is of the wallet the backup restores (AUD-045-FUN002).
import { afterEach, expect, it, vi } from "vitest";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { MnemonicFingerprint } from "@ckd/core/mnemonic-fingerprint.js";
import { RecoveryFeatureFixture } from "@ckd/test-support/recovery-feature.js";
import type { RecoveryFeature } from "../src/ui/recovery-feature.js";
import type { RecoveryTestElement } from "./fake-recovery-page.js";

// Create and Restore, which need the WebAssembly engines and the decoy QR form, never run here.
vi.mock("../src/ui/recovery-hidden-share-qr-selection.js", () => ({ hiddenShareQrs: undefined }));
vi.mock("@ckd/recovery-envelope-wasm/recovery_envelope_wasm_bg.wasm", () => ({ default: "" }));
vi.mock("@ckd/recovery-codex32-wasm/recovery_codex32_wasm_bg.wasm", () => ({ default: "" }));
import { recoveryFeature as codex32 } from "../src/ui/recovery-codex32.js";
import { recoveryFeature as envelope } from "../src/ui/recovery-gordian-envelope.js";

const PHRASE = `${"abandon ".repeat(11)}about`;
const PLAIN = "BIP32 master fingerprint · without a BIP39 passphrase";
const WITH = "BIP32 master fingerprint · with the backup's BIP39 passphrase";
const fingerprint = (passphrase: string): string =>
  MnemonicFingerprint.fromPhrase(PHRASE, passphrase, mnemonicToSeed);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The tool with the public phrase shown, typed or linked with `linked` as its passphrase. */
function shown(feature: RecoveryFeature, source: string, linked?: string) {
  const fixture = new RecoveryFeatureFixture();
  const { page } = fixture;
  Object.assign(page.require("codex32-identifier"), { setCustomValidity: () => undefined });
  page.require("codex32-secret-type").value = "bip39-entropy";
  feature.install({
    ...fixture.context,
    mnemonicToSeed,
    linkedValue: () =>
      linked === undefined ? null : { mnemonic: PHRASE, passphrase: linked, label: "Public" },
    linkedSourceRevealed: () => true,
  } as typeof fixture.context);
  fixture.jobs.setReady(true);
  page.require(source).classList.remove("concealed");
  const type = (id: string, value: string): void => {
    const field = page.require(id);
    field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  };
  if (linked === undefined) type(source, PHRASE);
  const metric = (): readonly string[] => {
    const root = page.require(source).parentElement!.querySelector(".recovered-seed-diagnostic")!;
    const names = root.querySelectorAll("dt");
    const at = names.findIndex((name: RecoveryTestElement) =>
      name.textContent.startsWith("BIP32 master fingerprint"),
    );
    return [names[at]!.textContent, root.querySelectorAll("dd")[at]!.textContent];
  };
  return { page, type, metric };
}

it("shows Seed Envelope's fingerprint for the passphrase it stores, never the recipient's", () => {
  const { page, type, metric } = shown(envelope, "envelope-source");
  expect(metric()).toEqual([PLAIN, fingerprint("")]);
  type("envelope-bip39-passphrase", "recipient");
  expect(metric()).toEqual([PLAIN, fingerprint("")]);
  type("envelope-included-passphrase", "TREZOR");
  expect(metric()).toEqual([PLAIN, fingerprint("")]);
  const include = page.require("envelope-include-passphrase");
  include.checked = true;
  include.dispatchEvent(new Event("input", { bubbles: true }));
  expect(metric()).toEqual([WITH, fingerprint("TREZOR")]);
  type("envelope-included-passphrase", "");
  expect(metric()).toEqual([PLAIN, fingerprint("")]);
});

it("shows a linked wallet's passphrase in Seed Envelope only where the envelope stores it", () => {
  const { page, metric } = shown(envelope, "envelope-source", "linked");
  expect(metric()).toEqual([PLAIN, fingerprint("")]);
  const include = page.require("envelope-include-passphrase");
  include.checked = true;
  include.dispatchEvent(new Event("input", { bubbles: true }));
  expect(metric()).toEqual([WITH, fingerprint("linked")]);
});

it.each([undefined, "linked"])(
  "follows Codex32's backup content with linked passphrase %s",
  (linked) => {
    const { type, metric } = shown(codex32, "codex32-source", linked);
    if (linked === undefined) type("codex32-passphrase", "TREZOR");
    expect(metric()).toEqual([PLAIN, fingerprint("")]);
    type("codex32-secret-type", "bip32-seed");
    expect(metric()).toEqual([WITH, fingerprint(linked ?? "TREZOR")]);
    type("codex32-secret-type", "bip39-entropy");
    expect(metric()).toEqual([PLAIN, fingerprint("")]);
  },
);
