import { parseInteger } from "@ckd/core/validation.js";
import { typedSeeds, type TypedSeedFields } from "./typed-candidates.js";
import type { RecoveryInputSnapshot, RecoveryScanSettings } from "./view.js";
import type { RecoveryInputMode, RecoveryScanConfig, RecoverySeedInput } from "./types.js";

/**
 * The seed inputs of a scan of one coin, each phrase checked: the typed seeds, or in Batch mode the
 * MnemoCode candidate list that stands in for the typed lines.
 */
export function createRecoverySeedInputs(
  snapshot: TypedSeedFields & Pick<RecoveryInputSnapshot, "candidateList">,
  inputMode: RecoveryInputMode,
  assertValidMnemonic: (value: string) => string,
): RecoverySeedInput[] {
  // A candidate list's phrases are valid by its format.
  if (inputMode === "batch" && snapshot.candidateList !== undefined)
    return snapshot.candidateList.inputs();
  const inputs = typedSeeds(snapshot, inputMode).map(({ line, mnemonic, passphrase }, index) => ({
    id: `seed-${index + 1}`,
    label:
      line === undefined
        ? `Seed phrase #${index + 1}`
        : `Seed phrase #${index + 1} · source line ${line}`,
    mnemonic: assertValidMnemonic(mnemonic),
    passphrase,
  }));
  if (inputs.length === 0) throw new Error("Enter at least one BIP39 seed phrase in batch mode.");
  return inputs;
}

/**
 * A count that its part of the scan reads (`scanned`), parsed; 0 for a part the scan leaves out,
 * whose field keeps its value and takes no part (AUD-042-UI001).
 */
function countWhen(scanned: boolean, text: string, label: string, minimum = 0): number {
  return scanned ? parseInteger(text, label, minimum) : 0;
}

/** The custom path's settings, read only while it is scanned; a stale range end is ignored too. */
function customPathConfig(
  settings: RecoveryScanSettings,
): Pick<
  RecoveryScanConfig,
  | "scanCustomPath"
  | "customPathTemplate"
  | "customPathRangeEnd"
  | "customPathFormat"
  | "customPathCount"
> {
  if (!settings.scanCustomPath) return { scanCustomPath: false };
  return {
    scanCustomPath: true,
    customPathTemplate: settings.customPathTemplate.trim(),
    ...(settings.scanCustomRange ? { customPathRangeEnd: settings.customPathRangeEnd.trim() } : {}),
    customPathFormat: settings.customPathFormat,
    customPathCount: parseInteger(settings.customPathCount, "Custom path address count", 1),
  };
}

/**
 * The config of a seed scan with the page's `settings`: the one parse that the estimate and the
 * scan share. Each optional part's settings are read only while that part is scanned.
 */
export function recoveryScanConfig(settings: RecoveryScanSettings): RecoveryScanConfig {
  const identities = settings.scanPlatformIdentities;
  return {
    network: settings.network === "testnet" ? "testnet" : "mainnet",
    account: parseInteger(settings.account, "Account", 0),
    scanCore: settings.scanCore,
    coreReceiveCount: parseInteger(settings.coreReceiveCount, "Core receive count", 0),
    coreChangeCount: parseInteger(settings.coreChangeCount, "Core change count", 0),
    ...customPathConfig(settings),
    scanLegacyCore: settings.scanLegacyCore,
    legacyCoreCount: countWhen(
      settings.scanLegacyCore,
      settings.legacyCoreCount,
      "Legacy Core address count",
    ),
    scanCoinJoin: settings.scanCoinJoin,
    coinJoinExternalCount: countWhen(
      settings.scanCoinJoin,
      settings.coinJoinExternalCount,
      "Dash Mobile CoinJoin · DIP9 external address count",
    ),
    coinJoinInternalCount: countWhen(
      settings.scanCoinJoin,
      settings.coinJoinInternalCount,
      "Dash Mobile CoinJoin · DIP9 internal address count",
    ),
    scanIdentityFunding: settings.scanIdentityFunding,
    identityFundingCount: countWhen(
      settings.scanIdentityFunding,
      settings.identityFundingCount,
      "Registration funding keys to compare",
    ),
    scanProviderCollateral: settings.scanProviderCollateral,
    providerCollateralCount: countWhen(
      settings.scanProviderCollateral,
      settings.providerCollateralCount,
      "Provider collateral/holdings address count",
    ),
    scanPlatformAddresses: settings.scanPlatformAddresses,
    platformAddressCount: countWhen(
      settings.scanPlatformAddresses,
      settings.platformAddressCount,
      "Platform address count",
    ),
    scanPlatformIdentities: identities,
    identityStartIndex: countWhen(identities, settings.identityStartIndex, "Identity start index"),
    identityGapLimit: countWhen(identities, settings.identityGapLimit, "Identity gap limit", 1),
    identityScanLimit: countWhen(identities, settings.identityScanLimit, "Identity scan limit", 1),
    includeUsedZeroBalance: settings.includeUsedZeroBalance,
    scanShieldedPool: settings.scanShieldedPool,
  };
}

export function wipeRecoverySeedInputs(inputs: RecoverySeedInput[]): void {
  for (const input of inputs) {
    input.mnemonic = "";
    input.passphrase = "";
  }
}
