import { HDKey } from "@scure/bip32";
import { bytesToHex } from "@ckd/core/crypto.js";
import type { Bip32Versions } from "@ckd/core/networks.js";
import { InspectorNetworkProfile } from "./network-profile.js";
import { descriptorChecksum } from "@ckd/core/descriptor-checksum.js";
import { buildPolicy, policyHex } from "./policy.js";
import { signatureThreshold } from "./signature-threshold.js";
import type { PsbtChain, PsbtNetwork } from "./psbt.js";
import { MultisigInput, MultisigWalletError } from "./multisig-input.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import { maximumMultisigKeys } from "./consensus-limits.js";
import { concreteImport, rangedImport } from "./multisig-import.js";

type MultisigKeyOrder = "supplied" | "bip67";
type MultisigWrapper = "p2sh" | "p2wsh";
export type MultisigBranch = 0 | 1;

interface ParsedAccountXpub {
  readonly label: string;
  readonly origin: string;
  readonly fingerprint: string;
  readonly originPath: string;
  readonly xpub: string;
  readonly node: HDKey;
}

interface RangedWalletRequest {
  readonly chain: PsbtChain;
  readonly network: PsbtNetwork;
  readonly required: number;
  readonly keyOrder: MultisigKeyOrder;
  readonly wrapper: MultisigWrapper;
  readonly accountXpubs: readonly string[];
  readonly branches: readonly MultisigBranch[];
  readonly startIndex: number;
  readonly endIndex: number;
}

interface RangedAddressRow {
  readonly branch: MultisigBranch;
  readonly index: number;
  readonly pathSuffix: string;
  readonly publicKeys: readonly string[];
  readonly redeemScript: string;
  readonly scriptPubKey: string;
  readonly address: string;
}

interface DescriptorRecord {
  readonly branch: MultisigBranch;
  readonly label: string;
  readonly descriptor: string;
}

export interface RangedWallet {
  readonly wrapper: MultisigWrapper;
  readonly accounts: readonly ParsedAccountXpub[];
  readonly descriptors: readonly DescriptorRecord[];
  readonly rows: readonly RangedAddressRow[];
  readonly importText: string;
  readonly importJson: string;
  readonly derivationDetails: string;
}

function versions(chain: PsbtChain, network: PsbtNetwork): Bip32Versions {
  return new InspectorNetworkProfile(chain, network).versions;
}

export function branchLabel(branch: MultisigBranch): string {
  return MultisigInput.branch(branch) === 0 ? "receive" : "change";
}

function normalizedWrapper(chain: PsbtChain, wrapper: MultisigWrapper): MultisigWrapper {
  return MultisigInput.wrapper(chain, wrapper);
}

function descriptorFunction(order: MultisigKeyOrder): "multi" | "sortedmulti" {
  return MultisigInput.order(order) === "bip67" ? "sortedmulti" : "multi";
}

function descriptorWithChecksum(payload: string): string {
  return `${payload}#${descriptorChecksum(payload)}`;
}

export function concreteDescriptor(
  chain: PsbtChain,
  wrapper: MultisigWrapper,
  required: number,
  publicKeys: readonly string[],
  keyOrder: MultisigKeyOrder,
): string {
  const selectedWrapper = normalizedWrapper(chain, wrapper);
  const keys =
    keyOrder === "bip67"
      ? [...publicKeys].sort((left, right) => left.localeCompare(right))
      : [...publicKeys];
  const payload = `${selectedWrapper === "p2wsh" ? "wsh" : "sh"}(${descriptorFunction(keyOrder)}(${required},${keys.join(",")}))`;
  return descriptorWithChecksum(payload);
}

interface ConcreteMultisigRequest {
  readonly chain: PsbtChain;
  readonly network: PsbtNetwork;
  readonly required: number;
  readonly keyOrder: MultisigKeyOrder;
  readonly wrapper: MultisigWrapper;
  readonly publicKeys: readonly string[];
  readonly branch?: MultisigBranch;
  readonly index?: number;
}

export interface ConcreteMultisigWallet {
  readonly wrapper: MultisigWrapper;
  readonly address: string;
  readonly requirement: string;
  readonly compatibility: string;
  readonly descriptor: string;
  readonly redeemScript: string;
  readonly scriptPubKey: string;
  readonly orderedPublicKeys: readonly string[];
  readonly importText: string;
  readonly importJson: string;
  readonly derivationDetails: string;
}

function assertConcreteRequest(request: ConcreteMultisigRequest): void {
  MultisigInput.order(request.keyOrder);
  const maximum = maximumMultisigKeys(normalizedWrapper(request.chain, request.wrapper));
  if (request.publicKeys.length < 1 || request.publicKeys.length > maximum)
    throw new Error(`Enter from 1 to ${maximum} compressed child public keys or account xpubs.`);
  signatureThreshold(request.required, request.publicKeys.length, "Required");
  if (request.branch !== undefined) MultisigInput.branch(request.branch);
  if (request.index !== undefined) MultisigInput.range(request.index, request.index);
}

function parseConcreteKeyInput(
  value: string,
  request: ConcreteMultisigRequest,
  position: number,
): { publicKey: string; derived: boolean; detail: string } {
  value = MultisigInput.text(value);
  MultisigInput.publicKey(value, request.network);
  const normalized = value.toLowerCase();
  if (/^(02|03)[0-9a-f]{64}$/u.test(normalized)) {
    return {
      publicKey: normalized,
      derived: false,
      detail: `${position}. child public key supplied directly`,
    };
  }
  // The shared validator admitted the origin; this match only separates its fields.
  const originMatch = /^\[([^\]]+)\](.+)$/u.exec(value);
  const bare = originMatch?.[2] ?? value;
  if (!/^[xt]pub[1-9A-HJ-NP-Za-km-z]+$/u.test(bare)) {
    throw new Error(
      `Key input ${position} must be a compressed 33-byte public key or an account xpub.`,
    );
  }
  const branch = request.branch ?? 0;
  const index = request.index ?? 0;
  let node: HDKey;
  try {
    node = HDKey.fromExtendedKey(bare, versions(request.chain, request.network));
  } catch (cause) {
    throw new MultisigWalletError("multisig.key", { cause });
  }
  const child = node.deriveChild(branch).deriveChild(index);
  const publicKey = child.publicKey;
  if (publicKey === null)
    throw new Error(
      `Account xpub ${position} did not derive a child public key at /${branch}/${index}.`,
    );
  const origin = originMatch?.[1]?.replaceAll("'", "h").toLowerCase();
  child.wipePrivateData();
  node.wipePrivateData();
  return {
    publicKey: bytesToHex(publicKey),
    derived: true,
    detail:
      origin === undefined
        ? `${position}. account xpub -> /${branch}/${index}`
        : `${position}. [${origin}] account xpub -> /${branch}/${index}`,
  };
}

/** Builds one concrete m-of-n multisig address/script from child public keys or account xpubs derived at one branch/index. */
export function buildConcreteMultisigWallet(
  request: ConcreteMultisigRequest,
): ConcreteMultisigWallet {
  assertConcreteRequest(request);
  const wrapper = normalizedWrapper(request.chain, request.wrapper);
  const concreteInputs = request.publicKeys.map((value, index) =>
    parseConcreteKeyInput(value, request, index + 1),
  );
  const publicKeys = concreteInputs.map(({ publicKey }) => publicKey);
  const policy = buildPolicy({
    chain: request.chain,
    network: request.network,
    required: request.required,
    publicKeys,
    keyOrder: request.keyOrder,
    lockKind: "none",
    lockValue: 0,
    bitcoinWrapper: wrapper,
  });
  const hex = policyHex(policy);
  const descriptor = concreteDescriptor(
    request.chain,
    request.wrapper,
    request.required,
    publicKeys,
    request.keyOrder,
  );
  const orderedPublicKeys =
    request.keyOrder === "bip67"
      ? [...publicKeys].sort((left, right) => left.localeCompare(right))
      : publicKeys;
  const importData = concreteImport(
    { chain: request.chain, network: request.network, keys: publicKeys.length },
    { address: policy.address, redeemScript: hex.redeemScript, descriptor },
  );
  return {
    wrapper,
    address: policy.address,
    requirement: policy.spendingRequirement,
    compatibility: policy.compatibility,
    descriptor,
    redeemScript: hex.redeemScript,
    scriptPubKey: hex.scriptPubKey,
    orderedPublicKeys,
    importText: importData.text,
    importJson: importData.json,
    derivationDetails: [
      `${request.required}-of-${request.publicKeys.length} ${request.keyOrder === "bip67" ? "BIP67 sortedmulti" : "supplied-order multi"} ${wrapper.toUpperCase()}`,
      `Network: ${InspectorNetworkChoice.coin(request.chain).name} ${request.network}`,
      ...(concreteInputs.some(({ derived }) => derived)
        ? [`Account xpubs resolved at suffix /${request.branch ?? 0}/${request.index ?? 0}`]
        : []),
      `Public keys (${request.keyOrder === "bip67" ? "BIP67 lexicographic order" : "exactly as supplied"}):`,
      ...orderedPublicKeys.map((key, index) => `${index + 1}. ${key}`),
      "Input resolution:",
      ...concreteInputs.map(({ detail }) => detail),
    ].join("\n"),
  };
}

function parseAccountXpub(
  line: string,
  chain: PsbtChain,
  network: PsbtNetwork,
  index: number,
): ParsedAccountXpub {
  let value = MultisigInput.text(line);
  if (value.startsWith("pkh(")) {
    const [body, checksum, extra] = value.split("#");
    if (
      body === undefined ||
      checksum === undefined ||
      extra !== undefined ||
      descriptorChecksum(body) !== checksum
    )
      throw new Error("Signer pkh descriptor must have a valid descriptor checksum.");
    const signer = /^pkh\((.+)\/[01]\/\*\)$/u.exec(body);
    if (signer?.[1] === undefined)
      throw new Error(
        "Use a signer pkh descriptor ending in /0/* or /1/*; hardened and multipath suffixes are unsupported.",
      );
    value = signer[1];
  }
  MultisigInput.publicKey(value, network);
  // Separates already-validated metadata, including fingerprint-only origins.
  const match = /^\[([0-9a-fA-F]{8})([^\]]*)\](.+)$/u.exec(value);
  const xpub = match?.[3] ?? value;
  if (!/^[xt]pub[1-9A-HJ-NP-Za-km-z]+$/u.test(xpub)) {
    throw new Error(
      `Account public key ${index + 1} must be an xpub/tpub, optionally prefixed as [fingerprint/path]xpub.`,
    );
  }
  let node: HDKey;
  try {
    node = HDKey.fromExtendedKey(xpub, versions(chain, network));
  } catch (cause) {
    throw new MultisigWalletError("multisig.key", { cause });
  }
  if (node.publicKey === null)
    throw new Error(`Account public key ${index + 1} does not contain public key material.`);
  const fingerprint = match?.[1]?.toLowerCase() ?? "not supplied";
  const path = match?.[2]?.replaceAll("'", "h").toLowerCase() ?? "";
  return {
    label: `Cosigner ${index + 1}`,
    origin: match === null ? "" : `[${fingerprint}${path}]`,
    fingerprint,
    originPath: path.length === 0 ? "not supplied" : `m${path}`,
    xpub: node.publicExtendedKey,
    node,
  };
}

function validateRange(startIndex: number, endIndex: number): void {
  MultisigInput.range(startIndex, endIndex);
}

function assertRequest(request: RangedWalletRequest): void {
  MultisigInput.order(request.keyOrder);
  const maximum = maximumMultisigKeys(normalizedWrapper(request.chain, request.wrapper));
  if (request.accountXpubs.length < 1 || request.accountXpubs.length > maximum)
    throw new Error(`Enter from 1 to ${maximum} account public keys.`);
  signatureThreshold(request.required, request.accountXpubs.length, "Required");
  MultisigInput.branches(request.branches);
  validateRange(request.startIndex, request.endIndex);
}

function branchDescriptor(
  request: RangedWalletRequest,
  accounts: readonly ParsedAccountXpub[],
  branch: MultisigBranch,
): string {
  const wrapper = normalizedWrapper(request.chain, request.wrapper);
  const payload = `${wrapper === "p2wsh" ? "wsh" : "sh"}(${descriptorFunction(request.keyOrder)}(${request.required},${accounts.map((account) => `${account.origin}${account.xpub}/${branch}/*`).join(",")}))`;
  return descriptorWithChecksum(payload);
}

function deriveRow(
  request: RangedWalletRequest,
  accounts: readonly ParsedAccountXpub[],
  branch: MultisigBranch,
  index: number,
): RangedAddressRow {
  const publicKeys = accounts.map((account) => {
    const key = account.node.deriveChild(branch).deriveChild(index).publicKey;
    if (key === null)
      throw new Error(`${account.label} did not derive public key /${branch}/${index}.`);
    return bytesToHex(key);
  });
  const policy = buildPolicy({
    chain: request.chain,
    network: request.network,
    required: request.required,
    publicKeys,
    keyOrder: request.keyOrder,
    lockKind: "none",
    lockValue: 0,
    bitcoinWrapper: normalizedWrapper(request.chain, request.wrapper),
  });
  return {
    branch,
    index,
    pathSuffix: `/${branch}/${index}`,
    publicKeys:
      request.keyOrder === "bip67"
        ? [...publicKeys].sort((left, right) => left.localeCompare(right))
        : publicKeys,
    redeemScript: policyHex(policy).redeemScript,
    scriptPubKey: policyHex(policy).scriptPubKey,
    address: policy.address,
  };
}

export function buildRangedWallet(request: RangedWalletRequest): RangedWallet {
  assertRequest(request);
  const accounts = request.accountXpubs.map((line, index) =>
    parseAccountXpub(line, request.chain, request.network, index),
  );
  const descriptors = request.branches.map((branch) => ({
    branch,
    label: `${branchLabel(branch)} /${branch}/*`,
    descriptor: branchDescriptor(request, accounts, branch),
  }));
  const rows: RangedAddressRow[] = [];
  for (const branch of request.branches) {
    for (let index = request.startIndex; index <= request.endIndex; index += 1) {
      rows.push(deriveRow(request, accounts, branch, index));
    }
  }
  const importData = rangedImport(
    {
      chain: request.chain,
      network: request.network,
      keys: accounts.length,
      startIndex: request.startIndex,
      endIndex: request.endIndex,
    },
    descriptors,
  );
  return {
    wrapper: normalizedWrapper(request.chain, request.wrapper),
    accounts,
    descriptors,
    rows,
    importText: importData.text,
    importJson: importData.json,
    derivationDetails: [
      `${request.required}-of-${accounts.length} ${request.keyOrder === "bip67" ? "BIP67 sortedmulti" : "supplied-order multi"} ${normalizedWrapper(request.chain, request.wrapper).toUpperCase()}`,
      `Network: ${InspectorNetworkChoice.coin(request.chain).name} ${request.network}`,
      `Branches: ${request.branches.map((branch) => `${branchLabel(branch)} /${branch}`).join(", ")}`,
      `Index range: ${request.startIndex}-${request.endIndex}`,
      "Each origin path identifies that cosigner key independently. Preserve every origin and have all cosigners verify the final descriptors and addresses before funding.",
      ...accounts.map(
        (account) =>
          `${account.label}: ${account.originPath} · fingerprint ${account.fingerprint} · ${account.xpub}`,
      ),
    ].join("\n"),
  };
}
