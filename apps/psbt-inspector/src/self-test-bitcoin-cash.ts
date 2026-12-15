// Known answers of the Inspector's features for Bitcoin Cash, from public vectors: Bitcoin Cash
// Node's rpc_psbt.json, Electron Cash's message signature, wallet-core's address of the key 0x46 ×
// 32, and BIP67's sortedmulti vector, whose Bitcoin Cash addresses
// test/oracles/inspector_coins_oracle.py computes.
import { decryptBip38Key } from "./bip38-decryptor.js";
import { hexToBytes } from "@ckd/core/crypto.js";
import { decodeDescriptor } from "./descriptor.js";
import { verifySignedMessage } from "./message-verifier.js";
import { buildConcreteMultisigWallet } from "./multisig-wallet.js";
import { buildPolicy } from "./policy.js";
import { describeScript, parsePsbt } from "./psbt.js";
import { decodeScript } from "./script.js";
import { analyzeInputSigning } from "./signing-commitments.js";
import {
  BIP38_KEY,
  BIP38_PASSPHRASE,
  BIP67_KEYS,
  BIP67_SCRIPT,
  DESCRIPTOR_VECTOR,
  expectRefused,
  expectSame,
  type InspectorCheck,
  expectBip38Encryption,
} from "./self-test-checks.js";
import {
  BITCOIN_CASH_BIP38,
  BITCOIN_CASH_BIP67,
  BITCOIN_CASH_NODE_PSBTS,
  BITCOIN_CASH_WALLET_CORE,
  ELECTRON_CASH_MESSAGE,
} from "./self-test-vectors-bitcoin-cash.js";

export const bitcoinCashPsbtDecoder: InspectorCheck = {
  name: "Bitcoin Cash PSBT decoding",
  run() {
    const vectors = BITCOIN_CASH_NODE_PSBTS;
    const parsed = parsePsbt(vectors.valid0, "bitcoin-cash");
    expectSame("Bitcoin Cash input UTXO", parsed.inputValues[0], vectors.valid0Input);
    expectSame("Bitcoin Cash UTXO binding", parsed.inputUtxos[0]?.binding, "output-only");
    expectSame("Bitcoin Cash fee", parsed.fee, vectors.valid0Fee);
    vectors.valid0Outputs.forEach((address, index) => {
      const script = parsed.transaction?.outputs[index]?.script ?? new Uint8Array();
      expectSame(
        `Bitcoin Cash output ${index} CashAddr`,
        describeScript(script, "bitcoin-cash", "mainnet").address,
        address,
      );
    });
    const signing = analyzeInputSigning(parsePsbt(vectors.valid2, "bitcoin-cash"), 0);
    expectSame("Bitcoin Cash FORKID sighash", signing.sighash.label, "SIGHASH_ALL | FORKID");
    // A whole previous transaction where Bitcoin Cash Node reads one output is refused.
    expectRefused("Bitcoin Cash UTXO refusal", () => parsePsbt(vectors.invalid1, "bitcoin-cash"));
  },
};

export const bitcoinCashScriptDecoder: InspectorCheck = {
  name: "Bitcoin Cash Script decoding",
  run() {
    const { wrappers } = decodeScript(BIP67_SCRIPT, "bitcoin-cash", "mainnet", "spending");
    expectSame(
      "Bitcoin Cash P2SH CashAddr of a Script",
      wrappers[0]?.address,
      BITCOIN_CASH_BIP67.p2sh,
    );
    expectSame("Bitcoin Cash legacy P2SH form", wrappers[1]?.address, BITCOIN_CASH_BIP67.legacy);
    const key = describeScript(
      hexToBytes(`76a914${BITCOIN_CASH_WALLET_CORE.keyHash}88ac`),
      "bitcoin-cash",
      "mainnet",
    );
    expectSame("Bitcoin Cash P2PKH CashAddr", key.address, BITCOIN_CASH_WALLET_CORE.address);
    expectSame(
      "Bitcoin Cash legacy P2PKH form",
      key.otherForm?.address,
      BITCOIN_CASH_WALLET_CORE.legacy,
    );
  },
};

/** BIP380's checksum vector, for a build whose descriptor decoder has neither Bitcoin nor Dash. */
export const bitcoinCashDescriptorDecoder: InspectorCheck = {
  name: "Descriptor checksum",
  run() {
    expectSame(
      "descriptor checksum",
      decodeDescriptor(DESCRIPTOR_VECTOR.text, { chain: "bitcoin-cash" }).checksum,
      DESCRIPTOR_VECTOR.checksum,
    );
    expectRefused("descriptor checksum refusal", () =>
      decodeDescriptor(DESCRIPTOR_VECTOR.refused, { chain: "bitcoin-cash" }),
    );
  },
};

export const bitcoinCashPolicyBuilder: InspectorCheck = {
  name: "Bitcoin Cash BIP67 multisig policy",
  run() {
    const policy = buildPolicy({
      chain: "bitcoin-cash",
      network: "testnet",
      required: 2,
      publicKeys: BIP67_KEYS,
      keyOrder: "bip67",
      lockKind: "none",
      lockValue: 0,
      bitcoinWrapper: "p2sh",
    });
    expectSame("Bitcoin Cash BIP67 address", policy.address, BITCOIN_CASH_BIP67.testnetP2sh);
  },
};

export const bitcoinCashMultisigWallet: InspectorCheck = {
  name: "Bitcoin Cash BIP67 multisig wallet",
  run() {
    const wallet = buildConcreteMultisigWallet({
      chain: "bitcoin-cash",
      network: "mainnet",
      required: 2,
      publicKeys: BIP67_KEYS,
      keyOrder: "bip67",
      wrapper: "p2sh",
    });
    expectSame("Bitcoin Cash multisig wallet address", wallet.address, BITCOIN_CASH_BIP67.p2sh);
  },
};

export const bitcoinCashMessageVerification: InspectorCheck = {
  name: "Bitcoin Cash compact message verification",
  async run() {
    const { cashAddr, legacy, message, signature } = ELECTRON_CASH_MESSAGE;
    for (const address of [cashAddr, legacy]) {
      const verify = (text: string) =>
        verifySignedMessage(address, text, signature, "bitcoin-cash", "mainnet");
      expectSame("Bitcoin Cash compact signature", (await verify(message)).valid, true);
      // The check must also refuse: the same signature of another message is not valid.
      expectSame("Bitcoin Cash compact refusal", (await verify(`${message}!`)).valid, false);
    }
  },
};

/** BIP38's scrypt takes a noticeable moment, so it runs in the full self-test only. */
export const bitcoinCashBip38Decrypt: InspectorCheck = {
  name: "Bitcoin Cash BIP38 decryption and encryption",
  async run() {
    const decrypted = await decryptBip38Key(
      BITCOIN_CASH_BIP38.encrypted,
      BIP38_PASSPHRASE,
      "bitcoin-cash",
      "mainnet",
    );
    expectSame("Bitcoin Cash BIP38 key", decrypted.privateKeyHex, BIP38_KEY);
    expectSame("Bitcoin Cash BIP38 address", decrypted.address, BITCOIN_CASH_BIP38.address);
    expectSame(
      "Bitcoin Cash BIP38 legacy address",
      decrypted.otherForm?.address,
      BITCOIN_CASH_BIP38.legacy,
    );
    expectSame("Bitcoin Cash BIP38 WIF", decrypted.wif, BITCOIN_CASH_BIP38.wif);
    await expectBip38Encryption("Bitcoin Cash", "bitcoin-cash", BITCOIN_CASH_BIP38.encrypted);
  },
};
