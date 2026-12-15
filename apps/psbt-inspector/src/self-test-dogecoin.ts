// Known answers of the Inspector's features for Dogecoin: a PSBT built from public data, wallet-
// core's address of the key 0x46 × 32, BIP67's sortedmulti vector and bitcoinjs-message's Dogecoin
// signature. test/oracles/inspector_coins_oracle.py computes the values no publication gives.
import { decryptBip38Key } from "./bip38-decryptor.js";
import { verifySignedMessage } from "./message-verifier.js";
import { buildPolicy } from "./policy.js";
import { describeScript, parsedTransactionId, parsePsbt } from "./psbt.js";
import { decodeScript } from "./script.js";
import {
  BIP38_KEY,
  BIP38_PASSPHRASE,
  BIP67_KEYS,
  BIP67_SCRIPT,
  PSBT_V2_WITHOUT_MAPS,
  expectRefused,
  expectSame,
  type InspectorCheck,
  expectBip38Encryption,
} from "./self-test-checks.js";
import {
  BITCOINJS_DOGECOIN_MESSAGE,
  DOGECOIN_BIP38,
  DOGECOIN_BIP67,
  DOGECOIN_PSBT,
  DOGECOIN_WALLET_CORE_ADDRESS,
} from "./self-test-vectors-dogecoin.js";

export const dogecoinPsbtDecoder: InspectorCheck = {
  name: "Dogecoin PSBT decoding",
  run() {
    const parsed = parsePsbt(DOGECOIN_PSBT.psbt, "dogecoin");
    const transaction = parsed.transaction;
    expectSame(
      "Dogecoin transaction ID",
      transaction && parsedTransactionId(transaction),
      DOGECOIN_PSBT.transactionId,
    );
    expectSame("Dogecoin UTXO binding", parsed.inputUtxos[0]?.binding, "non-witness");
    expectSame("Dogecoin fee", parsed.fee, DOGECOIN_PSBT.fee);
    const output = transaction?.outputs[0]?.script ?? new Uint8Array();
    expectSame(
      "Dogecoin P2PKH address",
      describeScript(output, "dogecoin", "mainnet").address,
      DOGECOIN_WALLET_CORE_ADDRESS,
    );
    // libdogecoin implements version 0 only.
    expectRefused("Dogecoin PSBT v2 refusal", () => parsePsbt(PSBT_V2_WITHOUT_MAPS, "dogecoin"));
  },
};

export const dogecoinScriptDecoder: InspectorCheck = {
  name: "Dogecoin Script decoding",
  run() {
    const { wrappers } = decodeScript(BIP67_SCRIPT, "dogecoin", "mainnet", "spending");
    expectSame("Dogecoin P2SH address of a Script", wrappers[0]?.address, DOGECOIN_BIP67.p2sh);
    expectSame("Dogecoin has no P2WSH", wrappers.length, 1);
  },
};

export const dogecoinPolicyBuilder: InspectorCheck = {
  name: "Dogecoin BIP67 multisig policy",
  run() {
    const request = {
      chain: "dogecoin",
      network: "testnet",
      required: 2,
      publicKeys: BIP67_KEYS,
      keyOrder: "bip67",
      lockKind: "none",
      lockValue: 0,
      bitcoinWrapper: "p2sh",
    } as const;
    expectSame("Dogecoin BIP67 address", buildPolicy(request).address, DOGECOIN_BIP67.testnetP2sh);
    // Dogecoin enforces no relative lock, so a CSV branch is refused.
    const relative = { ...request, lockKind: "relative-blocks", lockValue: 144 } as const;
    expectRefused("Dogecoin relative lock refusal", () => buildPolicy(relative));
  },
};

export const dogecoinMessageVerification: InspectorCheck = {
  name: "Dogecoin compact message verification",
  async run() {
    const { address, message, signature } = BITCOINJS_DOGECOIN_MESSAGE;
    const verify = (text: string) =>
      verifySignedMessage(address, text, signature, "dogecoin", "mainnet");
    expectSame("Dogecoin compact signature", (await verify(message)).valid, true);
    // The check must also refuse: the same signature of another message is not valid.
    expectSame("Dogecoin compact refusal", (await verify("Vires is numeris")).valid, false);
  },
};

/** BIP38's scrypt takes a noticeable moment, so it runs in the full self-test only. */
export const dogecoinBip38Decrypt: InspectorCheck = {
  name: "Dogecoin BIP38 decryption and encryption",
  async run() {
    const decrypted = await decryptBip38Key(
      DOGECOIN_BIP38.encrypted,
      BIP38_PASSPHRASE,
      "dogecoin",
      "mainnet",
    );
    expectSame("Dogecoin BIP38 key", decrypted.privateKeyHex, BIP38_KEY);
    expectSame("Dogecoin BIP38 address", decrypted.address, DOGECOIN_BIP38.address);
    expectSame("Dogecoin BIP38 WIF", decrypted.wif, DOGECOIN_BIP38.wif);
    await expectBip38Encryption("Dogecoin", "dogecoin", DOGECOIN_BIP38.encrypted);
  },
};
