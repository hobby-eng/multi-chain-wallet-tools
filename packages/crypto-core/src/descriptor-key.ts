import { HDKey, HARDENED_OFFSET } from "@scure/bip32";
import { bytesToHex, hexToBytes, secp256k1 } from "./crypto.js";
import { bip32VersionsFor } from "./networks.js";
import { defined } from "./defined.js";

type DescriptorNetwork = "mainnet" | "testnet" | "regtest";

/**
 * Whether a descriptor key is an xpub or tpub, with or without an origin, and so can stand for many
 * keys; a plain public key gives false. Shape only: validateDescriptorPublicKey checks it.
 */
export function isRangedDescriptorKey(value: string): boolean {
  return /(?:^|\])[xt]pub[1-9A-HJ-NP-Za-km-z]+/u.test(value.trim());
}

/**
 * Refuses a descriptor key unless it is a valid secp256k1 public key (or, with `allowXOnly`, an
 * x-only one) or an xpub or tpub of `network` whose steps derive; a key origin, when present, must
 * be valid too. Throws an Error that says which part failed.
 */
export function validateDescriptorPublicKey(
  value: string,
  network: DescriptorNetwork,
  options: { readonly allowXOnly?: boolean; readonly wildcardIndex?: number } = {},
): void {
  const normalized = value.trim().replaceAll("\\*", "*");
  const originMatch = /^\[([^\]]+)\](.+)$/u.exec(normalized);
  const key = originMatch?.[2] ?? normalized;
  validateOrigin(normalized);
  if (/^(02|03)[0-9a-fA-F]{64}$/u.test(key) || /^04[0-9a-fA-F]{128}$/u.test(key)) {
    try {
      secp256k1.Point.fromBytes(hexToBytes(key));
      return;
    } catch (cause) {
      throw new Error(
        `Invalid public key: the encoded secp256k1 point is not valid (${String(cause)}).`,
      );
    }
  }
  if (options.allowXOnly === true && /^[0-9a-fA-F]{64}$/u.test(key)) {
    try {
      secp256k1.Point.fromBytes(hexToBytes(`02${key}`));
      return;
    } catch (cause) {
      throw new Error(
        `Invalid public key: the x-only secp256k1 point is not valid (${String(cause)}).`,
      );
    }
  }
  if (/^[xt]pub/u.test(key)) {
    try {
      materializeDescriptorKey(normalized, network, 0, options.wildcardIndex ?? 0);
      return;
    } catch (cause) {
      throw new Error(`Invalid xpub: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }
  throw new Error(
    `Invalid public key: expected a valid ${options.allowXOnly === true ? "x-only or compressed " : ""}secp256k1 public key or xpub/tpub descriptor key.`,
  );
}

/**
 * The hex public key that a descriptor key stands for: a plain key as given, in lower case; an xpub
 * or tpub derived along its steps, taking branch `multipathChoice` of a `<a;b>` step and
 * `wildcardIndex` for `*`. Throws on a malformed key or origin, an xpub of another network, or a
 * step outside the non-hardened range.
 */
export function materializeDescriptorKey(
  value: string,
  network: DescriptorNetwork,
  multipathChoice: 0 | 1,
  wildcardIndex: number,
): string {
  const normalized = value.trim().replaceAll("\\*", "*");
  validateOrigin(normalized);
  const barePublicKey = /^(?:\[[^\]]+\])?((?:(?:02|03)[0-9a-fA-F]{64}|04[0-9a-fA-F]{128}))$/u.exec(
    normalized,
  )?.[1];
  if (barePublicKey !== undefined) {
    secp256k1.Point.fromBytes(hexToBytes(barePublicKey));
    return barePublicKey.toLowerCase();
  }
  if (!Number.isSafeInteger(wildcardIndex) || wildcardIndex < 0 || wildcardIndex >= HARDENED_OFFSET)
    throw new Error("Descriptor wildcard index must be an unhardened BIP32 child number.");
  const match =
    /^(?:\[([0-9a-fA-F]{8}(?:\/[0-9]+['hH]?)*)\])?([xt]pub[1-9A-HJ-NP-Za-km-z]+)((?:\/(?:\d+|<\d+;\d+>|\*))*)$/u.exec(
      normalized,
    );
  if (match === null)
    throw new Error(
      "Staged recovery keys must be compressed public keys or public extended keys with numeric, multipath, and wildcard suffixes.",
    );
  const xpub = defined(match[2]);
  const expectedPrefix = network === "mainnet" ? "xpub" : "tpub";
  if (!xpub.startsWith(expectedPrefix))
    throw new Error(`The selected ${network} network requires ${expectedPrefix} descriptor keys.`);
  const suffix = defined(match[3]);
  const segments = suffix.length === 0 ? [] : suffix.slice(1).split("/");
  if (segments.filter((segment) => segment.startsWith("<")).length > 1)
    throw new Error("A BIP389 key may contain only one multipath tuple.");
  if (segments.some((segment) => /^<(\d+);\1>$/u.test(segment)))
    throw new Error("Multipath branches must be distinct.");
  const wildcardPosition = segments.indexOf("*");
  if (wildcardPosition !== -1 && wildcardPosition !== segments.length - 1)
    throw new Error("A descriptor wildcard must be the final derivation step.");
  if (segments.filter((segment) => segment === "*").length > 1)
    throw new Error("A descriptor key may contain only one wildcard.");
  const indexes = segments.map((segment) => {
    if (segment === "*") return wildcardIndex;
    const multipath = /^<(\d+);(\d+)>$/u.exec(segment);
    if (
      multipath !== null &&
      multipath
        .slice(1)
        .some((value) => !Number.isSafeInteger(Number(value)) || Number(value) >= HARDENED_OFFSET)
    )
      throw new Error("Multipath child exceeds the unhardened BIP32 range.");
    const selected = multipath === null ? segment : defined(multipath[multipathChoice + 1]);
    const index = Number(selected);
    if (!Number.isSafeInteger(index) || index < 0 || index >= HARDENED_OFFSET)
      throw new Error(`Descriptor child step ${selected} is outside the unhardened BIP32 range.`);
    return index;
  });
  let node = HDKey.fromExtendedKey(xpub, bip32VersionsFor(network));
  for (const index of indexes) node = node.deriveChild(index);
  if (node.publicKey === null)
    throw new Error("Descriptor key derivation did not produce a public key.");
  return bytesToHex(node.publicKey);
}

function validateOrigin(value: string): void {
  const origin = /^\[([^\]]+)\]/u.exec(value)?.[1];
  if (origin !== undefined) keyOrigin(origin);
}

/** A key origin, the `[fingerprint/path]` before a key, as keyOrigin reads it. */
export interface KeyOrigin {
  /** The master key fingerprint: 8 lowercase hexadecimal digits. */
  readonly fingerprint: string;
  /** The path's steps, such as ["84h", "0h", "0h"], a hardened step marked with `h`. */
  readonly steps: readonly string[];
}

/** One origin step: a decimal index without leading zeros, hardened by `'`, `h` or `H`. */
const ORIGIN_STEP = /^(0|[1-9][0-9]*)(['hH]?)$/u;

/**
 * Reads the inside of a key origin, such as `d34db33f/84h/0h/0h`: 8 hexadecimal digits, then path
 * steps that are BIP32 indexes below 2^31, written without leading zeros. The one rule for every
 * origin: descriptor keys here and multisig cosigner keys (AUD-038-FUN001).
 */
export function keyOrigin(text: string): KeyOrigin {
  const [fingerprint = "", ...path] = text.split("/");
  if (!/^[0-9a-fA-F]{8}$/u.test(fingerprint))
    throw new Error(
      "Invalid key origin: expected an 8-hex fingerprint followed by numeric BIP32 path steps.",
    );
  const steps = path.map((step) => {
    const match = ORIGIN_STEP.exec(step);
    if (match === null)
      throw new Error(
        "Invalid key origin: each path step is a whole number without leading zeros, optionally hardened.",
      );
    const index = defined(match[1]);
    if (!Number.isSafeInteger(Number(index)) || Number(index) >= HARDENED_OFFSET)
      throw new Error("A key origin step is outside the BIP32 range of 0 to 2147483647.");
    return match[2] === "" ? index : `${index}h`;
  });
  return { fingerprint: fingerprint.toLowerCase(), steps };
}
