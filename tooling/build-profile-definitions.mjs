import profileCapabilities from "../packages/edition-profiles/profile-capabilities.json" with { type: "json" };
import { DISCOVERY_INTRODUCTIONS } from "./discovery-page-text.mjs";

export const TOOL_DEFINITIONS = {
  "key-derivation": {
    buildScript: "apps/key-derivation/scripts/build-key-derivation-html.mjs",
    multiChain: {
      artifactDirectory: "multi-chain-edition/key-derivation",
      artifactName: "Wallet_Key_Derivation_Tool.html",
      documentTitle: "Offline Wallet Key Derivation Tool",
      eyebrow: "KEY DERIVATION TOOL",
      introduction:
        "Derive wallet keys from a 12-, 15-, 18-, 21-, or 24-word English BIP39 recovery phrase using the protocols available in this build.",
    },
    dashCommunity: {
      artifactDirectory: "dash-community-edition/key-derivation",
      artifactName: "Dash_Community_Key_Derivation_Tool.html",
      documentTitle: "Dash Community Edition — Wallet Key Derivation Tool",
      eyebrow: "KEY DERIVATION TOOL",
      introduction:
        "Derive Dash Core, Platform, Identity, and Orchard wallet keys from a 12-, 15-, 18-, 21-, or 24-word English BIP39 recovery phrase.",
    },
  },
  "activity-viewer": {
    buildScript: "apps/activity-viewer/scripts/build-activity-viewer-html.mjs",
    multiChain: {
      artifactDirectory: "multi-chain-edition/activity-viewer",
      artifactName: "Wallet_Activity_Viewer.html",
      documentTitle: "Wallet Activity Viewer",
      eyebrow: "ACTIVITY VIEWER",
      introduction:
        "Inspect supported public addresses, identities, and privacy-preserving activity with local validation and proof-aware network queries.",
    },
    dashCommunity: {
      artifactDirectory: "dash-community-edition/activity-viewer",
      artifactName: "Dash_Community_Activity_Viewer.html",
      documentTitle: "Dash Community Edition — Wallet Activity Viewer",
      eyebrow: "ACTIVITY VIEWER",
      introduction:
        "Scan Orchard activity locally, inspect public Core and Platform addresses, or resolve a Dash Platform Identity with proof-verified keys and state.",
    },
  },
  "discovery-scanner": {
    buildScript: "apps/discovery-scanner/scripts/build-discovery-scanner-html.mjs",
    multiChain: {
      artifactDirectory: "multi-chain-edition/discovery-scanner",
      artifactName: "Wallet_Discovery_Scanner.html",
      documentTitle: "Wallet Discovery Scanner",
      eyebrow: "DISCOVERY SCANNER",
      // A watch-only build words it otherwise (discovery-page-text.mjs).
      introduction: DISCOVERY_INTRODUCTIONS.multiChain.seed,
    },
    dashCommunity: {
      artifactDirectory: "dash-community-edition/discovery-scanner",
      artifactName: "Dash_Community_Discovery_Scanner.html",
      documentTitle: "Dash Community Edition — Wallet Discovery Scanner",
      eyebrow: "DISCOVERY SCANNER",
      introduction: DISCOVERY_INTRODUCTIONS.dashCommunity.seed,
    },
  },
  // The Inspector's introduction follows the features of its build: psbtFeatureText
  // (tooling/psbt-inspector-page-text.mjs) words it (R67 L-3).
  "psbt-inspector": {
    buildScript: "apps/psbt-inspector/scripts/build-psbt-inspector-html.mjs",
    multiChain: {
      artifactDirectory: "multi-chain-edition/psbt-inspector",
      artifactName: "PSBT_Multisig_Inspector.html",
      documentTitle: "PSBT & Multisig Inspector",
      entryPoint: "apps/psbt-inspector/src/app.ts",
      eyebrow: "PSBT & MULTISIG INSPECTOR",
    },
    dashCommunity: {
      artifactDirectory: "dash-community-edition/psbt-inspector",
      artifactName: "Dash_Community_PSBT_Multisig_Inspector.html",
      documentTitle: "Dash Community Edition — PSBT & Multisig Inspector",
      entryPoint: "apps/psbt-inspector/src/app.ts",
      eyebrow: "DASH PSBT & MULTISIG INSPECTOR",
    },
  },
};

/**
 * The name of a checksum file in the format `sha256sum -c` reads: each edition's manifest, and the
 * one checksum file of a GitHub release, which lists every other asset of the release.
 */
export const CHECKSUM_MANIFEST_NAME = "SHA256SUMS";

/** The name of the verification record, in dist/ and in every release (docs/VERIFICATION.md). */
export const VERIFICATION_RECORD_NAME = "verification-record.json";

export const BUILD_PROFILES = {
  "multi-chain": {
    id: "multi-chain",
    editionName: "Multi-Chain Edition",
    brandName: "Multi-Chain Wallet Tools",
    // The GitHub repository whose Releases publish this edition (RELEASING.md), as owner/name:
    // the offline pages hold no web address.
    releaseRepository: "hobby-eng/multi-chain-wallet-tools",
    // Whether this edition has the Deriver's Desktop executables, one for every platform, which its
    // releases carry and its bundles take; release.yml publishes all five with every release here.
    desktopExecutables: true,
    capabilities: profileCapabilities["multi-chain"].capabilities,
    themeStylesheet: undefined,
    themeTokenStylesheets: [],
    outputDirectory: "multi-chain-edition",
    manifestPath: `dist/multi-chain-edition/${CHECKSUM_MANIFEST_NAME}`,
    releaseDirectory: "dist/multi-chain-edition/release",
  },
  "dash-community": {
    id: "dash-community",
    editionName: "Dash Community Edition",
    brandName: "Dash Community Edition",
    releaseRepository: "hobby-eng/dash-wallet-tools",
    // Dash gets the Desktop executables too. The release workflow of hobby-eng/dash-wallet-tools must
    // carry the Desktop jobs before any Dash release (RELEASING.md).
    desktopExecutables: true,
    capabilities: profileCapabilities["dash-community"].capabilities,
    themeStylesheet: "packages/shared-ui/styles/dash-community.css",
    // The edition's palette in each theme (theme-default.css, theme-dark.css, theme-light.css and
    // theme-dark-light.css).
    themeTokenStylesheets: [
      "packages/shared-ui/styles/dash-theme-default.css",
      "packages/shared-ui/styles/dash-theme-dark.css",
      "packages/shared-ui/styles/dash-theme-light.css",
      "packages/shared-ui/styles/dash-theme-dark-light.css",
    ],
    outputDirectory: "dash-community-edition",
    manifestPath: `dist/dash-community-edition/${CHECKSUM_MANIFEST_NAME}`,
    releaseDirectory: "dist/dash-community-edition/release",
  },
};
