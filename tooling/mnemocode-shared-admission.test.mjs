import { describe, expect, it } from "vitest";
import { assertKeyDerivationComposition } from "./key-derivation-composition.mjs";

const options = (enabled = []) => ({
  coins: ["bitcoin", "dash", "ethereum"],
  hasCoin: () => true,
  has: (feature) => enabled.includes(feature),
});
const groups = "packages/recovery-backup/src/sskr-groups.ts";
const limits = "packages/recovery-backup/src/sskr-limits.ts";
const binding =
  "packages/recovery-mnemocode-wasm/generated/multi-chain/key-derivation/mnemocode.js";
const download = "apps/key-derivation/src/ui/recovery-mnemocode-download.ts";

/** Restore's and Re-encode's share jobs, which MnemoCode with SSKR bundles. */
const MNEMOCODE_SHARE_FILES = [
  "apps/key-derivation/src/ui/recovery-mnemocode-shares.ts",
  "apps/key-derivation/src/ui/recovery-mnemocode-shares-job.ts",
  "apps/key-derivation/src/ui/recovery-mnemocode-reencode-shares.ts",
  "apps/key-derivation/src/ui/recovery-mnemocode-repair-times.ts",
];

/** The share tabs' decoy QR codes and their form, which every share tab with MnemoCode bundles. */
const HIDDEN_SHARE_QR_FILES = [
  "apps/key-derivation/src/ui/recovery-hidden-share-qrs.ts",
  "apps/key-derivation/src/ui/recovery-hidden-qr-form.ts",
];

describe("Shared MnemoCode admission boundaries", () => {
  it("keeps the word table and MnemoCode's WebAssembly with MnemoCode, with or without cards", () => {
    const table = "packages/recovery-backup/src/mnemocode-word-table.ts";
    for (const files of [[table], [binding], [download, binding]]) {
      expect(() => assertKeyDerivationComposition(options(["mnemocode"]), files)).not.toThrow();
      expect(() => assertKeyDerivationComposition(options(), files)).toThrow(
        "mnemocode is excluded",
      );
    }
  });

  it("keeps the cards and the heirs' sheet with mnemocode-cards", () => {
    for (const card of [
      "packages/recovery-backup/src/mnemocode-cards.ts",
      "packages/recovery-backup/src/mnemocode-heirs.ts",
    ]) {
      expect(() =>
        assertKeyDerivationComposition(options(["mnemocode", "mnemocode-cards"]), [card, binding]),
      ).not.toThrow();
      expect(() => assertKeyDerivationComposition(options(["mnemocode"]), [card])).toThrow(
        "mnemocode-cards is excluded",
      );
    }
  });

  it("admits SSKR's group policy and limits without MnemoCode, for Seed Envelope", () => {
    for (const enabled of [["gordian-envelope"], []])
      expect(() =>
        assertKeyDerivationComposition(options(enabled), [groups, limits]),
      ).not.toThrow();
    expect(() =>
      assertKeyDerivationComposition(options(["gordian-envelope"]), [
        groups,
        "packages/recovery-backup/src/mnemocode-facts.ts",
      ]),
    ).toThrow("mnemocode is excluded");
    // The SSKR panel's shares are MnemoCode's: they come with sskr, which needs mnemocode.
    const panel = "packages/recovery-backup/src/sskr.ts";
    const sharesTabs = [
      "apps/key-derivation/src/ui/recovery-mnemocode-shares.ts",
      "apps/key-derivation/src/ui/recovery-mnemocode-reencode-shares.ts",
    ];
    expect(() =>
      assertKeyDerivationComposition(options(["mnemocode", "sskr"]), [
        panel,
        binding,
        ...sharesTabs,
        ...HIDDEN_SHARE_QR_FILES,
      ]),
    ).not.toThrow();
    expect(() => assertKeyDerivationComposition(options(["mnemocode"]), [panel])).toThrow(
      "sskr is excluded",
    );
  });

  it("keeps the hidden SeedQR with seedqr and mnemocode both, and requires it there", () => {
    const hidden = [
      "apps/key-derivation/src/ui/recovery-seedqr-hidden.ts",
      "packages/recovery-backup/src/hidden-seedqr.ts",
      "packages/recovery-backup/src/hidden-seedqr-self-test.ts",
    ];
    const form = "apps/key-derivation/src/ui/recovery-hidden-qr-form.ts";
    expect(() =>
      assertKeyDerivationComposition(options(["seedqr", "mnemocode"]), [...hidden, form, binding]),
    ).not.toThrow();
    for (const file of hidden) {
      for (const enabled of [["seedqr"], ["mnemocode"]])
        expect(() => assertKeyDerivationComposition(options(enabled), [file])).toThrow(
          "Hidden SeedQR (seedqr with mnemocode) is excluded",
        );
      expect(() =>
        assertKeyDerivationComposition(options(["seedqr", "mnemocode"]), [
          ...hidden.filter((other) => other !== file),
          form,
        ]),
      ).toThrow("Hidden SeedQR (seedqr with mnemocode) is selected");
    }
  });

  it.each(["slip39", "sskr", "codex32", "gordian-envelope"])(
    "keeps the share tabs' decoy QR codes with %s and mnemocode both, and requires them there",
    (tab) => {
      const [shares, form] = HIDDEN_SHARE_QR_FILES;
      // SSKR with MnemoCode bundles MnemoCode's own share jobs as well.
      const tabFiles = tab === "sskr" ? MNEMOCODE_SHARE_FILES : [];
      expect(() =>
        assertKeyDerivationComposition(options([tab, "mnemocode"]), [
          shares,
          form,
          binding,
          ...tabFiles,
        ]),
      ).not.toThrow();
      for (const enabled of [[tab], ["mnemocode"]])
        expect(() => assertKeyDerivationComposition(options(enabled), [shares])).toThrow(
          "Hidden share QR codes (a share tab with mnemocode) is excluded",
        );
      expect(() =>
        assertKeyDerivationComposition(options([tab, "mnemocode"]), [form, binding, ...tabFiles]),
      ).toThrow("Hidden share QR codes (a share tab with mnemocode) is selected");
    },
  );

  it("keeps a hidden QR's visible text with MnemoCode, which a record's QR and a SeedQR's decoy share", () => {
    for (const file of [
      "apps/key-derivation/src/ui/recovery-mnemocode-encode-qr.ts",
      "apps/key-derivation/src/ui/recovery-hidden-qr-card.ts",
      "apps/key-derivation/src/ui/recovery-decoy-fields.ts",
      "packages/recovery-backup/src/decoy-qr-text.ts",
      "packages/recovery-backup/src/decoy-samples.ts",
      "packages/recovery-backup/src/decoy-sample-data.ts",
      "packages/crypto-core/src/uniform-draw.ts",
      "packages/recovery-backup/src/self-test-decoy-qr-text.ts",
    ]) {
      expect(() => assertKeyDerivationComposition(options(["mnemocode"]), [file])).not.toThrow();
      expect(() => assertKeyDerivationComposition(options(["seedqr"]), [file])).toThrow(
        "mnemocode is excluded",
      );
    }
  });

  it("keeps Restore's and Re-encode's share jobs with mnemocode and sskr both, and requires them there", () => {
    const shares = MNEMOCODE_SHARE_FILES;
    expect(() =>
      assertKeyDerivationComposition(options(["mnemocode", "sskr"]), [
        ...shares,
        binding,
        ...HIDDEN_SHARE_QR_FILES,
      ]),
    ).not.toThrow();
    for (const file of shares)
      expect(() => assertKeyDerivationComposition(options(["mnemocode"]), [file])).toThrow(
        "MnemoCode shares (mnemocode with sskr) is excluded",
      );
    for (const file of [shares[0], shares[2]])
      expect(() =>
        assertKeyDerivationComposition(
          options(["mnemocode", "sskr"]),
          shares.filter((other) => other !== file),
        ),
      ).toThrow("MnemoCode shares (mnemocode with sskr) is selected");
  });
});

describe("Shared byte-owner admission", () => {
  const sources = ["secret-value", "redacted", "error-catalog", "defined", "refusal"].map(
    (name) => `packages/crypto-core/src/${name}.ts`,
  );
  it.each([
    { consumer: "packages/shared-ui/src/field-import-revision.ts", feature: "seedqr" },
    { consumer: "apps/key-derivation/src/ui/recovery-mhfe-new-password.ts", feature: "mhfe" },
    {
      consumer: "apps/key-derivation/src/ui/bip38-encryption-feature.ts",
      feature: "bip38-encrypt",
    },
  ])(
    "admits the core's ownership leaves beside $consumer without MnemoCode",
    ({ consumer, feature }) => {
      expect(() =>
        assertKeyDerivationComposition(options([feature]), [consumer, ...sources]),
      ).not.toThrow();
      expect(() =>
        assertKeyDerivationComposition(options([feature]), [
          consumer,
          "packages/recovery-backup/src/mnemocode-engine.ts",
        ]),
      ).toThrow("mnemocode is excluded");
    },
  );
  it("keeps every new Matcher library/result owner excluded when Matcher is absent", () => {
    for (const module of ["matcher-plan", "matcher-scope", "matcher-secrets"])
      expect(() =>
        assertKeyDerivationComposition(options(), [
          `packages/wallet-recovery/src/${module}.ts`,
          ...sources,
        ]),
      ).toThrow("wallet-matcher is excluded");
    expect(() =>
      assertKeyDerivationComposition(options(), ["apps/key-derivation/src/ui/matcher-results.ts"]),
    ).toThrow("wallet-matcher is excluded");
  });
});
