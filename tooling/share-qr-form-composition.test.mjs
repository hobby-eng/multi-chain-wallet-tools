// The share tabs' decoy QR forms come only with MnemoCode, which reads and writes the hidden QR: a
// build of the share tabs without it keeps no form, no decoy and no marker of either.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUILD_PROFILES, getToolBuild } from "./build-profiles.mjs";
import {
  applyKeyDerivationFeatureTemplate,
  parseKeyDerivationFeatures,
} from "./key-derivation-features.mjs";
import { ProfileTemplate } from "./profile-template.mjs";
import { SHARE_QR_TABS } from "./share-qr-form-template.mjs";

const TEMPLATE = readFileSync(
  new URL("../apps/key-derivation/src/index.html", import.meta.url),
  "utf8",
);
const FORM_IDS = SHARE_QR_TABS.flatMap((tab) => [`${tab}-qr-form`, `${tab}-decoy`]);

function page(features) {
  const profile = BUILD_PROFILES["multi-chain"];
  const selection = parseKeyDerivationFeatures(profile, [
    "--features",
    features,
    "--coins",
    "bitcoin",
  ]);
  const capabilities = { ...profile.capabilities, bip85: false, bitcoinSilentPayments: false };
  const rendered = ProfileTemplate.render(
    TEMPLATE,
    { ...profile, capabilities },
    getToolBuild(profile, "key-derivation"),
    selection,
  );
  return applyKeyDerivationFeatureTemplate(rendered, selection);
}

describe("the share tabs' decoy QR forms", () => {
  it("are left out without MnemoCode", () => {
    const html = page("derive,slip39,codex32,gordian-envelope");
    expect(FORM_IDS.filter((id) => html.includes(`id="${id}"`))).toEqual([]);
    expect(html).not.toMatch(/SHARE_QR_FORM|MNEMOCODE_HELP|MnemoCode/u);
  });

  it("are built for every share tab with MnemoCode", () => {
    const html = page("derive,slip39,codex32,gordian-envelope,mnemocode,sskr");
    expect(FORM_IDS.filter((id) => !html.includes(`id="${id}"`))).toEqual([]);
    expect(html).not.toMatch(/SHARE_QR_FORM/u);
  });
});
