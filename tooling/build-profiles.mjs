import path from "node:path";
import { admitBuildArguments } from "./build-arguments.mjs";
import { BUILD_PROFILES, TOOL_DEFINITIONS } from "./build-profile-definitions.mjs";
import { mnemocodeWasmFiles } from "./sync-mnemocode-wasm.mjs";
export {
  BUILD_PROFILES,
  CHECKSUM_MANIFEST_NAME,
  VERIFICATION_RECORD_NAME,
} from "./build-profile-definitions.mjs";

/**
 * The build profile `args` name with one --profile, `--profile <id>` or `--profile=<id>`;
 * multi-chain without one. A second --profile, one without a value and a misspelling of it
 * (`--profil`, `-profile`, `--Profile`) are refused rather than read as the first or as the
 * default, so that a command which forgets to admit its arguments still never builds Multi-Chain in
 * place of the edition asked for; a command line's other options are admitted by its own command,
 * with admitBuildArguments (AUD-037-BLD002).
 */
export function parseBuildProfile(args = process.argv.slice(2)) {
  const given = [];
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--profile") {
      given.push(args[index + 1]);
      index += 1;
    } else if (argument.startsWith("--profile=")) given.push(argument.slice("--profile=".length));
    else if (/^-{1,2}prof/iu.test(argument))
      throw new Error(`Unknown option ${argument}: give the edition as --profile <id>.`);
  }
  if (given.length > 1) throw new Error("--profile is repeated: give it once.");
  const id = given.length === 0 ? "multi-chain" : given[0];
  if (id === undefined || id === "" || id.startsWith("--"))
    throw new Error("--profile requires a value.");
  const profile = BUILD_PROFILES[id];
  if (profile === undefined) {
    throw new Error(`Unknown build profile "${id}". Expected multi-chain or dash-community.`);
  }
  return profile;
}

/**
 * The profile of a command whose one option is --profile: its whole command line is admitted first,
 * so that a misspelled or repeated option fails before any work instead of choosing Multi-Chain
 * (AUD-036-BLD002, AUD-037-BLD002).
 */
export function profileOfCommand(args = process.argv.slice(2)) {
  admitBuildArguments(args, { values: ["--profile"] });
  return parseBuildProfile(args);
}

/**
 * How `profile` builds the tool `toolId`: its entry, artifact names and build script. Throws for an
 * unknown tool or one the profile does not build.
 */
export function getToolBuild(profile, toolId) {
  const definitions = TOOL_DEFINITIONS[toolId];
  if (definitions === undefined) throw new Error(`Unknown standalone tool: ${toolId}.`);
  const tool = profile.id === "dash-community" ? definitions.dashCommunity : definitions.multiChain;
  if (tool === undefined)
    throw new Error(
      `Standalone tool "${toolId}" is not available in the ${profile.id} build profile.`,
    );
  return {
    ...tool,
    name: definitions.name,
    buildScript: definitions.buildScript,
    artifactRelativePath: `${tool.artifactDirectory}/${tool.artifactName}`,
  };
}

export function profileToolIds(profile) {
  return Object.entries(TOOL_DEFINITIONS)
    .filter(
      ([, definitions]) =>
        (profile.id === "dash-community" ? definitions.dashCommunity : definitions.multiChain) !==
        undefined,
    )
    .map(([toolId]) => toolId)
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
}

export { applyProfileTemplate } from "./profile-template.mjs";

export function profileArtifacts(profile) {
  return profileToolIds(profile)
    .map((toolId) => getToolBuild(profile, toolId).artifactRelativePath)
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
}

/**
 * The path under `dist` of the release artifact `name`, which SHA256SUMS and profileArtifacts write
 * with "/" between its parts. Refused unless every part is a name (not empty, "." or "..") and the
 * path from `dist` back to the artifact has exactly those parts: compared part by part, so that the
 * platform's separator does not matter, and a part that `paths` reads as a separator or a drive
 * fails (AUD-039-BLD002). `paths` is node:path, or its posix or win32 form.
 */
export function releaseArtifactPath(dist, name, paths = path) {
  const parts = name.split("/");
  const artifact = paths.resolve(dist, ...parts);
  const back = paths.relative(dist, artifact).split(paths.sep);
  if (
    parts.some((part) => part === "" || part === "." || part === "..") ||
    back.length !== parts.length ||
    back.some((part, index) => part !== parts[index])
  )
    throw new Error(`Unsafe release artifact name: ${name}`);
  return artifact;
}

const DASH_SHARED_INPUTS = new Set([
  "packages/secret-boundary/src/public-input-guard.ts",
  "packages/secret-boundary/src/private-material-error.ts",
  "packages/secret-boundary/src/public-input-guard-self-test.ts",
  "packages/secret-boundary/src/secret-guard.ts",
  "packages/secret-boundary/src/key-forms.ts",
  "packages/secret-boundary/src/split-secrets.ts",
  "packages/network-boundary/src/protocol.ts",
  "packages/network-boundary/src/transport-protocol.ts",
  "packages/network-boundary/src/iframe-protocol.ts",
  "packages/network-boundary/src/dash-recovery-protocol.ts",
  "packages/network-boundary/src/public-recovery-protocol.ts",
  "packages/network-boundary/src/recovery-protocol.ts",
  "packages/network-boundary/src/data-types.ts",
  "packages/network-boundary/src/bounded-fetch.ts",
  "packages/network-boundary/src/fetch-allowlist.ts",
  "packages/network-boundary/src/build-fetch-allowlist.ts",
  "packages/network-boundary/src/unlisted-transports.json",
  "packages/network-boundary/src/transport-removal.ts",
  "packages/network-boundary/src/remove-transports.ts",
  "packages/network-boundary/src/shell-link.ts",
  "packages/network-boundary/src/bounded-json.ts",
  "packages/network-boundary/src/recovery-history.ts",
  "packages/network-boundary/src/height-range.ts",
  "packages/network-boundary/src/client.ts",
  "packages/network-boundary/src/worker-runtime.ts",
  "packages/network-boundary/src/request-validation.ts",
  "packages/secret-vault/src/worker-bootstrap.ts",
  "packages/wallet-recovery/src/watch-only.ts",
  "packages/wallet-recovery/src/watch-only/types.ts",
  "packages/wallet-recovery/src/watch-only/dash.ts",
  "packages/wallet-recovery/src/watch-only/dash-profile.ts",
  "packages/wallet-recovery/src/address-search.ts",
  "packages/wallet-recovery/src/local-search-admission.ts",
  "packages/wallet-recovery/src/local-search-queue.ts",
  "packages/wallet-recovery/src/local-search-self-test.ts",
  "packages/wallet-recovery/src/recovery-source.ts",
  "packages/wallet-recovery/src/matcher-types.ts",
  "packages/wallet-recovery/src/matcher-plan.ts",
  "packages/wallet-recovery/src/matcher-scope.ts",
  "packages/wallet-recovery/src/matcher-secrets.ts",
  "packages/wallet-recovery/src/phrase-address-search.ts",
  "packages/wallet-recovery/src/matcher-targets-dash.ts",
  "packages/wallet-recovery/src/matcher-targets.ts",
  "packages/recovery-backup/src/slip39.ts",
  "packages/recovery-backup/src/slip39-passphrase.ts",
  "packages/recovery-backup/src/slip39-restore-request.ts",
  "packages/recovery-backup/src/slip39-wordlist.ts",
  "packages/recovery-backup/src/codex32.ts",
  "packages/recovery-backup/src/sskr.ts",
  "packages/recovery-backup/src/sskr-groups.ts",
  "packages/recovery-backup/src/sskr-limits.ts",
  "packages/recovery-backup/src/gordian-envelope.ts",
  "packages/recovery-backup/src/seedqr.ts",
  "packages/recovery-backup/src/hidden-seedqr.ts",
  "packages/recovery-backup/src/hidden-seedqr-self-test.ts",
  "packages/recovery-backup/src/decoy-qr-text.ts",
  "packages/recovery-backup/src/decoy-samples.ts",
  "packages/recovery-backup/src/decoy-sample-data.ts",
  "packages/recovery-backup/src/self-test-decoy-qr-text.ts",
  "packages/recovery-backup/src/mnemocode.ts",
  "packages/recovery-backup/src/mnemocode-backup-check.ts",
  "packages/recovery-backup/src/mnemocode-marked-codes.ts",
  "packages/recovery-backup/src/mnemocode-input.ts",
  "packages/recovery-backup/src/mnemocode-reencoding.ts",
  "packages/recovery-backup/src/mhfe-check-result.ts",
  "packages/recovery-backup/src/mhfe-command.ts",
  "packages/recovery-backup/src/mhfe-input-text.ts",
  "packages/recovery-backup/src/mhfe-repair-choices.ts",
  "packages/recovery-backup/src/mnemocode-cards.ts",
  "packages/recovery-backup/src/mnemocode-disclosure.ts",
  "packages/recovery-backup/src/mnemocode-heirs.ts",
  "packages/recovery-backup/src/mnemocode-engine.ts",
  "packages/recovery-backup/src/mnemocode-module.ts",
  "packages/recovery-backup/src/mnemocode-facts.ts",
  "packages/recovery-backup/src/mnemocode-wallet.ts",
  "packages/recovery-backup/src/mnemocode-offered-coins.ts",
  "packages/recovery-backup/src/mnemonic-entries.ts",
  "packages/recovery-backup/src/fingerprint.ts",
  "packages/recovery-backup/src/mnemocode-search.ts",
  "packages/recovery-backup/src/mnemocode-shares.ts",
  "packages/recovery-backup/src/mnemocode-share-facts.ts",
  "packages/recovery-backup/src/mnemocode-stitch.ts",
  "packages/recovery-backup/src/mnemocode-share-set.ts",
  "packages/recovery-backup/src/mnemocode-reading.ts",
  "packages/recovery-backup/src/mnemocode-repair.ts",
  "packages/recovery-backup/src/mnemocode-files.ts",
  "packages/recovery-backup/src/mnemocode-hidden-qr.ts",
  "packages/recovery-backup/src/mnemocode-word-table.ts",
  "packages/recovery-backup/src/mnemocode-self-test.ts",
  "packages/recovery-backup/src/self-test.ts",
  "packages/recovery-backup/src/self-test-helpers.ts",
  "packages/recovery-backup/src/self-test-seedqr.ts",
  "packages/recovery-backup/src/self-test-mnemocode.ts",
  "packages/recovery-backup/src/self-test-mnemocode-cards.ts",
  "packages/recovery-backup/src/self-test-slip39.ts",
  "packages/recovery-backup/src/self-test-codex32.ts",
  "packages/recovery-backup/src/self-test-sskr.ts",
  "packages/recovery-backup/src/self-test-gordian-envelope.ts",
  "packages/recovery-backup/src/self-test-character-password.ts",
  "packages/recovery-codex32-wasm/generated/recovery_codex32_wasm.js",
  "packages/recovery-codex32-wasm/generated/recovery_codex32_wasm_bg.wasm",
  "packages/recovery-envelope-wasm/generated/recovery_envelope_wasm.js",
  "packages/recovery-envelope-wasm/generated/recovery_envelope_wasm_bg.wasm",
  "packages/recovery-mhfe-wasm/generated/core/argon2-mt.js",
  "packages/recovery-mhfe-wasm/generated/core/argon2-st.js",
  "packages/recovery-mhfe-wasm/generated/core/client.js",
  "packages/recovery-mhfe-wasm/generated/passwords/passwords.js",
  "packages/recovery-mhfe-wasm/generated/repair/repair.js",
  "packages/recovery-mhfe-wasm/generated/runtime/mhfe.wasm",
  "packages/recovery-mhfe-wasm/generated/runtime/runtime.js",
  "packages/recovery-mhfe-wasm/generated/runtime/worker.js",
  "packages/recovery-mhfe-wasm/generated/wallet/wallet.js",
]);

const MNEMOCODE_MARKER = "packages/recovery-mnemocode-wasm/";
let dashMnemoCodeFiles;
/**
 * The Dash Deriver's MnemoCode file and the Scanner's, which hold no coin but Dash; never the
 * multi-chain Deriver's. Read from MnemoCode's record when a graph is first checked.
 */
function isDashMnemoCodeFile(path) {
  dashMnemoCodeFiles ??= new Set(
    mnemocodeWasmFiles().filter((file) => !file.includes("/generated/multi-chain/key-derivation/")),
  );
  return dashMnemoCodeFiles.has(path);
}

/**
 * Refuses a bundle graph (`inputs`, its module paths) of the Dash Community Edition that holds a
 * module of another coin or of a package that edition leaves out; `label` names the bundle in the
 * error.
 */
export function assertDashOnlyGraph(inputs, label) {
  const normalized = inputs.map((input) => input.replaceAll("\\", "/").replace(/^\.\//u, ""));
  const unexpected = normalized.filter((input) => {
    const packageMarker = "packages/coin-protocols/src/coins/";
    const packageIndex = input.indexOf(packageMarker);
    if (packageIndex >= 0) {
      const relative = input.slice(packageIndex + packageMarker.length);
      return !(
        relative === "registry-base.ts" ||
        relative === "derivation-branches.ts" ||
        relative === "derivation-request.ts" ||
        relative === "derivation-input.ts" ||
        relative === "derivation-stream.ts" ||
        relative === "embedded-derivation.ts" ||
        // The multisig script and wallet builder name no coin; each coin brings its own scheme.
        relative === "multisig-wallet.ts" ||
        // The message signers' router names no coin; each coin brings its own standards.
        relative === "message-signing.ts" ||
        relative === "dash-registry.ts" ||
        relative === "dash-community-registry-profile.ts" ||
        relative === "dash-runtime-registry.ts" ||
        relative === "adapters/dash.ts" ||
        relative.startsWith("dash/")
      );
    }
    const newPackageMarkers = [
      "packages/public-data-providers/src/",
      "packages/secret-boundary/src/",
      "packages/network-boundary/src/",
      "packages/secret-vault/src/",
      "packages/wallet-recovery/src/",
      "packages/recovery-backup/src/",
      "packages/recovery-codex32-wasm/generated/",
      "packages/recovery-envelope-wasm/generated/",
      "packages/recovery-mhfe-wasm/generated/",
    ];
    const mnemocodeIndex = input.indexOf(MNEMOCODE_MARKER);
    if (mnemocodeIndex >= 0) return !isDashMnemoCodeFile(input.slice(mnemocodeIndex));
    for (const marker of newPackageMarkers) {
      const markerIndex = input.indexOf(marker);
      if (markerIndex >= 0) return !DASH_SHARED_INPUTS.has(input.slice(markerIndex));
    }
    const appMarker = "apps/discovery-scanner/src/coins/";
    const appIndex = input.indexOf(appMarker);
    if (appIndex >= 0) {
      const relative = input.slice(appIndex + appMarker.length);
      return !(
        relative === "registry.ts" ||
        relative === "custom-path.ts" ||
        // The heights a proof names, which every coin's scanner reports alike.
        relative === "height-range.ts" ||
        relative.startsWith("dash/")
      );
    }
    return input.endsWith("packages/verification/src/derivation-self-test.ts");
  });
  if (unexpected.length > 0) {
    throw new Error(
      `${label} graph contains inputs outside the Dash allowlist: ${unexpected.join(", ")}`,
    );
  }
}

/** The profiles a browser suite runs: every profile, or the one BROWSER_PROFILE names. */
export function browserSuiteProfiles(env = process.env) {
  return Object.values(BUILD_PROFILES).filter(
    (profile) => !env.BROWSER_PROFILE || env.BROWSER_PROFILE === profile.id,
  );
}
