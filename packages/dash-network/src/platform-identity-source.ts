import { provenCount } from "./proven-count.js";
import { IDENTITY_CREATION_KINDS } from "./identity-transition-types.js";
import { PlatformIdentifier } from "./platform-identifier.js";
import { canonicalTransitionHash } from "./platform-transition-hash.js";
import { trustedEvoSdk } from "./evo-sdk.js";
import { PLATFORM_EXPLORER_ENDPOINTS, PLATFORM_EXPLORER_HTTP } from "./platform-explorer.js";
import { EvoSDK, StateTransition, type Identity, type IdentityPublicKey } from "@dashevo/evo-sdk";
import { hexToBytes, wipe } from "@ckd/core/crypto.js";
import { ProviderHttpError, type FetchLike } from "./provider-http.js";
import type { ViewerNetwork } from "./types.js";
import {
  identityLookupValue,
  type IdentityLookupKind,
  type NormalizedIdentityLookup,
} from "./identity-lookup-input.js";
import { defined } from "@ckd/core/defined.js";

const MAX_NON_UNIQUE_IDENTITIES = 100;
const MAX_DPNS_NAMES = 100;
const IDENTITY_NONCE_VALUE_FILTER = 0xffffffffffn;

interface IdentityProofMetadata {
  height: bigint;
  coreChainLockedHeight: number;
  protocolVersion: number;
  responseTimeMs: bigint;
}

interface IdentityContractBoundsSnapshot {
  type: string;
  identifier: string;
  documentTypeName: string | null;
}

/**
 * One public key of a Platform Identity: its purpose, security level and type, each by name and
 * number, its data and hash in hex, and `matchesLookup` when it is the key the lookup searched for.
 * `disabledAtMs` is in Unix milliseconds.
 */
export interface IdentityPublicKeySnapshot {
  keyId: number;
  purpose: string;
  purposeNumber: number;
  securityLevel: string;
  securityLevelNumber: number;
  keyType: string;
  keyTypeNumber: number;
  dataHex: string;
  publicKeyHashHex: string;
  readOnly: boolean;
  isMaster: boolean;
  disabledAtMs: bigint | null;
  contractBounds: IdentityContractBoundsSnapshot | null;
  matchesLookup: boolean;
}

/**
 * A Platform Identity: its identifier in Base58 and hex, its balance in credits, revision, nonce
 * when it was read, DPNS names and public keys.
 */
export interface PlatformIdentitySnapshot {
  identifier: string;
  identifierHex: string;
  balanceCredits: bigint;
  revision: bigint;
  nonce: bigint | null;
  dpnsNames: string[];
  publicKeys: IdentityPublicKeySnapshot[];
}

/**
 * One Identity lookup: what was typed, what it resolved to, the identities found (none, one, or
 * several for a public key hash that is not unique) and the metadata of every proof read. A DPNS
 * name is resolved when DAPI names an Identity ID for it, and confirmed only by an Identity found
 * there: a lookup whose Identity does not prove the name fails.
 */
export interface PlatformIdentityLookupSnapshot {
  kind: "identity";
  network: ViewerNetwork;
  inputKind: IdentityLookupKind;
  inputLabel: string;
  /** The validated public value looked up, found or not (identityLookupValue). */
  lookupValue: string;
  publicKeyHashHex: string | null;
  /** The looked-up DPNS name when it resolved to an Identity ID; null for a name that did not. */
  resolvedDpnsName: string | null;
  resolvedDpnsDocumentId: string | null;
  resolvedRegistrationTransactionHash: string | null;
  identities: PlatformIdentitySnapshot[];
  proofs: IdentityProofMetadata[];
  requests: number;
}

interface MetadataLike {
  height: bigint;
  coreChainLockedHeight: number;
  protocolVersion: number;
  timeMs: bigint;
  free(): void;
}

type RegistrationTransactionDecoder = (encodedTransition: string, expectedHash: string) => string;

const { object: explorerObject, fetchJson: fetchExplorerJson } = PLATFORM_EXPLORER_HTTP;

function decodeRegistrationTransaction(encodedTransition: string, expectedHash: string): string {
  let transition: StateTransition | null = null;
  let ownerId: { toBase58(): string; free(): void } | undefined;
  try {
    transition = StateTransition.fromBase64(encodedTransition);
    if (!IDENTITY_CREATION_KINDS.isAction(transition.actionType)) {
      throw new Error("The transition is not an Identity creation transition.");
    }
    if (canonicalTransitionHash(transition.hash(false)) !== expectedHash) {
      throw new Error("The indexed transition bytes do not match the requested transition hash.");
    }
    const transitionOwner = transition.ownerId;
    if (transitionOwner === undefined) {
      throw new Error("The Identity creation transition omitted its owner identifier.");
    }
    ownerId = transitionOwner;
    const identityId = ownerId.toBase58();
    if (!PlatformIdentifier.is(identityId)) {
      throw new Error("The Identity creation transition contains an invalid owner identifier.");
    }
    return identityId;
  } finally {
    ownerId?.free();
    transition?.free();
  }
}

function copyMetadata(metadata: MetadataLike): IdentityProofMetadata {
  return {
    height: metadata.height,
    coreChainLockedHeight: metadata.coreChainLockedHeight,
    protocolVersion: metadata.protocolVersion,
    responseTimeMs: metadata.timeMs,
  };
}

function copyContractBounds(key: IdentityPublicKey): IdentityContractBoundsSnapshot | null {
  const bounds = key.contractBounds;
  if (bounds === undefined) return null;
  const identifier = bounds.identifier;
  try {
    return {
      type: bounds.contractBoundsType,
      identifier: identifier.toBase58(),
      documentTypeName: bounds.documentTypeName ?? null,
    };
  } finally {
    identifier.free();
    bounds.free();
  }
}

function copyPublicKey(
  key: IdentityPublicKey,
  lookupHash: string | undefined,
): IdentityPublicKeySnapshot {
  const publicKeyHashHex = key.getPublicKeyHash().toLowerCase();
  return {
    keyId: key.keyId,
    purpose: key.purpose,
    purposeNumber: key.purposeNumber,
    securityLevel: key.securityLevel,
    securityLevelNumber: key.securityLevelNumber,
    keyType: key.keyType,
    keyTypeNumber: key.keyTypeNumber,
    dataHex: key.data.toLowerCase(),
    publicKeyHashHex,
    readOnly: key.isReadOnly,
    isMaster: key.isMaster,
    disabledAtMs: key.disabledAt ?? null,
    contractBounds: copyContractBounds(key),
    matchesLookup: lookupHash !== undefined && publicKeyHashHex === lookupHash,
  };
}

function copyIdentity(
  identity: Identity,
  lookupHash: string | undefined,
): PlatformIdentitySnapshot {
  const identifier = identity.id;
  const keys = identity.publicKeys;
  try {
    // The keys first: each is freed as it is copied, whatever a count below says.
    const publicKeys = keys.map((key) => {
      try {
        return copyPublicKey(key, lookupHash);
      } finally {
        key.free();
      }
    });
    return {
      identifier: identifier.toBase58(),
      identifierHex: identifier.toHex(),
      balanceCredits: provenCount(identity.balance, "Identity balance"),
      revision: provenCount(identity.revision, "Identity revision"),
      nonce: null,
      dpnsNames: [],
      publicKeys,
    };
  } finally {
    identifier.free();
  }
}

function recordProof(proofs: IdentityProofMetadata[], metadata: MetadataLike): void {
  proofs.push(copyMetadata(metadata));
}

/**
 * Finds Platform Identities on `network` by identifier, DPNS name, public key hash or registration
 * transaction, through proof-verified Evo SDK reads; Platform Explorer, read through `fetcher`,
 * resolves a registration transaction. connect() comes first: query throws before it, and when the
 * proofs do not confirm a resolved DPNS name.
 */
export class DashPlatformIdentitySource {
  readonly #network: ViewerNetwork;
  readonly #createSdk: (network: ViewerNetwork) => EvoSDK;
  readonly #fetcher: FetchLike;
  readonly #decodeRegistrationTransaction: RegistrationTransactionDecoder;
  #sdk: EvoSDK | undefined;

  constructor(
    network: ViewerNetwork,
    createSdk: (network: ViewerNetwork) => EvoSDK = (selectedNetwork) =>
      trustedEvoSdk(selectedNetwork),
    fetcher: FetchLike = fetch,
    registrationTransactionDecoder: RegistrationTransactionDecoder = decodeRegistrationTransaction,
  ) {
    this.#network = network;
    this.#createSdk = createSdk;
    this.#fetcher = fetcher;
    this.#decodeRegistrationTransaction = registrationTransactionDecoder;
  }

  async connect(): Promise<void> {
    if (this.#sdk !== undefined) return;
    const sdk = this.#createSdk(this.#network);
    await sdk.connect();
    this.#sdk = sdk;
  }

  async #identityById(
    identityId: string,
    lookupHash: string | undefined,
    proofs: IdentityProofMetadata[],
  ): Promise<PlatformIdentitySnapshot | null> {
    if (this.#sdk === undefined) throw new Error("Dash Evo SDK is not connected.");
    const response = await this.#sdk.identities.fetchWithProof(identityId);
    const metadata = response.metadata;
    const identity = response.data as Identity | undefined;
    try {
      recordProof(proofs, metadata);
      if (identity === undefined) return null;
      return copyIdentity(identity, lookupHash);
    } finally {
      identity?.free();
      metadata.free();
      response.free();
    }
  }

  async #lookupByHash(
    publicKeyHashHex: string,
    proofs: IdentityProofMetadata[],
  ): Promise<PlatformIdentitySnapshot[]> {
    if (this.#sdk === undefined) throw new Error("Dash Evo SDK is not connected.");
    const publicKeyHash = hexToBytes(publicKeyHashHex);
    try {
      const uniqueResponse = await this.#sdk.identities.byPublicKeyHashWithProof(publicKeyHash);
      const uniqueMetadata = uniqueResponse.metadata;
      const uniqueIdentity = uniqueResponse.data as Identity | undefined;
      try {
        recordProof(proofs, uniqueMetadata);
        if (uniqueIdentity !== undefined) return [copyIdentity(uniqueIdentity, publicKeyHashHex)];
      } finally {
        uniqueIdentity?.free();
        uniqueMetadata.free();
        uniqueResponse.free();
      }

      const identities: PlatformIdentitySnapshot[] = [];
      const seen = new Set<string>();
      let startAfter: string | undefined;
      while (identities.length <= MAX_NON_UNIQUE_IDENTITIES) {
        const response = await this.#sdk.identities.byNonUniquePublicKeyHashWithProof(
          publicKeyHash,
          startAfter,
        );
        const metadata = response.metadata;
        const page = response.data as Identity[];
        try {
          recordProof(proofs, metadata);
          if (page.length === 0) return identities;
          for (const identity of page) {
            const copied = copyIdentity(identity, publicKeyHashHex);
            if (seen.has(copied.identifier)) {
              throw new Error(
                "DAPI repeated an Identity while paginating a non-unique public-key hash.",
              );
            }
            seen.add(copied.identifier);
            identities.push(copied);
            startAfter = copied.identifier;
          }
        } finally {
          for (const identity of page) identity.free();
          metadata.free();
          response.free();
        }
      }
      throw new Error(
        `More than ${MAX_NON_UNIQUE_IDENTITIES} identities share this HASH160. Query a specific Base58 Identity ID.`,
      );
    } finally {
      wipe(publicKeyHash);
    }
  }

  async #resolveDpns(name: string): Promise<string | null> {
    if (this.#sdk === undefined) throw new Error("Dash Evo SDK is not connected.");
    const identityId = await this.#sdk.dpns.resolveName(name);
    if (identityId === undefined) return null;
    if (!PlatformIdentifier.is(identityId)) {
      throw new Error("DAPI returned a malformed Identity ID while resolving the DPNS name.");
    }
    return identityId;
  }

  async #resolveRegistrationTransaction(transactionHash: string): Promise<string> {
    const endpoint = PLATFORM_EXPLORER_ENDPOINTS[this.#network];
    let value: unknown;
    try {
      value = await fetchExplorerJson(
        this.#fetcher,
        `${endpoint}/transaction/${encodeURIComponent(transactionHash)}`,
      );
    } catch (cause) {
      if (cause instanceof ProviderHttpError && cause.status === 404) {
        throw new Error(
          "The registration transition was not found in the synchronized Platform Explorer index.",
        );
      }
      throw cause;
    }
    const transaction = explorerObject(value, "registration transaction");
    const indexedHash = canonicalTransitionHash(transaction.hash);
    const indexedType = typeof transaction.type === "string" ? transaction.type : null;
    const encodedTransition =
      typeof transaction.data === "string" && transaction.data.length > 0 ? transaction.data : null;
    if (indexedHash !== transactionHash) {
      throw new Error("Platform Explorer returned a different transaction than requested.");
    }
    if (indexedType === null || !IDENTITY_CREATION_KINDS.isExplorerType(indexedType)) {
      throw new Error("The supplied transaction is not an Identity registration transition.");
    }
    if (encodedTransition === null) {
      throw new Error("Platform Explorer omitted the raw Identity registration transition.");
    }
    const identityId = this.#decodeRegistrationTransaction(encodedTransition, transactionHash);
    const indexedOwner = transaction.owner;
    if (typeof indexedOwner === "object" && indexedOwner !== null && !Array.isArray(indexedOwner)) {
      const ownerIdentifier = (indexedOwner as Record<string, unknown>).identifier;
      if (typeof ownerIdentifier === "string" && ownerIdentifier !== identityId) {
        throw new Error(
          "The decoded registration owner disagrees with the Platform Explorer index.",
        );
      }
    }
    return identityId;
  }

  async #enrichIdentity(
    identity: PlatformIdentitySnapshot,
    proofs: IdentityProofMetadata[],
  ): Promise<void> {
    if (this.#sdk === undefined) throw new Error("Dash Evo SDK is not connected.");
    const [nonceResponse, namesResponse] = await Promise.all([
      this.#sdk.identities.nonceWithProof(identity.identifier),
      this.#sdk.dpns.usernamesWithProof({ identityId: identity.identifier, limit: MAX_DPNS_NAMES }),
    ]);
    const nonceMetadata = nonceResponse.metadata;
    const namesMetadata = namesResponse.metadata;
    try {
      recordProof(proofs, nonceMetadata);
      recordProof(proofs, namesMetadata);
      // The sign is checked before the mask, which would hide a negative nonce's sign.
      identity.nonce =
        nonceResponse.data === undefined
          ? null
          : provenCount(nonceResponse.data, "Identity nonce") & IDENTITY_NONCE_VALUE_FILTER;
      const names: unknown = namesResponse.data;
      if (
        !Array.isArray(names) ||
        !names.every((name): name is string => typeof name === "string")
      ) {
        throw new Error("DAPI returned malformed DPNS names for the Identity.");
      }
      identity.dpnsNames = [...new Set(names.map((name) => name.toLowerCase()))].sort();
    } finally {
      nonceMetadata.free();
      namesMetadata.free();
      nonceResponse.free();
      namesResponse.free();
    }
  }

  async query(input: NormalizedIdentityLookup): Promise<PlatformIdentityLookupSnapshot> {
    if (this.#sdk === undefined) throw new Error("Dash Evo SDK is not connected.");
    const proofs: IdentityProofMetadata[] = [];
    let identities: PlatformIdentitySnapshot[] = [];
    let resolvedDpnsDocumentId: string | null = null;
    let resolvedDpnsName: string | null = null;
    let resolvedRegistrationTransactionHash: string | null = null;

    if (input.kind === "identity-id" || input.kind === "identity-id-hex") {
      const identity = await this.#identityById(defined(input.identityId), undefined, proofs);
      if (identity !== null) identities = [identity];
    } else if (input.kind === "registration-transaction") {
      const resolved = await this.#resolveRegistrationTransaction(
        defined(input.registrationTransactionHash),
      );
      resolvedRegistrationTransactionHash = defined(input.registrationTransactionHash);
      const identity = await this.#identityById(resolved, undefined, proofs);
      if (identity !== null) identities = [identity];
    } else if (input.kind === "dpns-name") {
      const resolved = await this.#resolveDpns(defined(input.dpnsName));
      if (resolved !== null) {
        resolvedDpnsName = defined(input.dpnsName);
        const identity = await this.#identityById(resolved, undefined, proofs);
        if (identity !== null) identities = [identity];
      }
    } else {
      identities = await this.#lookupByHash(defined(input.publicKeyHashHex), proofs);
    }

    for (const identity of identities) await this.#enrichIdentity(identity, proofs);
    if (
      input.kind === "dpns-name" &&
      identities.some(({ dpnsNames }) => !dpnsNames.includes(defined(input.dpnsName)))
    ) {
      throw new Error("The proof-verified DPNS records did not confirm the resolved Identity.");
    }

    return {
      kind: "identity",
      network: this.#network,
      inputKind: input.kind,
      inputLabel: input.label,
      lookupValue: identityLookupValue(input),
      publicKeyHashHex: input.publicKeyHashHex ?? null,
      resolvedDpnsName,
      resolvedDpnsDocumentId,
      resolvedRegistrationTransactionHash,
      identities,
      proofs,
      requests:
        proofs.length +
        (input.kind === "dpns-name" || input.kind === "registration-transaction" ? 1 : 0),
    };
  }
}
