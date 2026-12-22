import { bech32m } from "@scure/base";
import { assertBatch, assertIndex, rootFromSeed } from "@ckd/core/bip32.js";
import { bytesToHex, concatBytes, encodeWif, hash160, wipe } from "@ckd/core/crypto.js";
import { getDashNetwork } from "@ckd/core/networks.js";
import {
  DASH_PLATFORM_HASH_BYTES,
  DASH_PLATFORM_P2PKH_TYPE,
  DASH_PLATFORM_P2PKH_LABEL,
} from "@ckd/core/dash-platform-address-facts.js";
import {
  field,
  paymentAddressField,
  type Bip32BatchOptions,
  type DerivationResult,
} from "@ckd/core/types.js";
import { bip32SummaryFields } from "../../bip32-summary.js";
import { DIP17_PAYMENT_CHAINS } from "./platform-paths.js";
import { DASH_PLATFORM_PATHS } from "./profiles.js";
import { Bip32Key } from "@ckd/core/bip32-key.js";

/**
 * The DIP18 Platform P2PKH address of a 20-byte public key hash: Bech32m of the type byte and hash
 * under `hrp` (`dash` or `tdash`). Throws on a hash of another length.
 * @help format-dash-platform-address
 * @help standard-bip350
 * @help standard-dip18
 */
export function encodePlatformP2pkh(publicKeyHash: Uint8Array, hrp: string): string {
  if (publicKeyHash.length !== DASH_PLATFORM_HASH_BYTES)
    throw new Error(`Platform P2PKH hash must be ${DASH_PLATFORM_HASH_BYTES} bytes.`);
  const payload = concatBytes(Uint8Array.of(DASH_PLATFORM_P2PKH_TYPE), publicKeyHash);
  return bech32m.encode(hrp, bech32m.toWords(payload));
}

/**
 * Dash Platform payment keys and addresses per DIP17 + DIP18.
 * @help coin-dash-platform
 */
export function deriveDashPlatform(options: Bip32BatchOptions): DerivationResult {
  const network = getDashNetwork(options.network);
  assertIndex(options.account, "Account");
  assertIndex(options.branch, "Key class");
  if (!DIP17_PAYMENT_CHAINS.some(({ keyClass }) => keyClass === options.branch)) {
    throw new Error("DIP17 Platform payment key class must be 0 (receive) or 1 (internal/change).");
  }
  assertBatch(options.start, options.count);

  using root = Bip32Key.take(rootFromSeed(options.seed, network.versions));
  const keyClassPath = DASH_PLATFORM_PATHS.branchPath(options);
  using keyClass = Bip32Key.take(root.node.derive(keyClassPath));
  const { fields: summary } = bip32SummaryFields(root.node, keyClass.node, keyClassPath, {
    accountPath: "DIP17 key-class path",
    accountXprv: "DIP17 key-class xprv",
    accountXpub: "DIP17 key-class xpub",
  });
  const rows = [];

  for (let offset = 0; offset < options.count; offset += 1) {
    const index = options.start + offset;
    const path = DASH_PLATFORM_PATHS.addressPath(options, index);
    using child = Bip32Key.take(keyClass.node.deriveChild(index));
    const privateKey = child.privateKey(path);
    const publicKey = child.publicKey(path);
    const publicKeyHash = hash160(publicKey);
    const address = encodePlatformP2pkh(publicKeyHash, network.platformHrp);
    const storagePayload = concatBytes(Uint8Array.of(0x00), publicKeyHash);
    const displayPayload = concatBytes(Uint8Array.of(DASH_PLATFORM_P2PKH_TYPE), publicKeyHash);

    rows.push({
      index,
      path,
      title: `Platform address #${index}`,
      basic: [
        paymentAddressField("address", "Dash Platform address", address),
        field("publicKey", "Compressed secp256k1 public key", bytesToHex(publicKey)),
        field(
          "privateKey",
          "Private key (raw 32-byte hex)",
          bytesToHex(privateKey),
          true,
          "DIP17 specifies the raw child private key and does not define a Platform-specific WIF format.",
        ),
      ],
      advanced: [
        field("path", "DIP17 derivation path", path),
        field("privateKeyHex", "Private key (hex)", bytesToHex(privateKey), true),
        field(
          "privateKeyWif",
          "Dash-compatible WIF transport encoding",
          encodeWif(privateKey, network.wif),
          true,
          "This losslessly encodes the secp256k1 secret but does not identify a Platform address or derivation path.",
        ),
        field("publicKeyHash", "HASH160(public key)", bytesToHex(publicKeyHash)),
        field("addressType", "DIP18 display type byte", DASH_PLATFORM_P2PKH_LABEL),
        field("displayPayload", "DIP18 display payload", bytesToHex(displayPayload)),
        field("storagePayload", "DPP storage payload", bytesToHex(storagePayload)),
        field("humanReadablePart", "Bech32m HRP", network.platformHrp),
        field("childXprv", "Child xprv", child.node.privateExtendedKey, true),
        field("childXpub", "Child xpub", child.node.publicExtendedKey),
      ],
    });
    wipe(publicKeyHash, storagePayload, displayPayload);
  }

  return {
    id: "dash-platform",
    title: "Dash Platform payments (DIP17 / DIP18)",
    networkLabel: `${network.label} Platform`,
    pathTemplate: `${keyClassPath}/i`,
    basicSummary: [],
    summary,
    rows,
    notices: [
      "Platform addresses are not Dash Core addresses. DIP17 uses a hardened key-class level and a non-hardened leaf index; receive uses class 0' and optional internal/change addresses use class 1'. These are separate hardened classes, not a BIP44 change level.",
    ],
  };
}
