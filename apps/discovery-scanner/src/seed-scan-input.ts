import { parseInteger } from "@ckd/core/validation.js";
import { typedSeeds, type TypedSeedFields } from "./typed-candidates.js";
import type { RecoveryInputSnapshot } from "./view.js";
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

export function recoveryScanConfig(snapshot: RecoveryInputSnapshot): RecoveryScanConfig {
  return {
    network: snapshot.network === "testnet" ? "testnet" : "mainnet",
    account: parseInteger(snapshot.account, "Account", 0),
    scanCore: snapshot.scanCore,
    coreReceiveCount: parseInteger(snapshot.coreReceiveCount, "Core receive count", 0),
    coreChangeCount: parseInteger(snapshot.coreChangeCount, "Core change count", 0),
    scanCustomPath: snapshot.scanCustomPath,
    customPathTemplate: snapshot.customPathTemplate.trim(),
    ...(snapshot.scanCustomPath && snapshot.scanCustomRange
      ? { customPathRangeEnd: snapshot.customPathRangeEnd.trim() }
      : {}),
    customPathFormat: snapshot.customPathFormat,
    customPathCount: parseInteger(snapshot.customPathCount, "Custom path address count", 1),
    scanLegacyCore: snapshot.scanLegacyCore,
    legacyCoreCount: parseInteger(snapshot.legacyCoreCount, "Legacy Core address count", 0),
    scanCoinJoin: snapshot.scanCoinJoin,
    coinJoinExternalCount: parseInteger(
      snapshot.coinJoinExternalCount,
      "Dash Mobile CoinJoin · DIP9 external address count",
      0,
    ),
    coinJoinInternalCount: parseInteger(
      snapshot.coinJoinInternalCount,
      "Dash Mobile CoinJoin · DIP9 internal address count",
      0,
    ),
    scanIdentityFunding: snapshot.scanIdentityFunding,
    identityFundingCount: parseInteger(
      snapshot.identityFundingCount,
      "Registration funding keys to compare",
      0,
    ),
    scanProviderCollateral: snapshot.scanProviderCollateral,
    providerCollateralCount: parseInteger(
      snapshot.providerCollateralCount,
      "Provider collateral/holdings address count",
      0,
    ),
    scanPlatformAddresses: snapshot.scanPlatformAddresses,
    platformAddressCount: parseInteger(snapshot.platformAddressCount, "Platform address count", 0),
    scanPlatformIdentities: snapshot.scanPlatformIdentities,
    identityStartIndex: parseInteger(snapshot.identityStartIndex, "Identity start index", 0),
    identityGapLimit: parseInteger(snapshot.identityGapLimit, "Identity gap limit", 1),
    identityScanLimit: parseInteger(snapshot.identityScanLimit, "Identity scan limit", 1),
    includeUsedZeroBalance: snapshot.includeUsedZeroBalance,
    scanShieldedPool: snapshot.scanShieldedPool,
  };
}

export function wipeRecoverySeedInputs(inputs: RecoverySeedInput[]): void {
  for (const input of inputs) {
    input.mnemonic = "";
    input.passphrase = "";
  }
}
