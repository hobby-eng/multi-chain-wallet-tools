// Known answers of the Inspector's features for Litecoin, from public vectors: Litecoin Core's
// rpc_psbt.json and rpc_signmessage.py, wallet-core's address of the key 0x46 × 32, and BIP67's
// sortedmulti vector, whose Litecoin addresses test/oracles/inspector_coins_oracle.py computes.
import { decryptBip38Key } from "./bip38-decryptor.js";
import { hexToBytes } from "@ckd/core/crypto.js";
import { decodeDescriptor } from "./descriptor.js";
import { verifySignedMessage } from "./message-verifier.js";
import { buildConcreteMultisigWallet } from "./multisig-wallet.js";
import { buildPolicy, policyHex } from "./policy.js";
import { describeScript, parsePsbt } from "./psbt.js";
import { decodeScript } from "./script.js";
import {
  BIP38_KEY,
  BIP38_PASSPHRASE,
  BIP67_KEYS,
  BIP67_SCRIPT,
  DESCRIPTOR_VECTOR,
  PSBT_V2_WITHOUT_MAPS,
  expectRefused,
  expectSame,
  type InspectorCheck,
  expectBip38Encryption,
} from "./self-test-checks.js";
import {
  LITECOIN_BIP38,
  LITECOIN_BIP67,
  LITECOIN_CORE_MESSAGE,
  LITECOIN_CORE_PSBT,
  LITECOIN_WALLET_CORE,
} from "./self-test-vectors-litecoin.js";

export const litecoinPsbtDecoder: InspectorCheck = {
  name: "Litecoin PSBT decoding",
  run() {
    const parsed = parsePsbt(LITECOIN_CORE_PSBT.psbt, "litecoin");
    expectSame("Litecoin PSBT version", parsed.version, 0);
    expectSame("Litecoin PSBT outputs", parsed.outputs.length, 1);
    expectSame("Litecoin output value", parsed.outputValues[0], LITECOIN_CORE_PSBT.value);
    const output = parsed.transaction?.outputs[0]?.script ?? new Uint8Array();
    expectSame(
      "Litecoin P2SH output address",
      describeScript(output, "litecoin", "mainnet").address,
      LITECOIN_CORE_PSBT.address,
    );
    const witness = hexToBytes(`0014${LITECOIN_WALLET_CORE.keyHash}`);
    expectSame(
      "Litecoin P2WPKH address",
      describeScript(witness, "litecoin", "mainnet").address,
      LITECOIN_WALLET_CORE.address,
    );
    // Litecoin Core's format has no version 2: the version field is unknown, so the PSBT lacks
    // its unsigned transaction.
    expectRefused("Litecoin PSBT v2 refusal", () => parsePsbt(PSBT_V2_WITHOUT_MAPS, "litecoin"));
  },
};

export const litecoinScriptDecoder: InspectorCheck = {
  name: "Litecoin Script decoding",
  run() {
    const { wrappers } = decodeScript(BIP67_SCRIPT, "litecoin", "mainnet", "spending");
    expectSame("Litecoin P2SH address of a Script", wrappers[0]?.address, LITECOIN_BIP67.p2sh);
    expectSame("Litecoin old P2SH form", wrappers[1]?.address, LITECOIN_BIP67.oldP2sh);
    expectSame("Litecoin P2WSH address of a Script", wrappers[2]?.address, LITECOIN_BIP67.p2wsh);
  },
};

/** BIP380's checksum vector, for a build whose descriptor decoder has neither Bitcoin nor Dash. */
export const litecoinDescriptorDecoder: InspectorCheck = {
  name: "Descriptor checksum",
  run() {
    expectSame(
      "descriptor checksum",
      decodeDescriptor(DESCRIPTOR_VECTOR.text, { chain: "litecoin" }).checksum,
      DESCRIPTOR_VECTOR.checksum,
    );
    expectRefused("descriptor checksum refusal", () =>
      decodeDescriptor(DESCRIPTOR_VECTOR.refused, { chain: "litecoin" }),
    );
  },
};

export const litecoinPolicyBuilder: InspectorCheck = {
  name: "Litecoin BIP67 multisig policy",
  run() {
    const policy = buildPolicy({
      chain: "litecoin",
      network: "mainnet",
      required: 2,
      publicKeys: BIP67_KEYS,
      keyOrder: "bip67",
      lockKind: "none",
      lockValue: 0,
      bitcoinWrapper: "p2wsh",
    });
    expectSame("Litecoin BIP67 P2WSH address", policy.address, LITECOIN_BIP67.p2wsh);
    expectSame("Litecoin BIP67 witness script", policyHex(policy).redeemScript, BIP67_SCRIPT);
  },
};

export const litecoinMultisigWallet: InspectorCheck = {
  name: "Litecoin BIP67 multisig wallet",
  run() {
    const wallet = buildConcreteMultisigWallet({
      chain: "litecoin",
      network: "mainnet",
      required: 2,
      publicKeys: BIP67_KEYS,
      keyOrder: "bip67",
      wrapper: "p2sh",
    });
    expectSame("Litecoin multisig wallet address", wallet.address, LITECOIN_BIP67.p2sh);
  },
};

export const litecoinMessageVerification: InspectorCheck = {
  name: "Litecoin compact message verification",
  async run() {
    const { address, message, signature } = LITECOIN_CORE_MESSAGE;
    const verify = (text: string) =>
      verifySignedMessage(address, text, signature, "litecoin", "testnet");
    expectSame("Litecoin compact signature", (await verify(message)).valid, true);
    // The check must also refuse: the same signature of another message is not valid.
    expectSame("Litecoin compact refusal", (await verify(`${message}!`)).valid, false);
  },
};

/** BIP38's scrypt takes a noticeable moment, so it runs in the full self-test only. */
export const litecoinBip38Decrypt: InspectorCheck = {
  name: "Litecoin BIP38 decryption and encryption",
  async run() {
    const decrypted = await decryptBip38Key(
      LITECOIN_BIP38.encrypted,
      BIP38_PASSPHRASE,
      "litecoin",
      "mainnet",
    );
    expectSame("Litecoin BIP38 key", decrypted.privateKeyHex, BIP38_KEY);
    expectSame("Litecoin BIP38 address", decrypted.address, LITECOIN_BIP38.address);
    expectSame("Litecoin BIP38 WIF", decrypted.wif, LITECOIN_BIP38.wif);
    await expectBip38Encryption("Litecoin", "litecoin", LITECOIN_BIP38.encrypted);
  },
};
