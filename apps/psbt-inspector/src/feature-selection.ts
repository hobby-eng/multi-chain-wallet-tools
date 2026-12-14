import { installBip38Feature } from "./bip38-feature.js";
import { installMessageVerificationFeature } from "./message-verification-feature.js";
import { installMultisigWalletFeature } from "./multisig-wallet-feature.js";
import { installPolicyBuilderFeature } from "./policy-builder-feature.js";
import { installPsbtDecoderFeature } from "./psbt-decoder-feature.js";
import { installScriptDecoderFeature } from "./script-decoder-feature.js";
import type { SelectedSelfTests } from "./self-test.js";
import * as bitcoin from "./self-test-bitcoin.js";
import * as bitcoinCash from "./self-test-bitcoin-cash.js";
import * as dash from "./self-test-dash.js";
import * as dogecoin from "./self-test-dogecoin.js";
import * as litecoin from "./self-test-litecoin.js";

export function installSelectedPsbtFeatures(): void {
  installPsbtDecoderFeature();
  installScriptDecoderFeature({ script: true, descriptor: true });
  installPolicyBuilderFeature();
  installMultisigWalletFeature();
  installMessageVerificationFeature();
  installBip38Feature();
}

/** Every feature's known answers for every coin, as the build composes them for a selection. */
export function selectedSelfTests(): SelectedSelfTests {
  return {
    startup: [
      bitcoin.bitcoinPsbtDecoder,
      bitcoinCash.bitcoinCashPsbtDecoder,
      dash.dashPsbtDecoder,
      dogecoin.dogecoinPsbtDecoder,
      litecoin.litecoinPsbtDecoder,
      bitcoin.bitcoinScriptDecoder,
      bitcoinCash.bitcoinCashScriptDecoder,
      dash.dashScriptDecoder,
      dogecoin.dogecoinScriptDecoder,
      litecoin.litecoinScriptDecoder,
      bitcoin.bitcoinDescriptorDecoder,
      bitcoin.bitcoinPolicyBuilder,
      bitcoinCash.bitcoinCashPolicyBuilder,
      dash.dashPolicyBuilder,
      dogecoin.dogecoinPolicyBuilder,
      litecoin.litecoinPolicyBuilder,
      bitcoin.bitcoinMultisigWallet,
      bitcoinCash.bitcoinCashMultisigWallet,
      dash.dashMultisigWallet,
      litecoin.litecoinMultisigWallet,
      bitcoin.bitcoinMessageVerification,
      bitcoinCash.bitcoinCashMessageVerification,
      dash.dashMessageVerification,
      dogecoin.dogecoinMessageVerification,
      litecoin.litecoinMessageVerification,
    ],
    full: [
      bitcoin.bitcoinBip322Verification,
      bitcoin.bitcoinBip38Decrypt,
      bitcoinCash.bitcoinCashBip38Decrypt,
      dash.dashBip38Decrypt,
      dogecoin.dogecoinBip38Decrypt,
      litecoin.litecoinBip38Decrypt,
    ],
  };
}
