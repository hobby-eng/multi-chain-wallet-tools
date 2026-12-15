import { describe, expect, it } from "vitest";
import { Bip38Encrypter } from "../src/workers/bip38-encrypter.js";
import { bip38FullSelfTest } from "../src/workers/bip38-self-test.js";
import { BITCOIN_BIP38 } from "../src/workers/bip38-bitcoin.js";
import { BITCOIN_CASH_BIP38 } from "../src/workers/bip38-bitcoin-cash.js";
import { DASH_BIP38 } from "../src/workers/bip38-dash.js";
import { DOGECOIN_BIP38 } from "../src/workers/bip38-dogecoin.js";
import { LITECOIN_BIP38 } from "../src/workers/bip38-litecoin.js";
import { runDashMasternodeFullSelfTest } from "../src/workers/masternode-self-test-dash.js";
import { runTonKeyFullSelfTest } from "../src/workers/ton-key-self-test.js";
import { runCardanoKeyFullSelfTest } from "../src/workers/cardano-key-self-test.js";
import { runZcashOrchardKeyFullSelfTest } from "../src/workers/zcash-orchard-key-self-test.js";
import { runZcashSaplingKeyFullSelfTest } from "../src/workers/zcash-sapling-key-self-test.js";
import { runBip85SelfTest } from "../src/workers/bip85-self-test.js";
import {
  runBip322FullSelfTest,
  runBitcoinMessageSigningSelfTest,
} from "../src/workers/message-signer-self-test-bitcoin.js";
import { runDashMessageSigningSelfTest } from "../src/workers/message-signer-self-test-dash.js";
import { MessageSigners } from "@ckd/coins/message-signing.js";
import { BITCOIN_MESSAGE_SIGNING } from "@ckd/coins/bitcoin/message-signing.js";
import { DASH_MESSAGE_SIGNING } from "@ckd/coins/dash/message-signing.js";
import { runSilentPaymentSelfTest } from "../src/workers/silent-payment-self-test.js";
import type { FeatureFunctions } from "../src/workers/worker-runtime.js";

/** The functions a build with Bitcoin and Dash composes, and those of a build with Dash alone. */
const bothSigners = new MessageSigners([BITCOIN_MESSAGE_SIGNING, DASH_MESSAGE_SIGNING]);
const dashSigners = new MessageSigners([DASH_MESSAGE_SIGNING]);
const allBip38 = new Bip38Encrypter([
  [BITCOIN_BIP38, ["bitcoin-legacy"]],
  [DASH_BIP38, ["dash-core", "dash-legacy-mobile", "dash-core-coinjoin"]],
  [LITECOIN_BIP38, ["litecoin-legacy"]],
  [DOGECOIN_BIP38, ["dogecoin"]],
  [BITCOIN_CASH_BIP38, ["bitcoin-cash", "bitcoin-cash-coin-type-0"]],
]);
const dashBip38 = new Bip38Encrypter([[DASH_BIP38, ["dash-core"]]]);
const multiCoin: FeatureFunctions = {
  signDerivedMessage: bothSigners.sign,
  verifyDerivedMessage: bothSigners.verify,
  encryptDerivedP2pkhKey: allBip38.encrypt,
};
const dashOnly: FeatureFunctions = {
  signDerivedMessage: dashSigners.sign,
  verifyDerivedMessage: dashSigners.verify,
  encryptDerivedP2pkhKey: dashBip38.encrypt,
};

describe("the known answers of the Deriver's optional features", () => {
  it("pass at startup: BIP85, Silent Payments and each coin's compact message signature", async () => {
    expect(runBip85SelfTest().checks).toEqual(["BIP85 BIP39 / WIF / XPRV / HEX"]);
    expect((await runSilentPaymentSelfTest()).checks).toEqual(["Silent Payments / BIP352"]);
    expect((await runBitcoinMessageSigningSelfTest(multiCoin)).checks).toEqual([
      "Bitcoin compact message signature",
    ]);
    // A build with both coins checks Dash through its own signer, the one its worker uses.
    for (const features of [multiCoin, dashOnly])
      expect((await runDashMessageSigningSelfTest(features)).checks).toEqual([
        "Dash compact message signature",
      ]);
  });

  it("pass in the full self-test: BIP-322 and each coin's BIP38", async () => {
    expect((await runBip322FullSelfTest(multiCoin)).checks).toEqual([
      "BIP-322 simple signature vector",
    ]);
    expect((await bip38FullSelfTest(allBip38)(multiCoin)).checks).toEqual([
      "BIP38 Bitcoin encryption vector",
      "BIP38 Dash encryption vector",
      "BIP38 Litecoin encryption vector",
      "BIP38 Dogecoin encryption vector",
      "BIP38 Bitcoin Cash encryption vector",
    ]);
    expect((await bip38FullSelfTest(dashBip38)(dashOnly)).checks).toEqual([
      "BIP38 Dash encryption vector",
    ]);
    expect((await runDashMasternodeFullSelfTest()).checks).toEqual([
      "Dash masternode owner, voting, BLS operator and Ed25519 Platform node keys",
    ]);
    expect(runTonKeyFullSelfTest().checks).toEqual([
      "TON phrase key · PBKDF2-SHA512, 100,000 iterations",
    ]);
    expect(runCardanoKeyFullSelfTest().checks).toEqual([
      "Cardano addresses of 15- and 24-word Icarus roots · cardano-serialization-lib",
      "Cardano base addresses under Icarus, Icarus-Trezor and Ledger · Trezor",
      "Cardano address encodings · CIP-19",
      "Cardano account and address keys · cardano-addresses",
      "Cardano stake address · CIP-11",
    ]);
    expect(runZcashSaplingKeyFullSelfTest().checks).toEqual([
      "Zcash ZIP-32 Sapling keys of four hardened paths · zcash-test-vectors",
      "Zcash Sapling key components · zcash-test-vectors",
      "Zcash unified addresses and viewing keys of Sapling accounts · ZIP-316 vectors",
      "Zcash F4Jumble · ZIP-316 vectors",
      "Zcash viewing keys of the Swift SDK and addresses of the Android SDK's phrase",
      "Zcash Sapling ownership: the Android SDK's receiver found at j = 1 by its account's keys, a forged one by none",
      "Zcash Sapling extended spending key text · own value",
    ]);
    expect(runZcashOrchardKeyFullSelfTest().checks).toEqual([
      "Zcash Orchard receivers of the unified address vectors · ZIP-316 vectors",
      "Zcash unified viewing keys with Orchard items · ZIP-316 vectors",
      "Zcash viewing key of the Swift SDK and address of the Android SDK, with Orchard",
      "Zcash Orchard ownership: the Android SDK's receiver found at j = 1, a forged one and an invalid one not found",
    ]);
  }, 60_000);

  it("fail when the composed function gives another answer, or is missing", async () => {
    const wrongSigner: FeatureFunctions = {
      ...multiCoin,
      signDerivedMessage: async (...request) => ({
        ...(await bothSigners.sign(...request)),
        signature: "H".padEnd(88, "A"),
      }),
    };
    await expect(runBitcoinMessageSigningSelfTest(wrongSigner)).rejects.toThrow(
      /Bitcoin compact message signature/u,
    );
    // A verifier that accepts every signature must fail the refusal check.
    const lenientVerifier: FeatureFunctions = {
      ...multiCoin,
      verifyDerivedMessage: async () => true,
    };
    await expect(runBitcoinMessageSigningSelfTest(lenientVerifier)).rejects.toThrow(
      /Bitcoin compact refusal of another message/u,
    );
    await expect(
      runDashMessageSigningSelfTest({ ...dashOnly, verifyDerivedMessage: async () => true }),
    ).rejects.toThrow(/Dash compact refusal of another message/u);
    await expect(
      runDashMessageSigningSelfTest({ signDerivedMessage: dashSigners.sign }),
    ).rejects.toThrow(/verification is not composed/u);
    await expect(runDashMessageSigningSelfTest({})).rejects.toThrow(/not composed/u);
    await expect(bip38FullSelfTest(dashBip38)({})).rejects.toThrow(/not composed/u);
    // A Litecoin key encrypted for Bitcoin's address carries another salt, and fails Litecoin's check.
    const bitcoinForLitecoin = new Bip38Encrypter([[BITCOIN_BIP38, ["litecoin-legacy"]]]);
    await expect(
      bip38FullSelfTest(new Bip38Encrypter([[LITECOIN_BIP38, ["litecoin-legacy"]]]))({
        encryptDerivedP2pkhKey: bitcoinForLitecoin.encrypt,
      }),
    ).rejects.toThrow(/BIP38 Litecoin/u);
    await expect(
      dashBip38.encrypt(new Uint8Array(32).fill(1), "litecoin-legacy", "mainnet", "x"),
    ).rejects.toThrow(/no BIP38 encryption for this result/u);
  });
});
