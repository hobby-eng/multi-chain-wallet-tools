// The SeedQR tab with its hidden form, on a passive page, installed with its actual installer:
// the elements of Encode's and Decode's panels and a context whose source phrase is `phrase`.
// Public test phrases and a synthetic contact only.
import { vi } from "vitest";
import { PassiveQrPage } from "@ckd/test-support/qr-page.js";
import { createCoinRegistry } from "@ckd/coins/registry-base.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { recoveryFeature } from "../src/ui/recovery-seedqr.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import type { RecoveryFeatureContext } from "../src/ui/recovery-workspace-shared.js";

/** The SeedQR tab's elements, the hidden form's among them, in Encode's and Decode's panels. */
export function seedQrPage(): PassiveQrPage {
  const page = new PassiveQrPage();
  const encode = page.add("seedqr-create-panel", "section");
  const decode = page.add("seedqr-restore-panel", "section");
  // Show and Hide act on the secrets of their own operation, as on the page.
  encode.className = "backup-operation";
  decode.className = "backup-operation";
  for (const [id, tag] of [
    ["toggle-seedqr-source", "button"],
    ["seedqr-source", "textarea"],
    ["create-seedqr", "button"],
    ["toggle-seedqr-created", "button"],
    ["save-seedqr-png", "button"],
    ["seedqr-create-result", "div"],
  ] as const)
    page.add(id, tag, encode);
  for (const [id, tag] of [
    ["seedqr-restore-format", "select"],
    ["toggle-seedqr-payload", "button"],
    ["seedqr-payload", "textarea"],
    ["restore-seedqr", "button"],
    ["seedqr-restore-result", "div"],
  ] as const)
    page.add(id, tag, decode);
  page.require("seedqr-payload").after = (...nodes) => decode.append(...nodes);
  // A radio button, as on the page: its change is always an edit, whatever its text value.
  page.add("seedqr-qr-form-hidden", "input", page.add("seedqr-qr-form", "fieldset", encode)).type =
    "radio";
  const format = page.add("seedqr-format", "select", encode);
  const compact = page.createElement("option");
  compact.setAttribute("value", "compact");
  format.append(compact);
  format.value = "standard";
  const decoy = page.add("seedqr-decoy", "div", encode);
  // A select's value is its first option's; the passive select has none until one is set.
  page.add("seedqr-decoy-kind", "select", decoy).value = "contact";
  page.add("seedqr-decoy-generate", "button", decoy);
  page.add("seedqr-decoy-fields", "div", decoy);
  return page;
}

/** Installs the SeedQR tab on the page last made, with `phrase` as Encode's source phrase. */
export function installSeedQr(phrase: string): RecoveryJobGate {
  const jobs = new RecoveryJobGate();
  jobs.setReady(true);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:public-qr-fixture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  const context: RecoveryFeatureContext = {
    jobs,
    registry: createCoinRegistry([]),
    detectTargets: () => [],
    linkedValue: () => null,
    linkedSourceRevealed: () => false,
    readMnemonic: () => {
      jobs.assertReady();
      return phrase;
    },
    mnemonicToSeed,
    writeClipboard: async () => undefined,
    downloadText: () => {
      throw new Error("The PNG is saved as bytes, not text.");
    },
    useMnemonicInDeriver: () => undefined,
  };
  recoveryFeature.install(context);
  return jobs;
}
