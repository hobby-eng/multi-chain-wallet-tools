import { base58, bech32m, createBase58check } from "@scure/base";
import type { EvoSDK } from "@dashevo/evo-sdk";
import { describe, expect, it, vi } from "vitest";
import { bytesToHex, encodeWif, hash160, secp256k1, sha256 } from "@ckd/core/crypto.js";
import { DashPlatformIdentitySource } from "../src/platform-identity-source.js";
import {
  normalizeBatchIdentityLookupInput,
  normalizeIdentityLookupInput,
} from "../src/identity-lookup-input.js";
import {
  assertPublicBatchLookupInput,
  assertPublicLookupInput,
  PrivateMaterialError,
} from "@ckd/secret-boundary/public-input-guard.js";

describe("Platform Identity public input boundary", () => {
  it.each([
    "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
    // The BIP32 master key of the public phrase above.
    "xprv9s21ZrQH143K3GJpoapnV8SFfukcVBSfeCficPSGfubmSFDxo1kuHnLisriDvSnRRuL2Qrg5ggqHKNVpxR86QEC8w35uxmGoggxtQTPvfUu",
    "11".repeat(32),
    JSON.stringify({ privateKey: "secret" }),
    encodeWif(
      Uint8Array.from({ length: 32 }, (_, index) => index + 1),
      0xcc,
    ),
  ])("rejects private-key-like input before lookup", (value) => {
    expect(() => assertPublicLookupInput(value)).toThrow(PrivateMaterialError);
  });

  it("rejects a multiline mnemonic embedded beside public batch input", () => {
    const value = [
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "about",
      "alice.dash",
    ].join("\n");
    expect(() => assertPublicBatchLookupInput(value)).toThrow(PrivateMaterialError);
  });

  it("allows a public batch of twelve alphabetic DPNS names", () => {
    const value = [
      "alice",
      "bravo",
      "charlie",
      "delta",
      "echo",
      "foxtrot",
      "golf",
      "hotel",
      "india",
      "juliet",
      "kilo",
      "lima",
    ].join("\n");
    expect(() => assertPublicBatchLookupInput(value)).not.toThrow();
  });

  it("normalizes public identity identifiers and key material", () => {
    const identifierBytes = Uint8Array.from({ length: 32 }, (_, index) => index + 1);
    const identifier = base58.encode(identifierBytes);
    const identifierHex = bytesToHex(identifierBytes);
    const privateKey = Uint8Array.from({ length: 32 }, (_, index) => index + 1);
    const publicKey = secp256k1.getPublicKey(privateKey, true);
    const publicKeyHex = bytesToHex(publicKey);

    expect(normalizeIdentityLookupInput(identifier)).toMatchObject({
      kind: "identity-id",
      identityId: identifier,
    });
    expect(normalizeIdentityLookupInput(`idhex:${identifierHex}`)).toMatchObject({
      kind: "identity-id-hex",
      identityId: identifier,
    });
    expect(normalizeIdentityLookupInput(`tx:${"cd".repeat(32)}`)).toMatchObject({
      kind: "registration-transaction",
      registrationTransactionHash: "CD".repeat(32),
    });
    expect(normalizeIdentityLookupInput("ab".repeat(20))).toMatchObject({
      kind: "public-key-hash",
      publicKeyHashHex: "ab".repeat(20),
    });
    expect(normalizeIdentityLookupInput(publicKeyHex)).toMatchObject({
      kind: "ecdsa-public-key",
      publicKeyHashHex: bytesToHex(hash160(publicKey)),
      publicKeyHex,
    });
    expect(normalizeIdentityLookupInput("alice.dash")).toMatchObject({
      kind: "dpns-name",
      dpnsName: "alice.dash",
    });
    expect(normalizeIdentityLookupInput("Alice")).toMatchObject({
      kind: "dpns-name",
      dpnsName: "alice.dash",
    });
  });

  it("rejects ambiguous bare 64-hex input with safe explicit-prefix guidance", () => {
    expect(() => normalizeIdentityLookupInput("11".repeat(32))).toThrow("idhex:<hex>");
    expect(() => normalizeIdentityLookupInput("11".repeat(32))).toThrow(PrivateMaterialError);
  });

  it("requires an explicit prefix for ambiguous 96-hex BLS public keys", () => {
    const publicKeyHex = "12".repeat(48);
    expect(() => normalizeIdentityLookupInput(publicKeyHex)).toThrow("bls:<hex>");
    expect(() => normalizeIdentityLookupInput(publicKeyHex)).toThrow(PrivateMaterialError);
    expect(normalizeIdentityLookupInput(`bls:${publicKeyHex}`)).toMatchObject({
      kind: "bls-public-key",
      publicKeyHex,
      publicKeyHashHex: bytesToHex(hash160(Uint8Array.from({ length: 48 }, () => 0x12))),
    });
  });

  it("does not reinterpret a malformed public key as another input type", () => {
    expect(() => normalizeIdentityLookupInput(`02${"00".repeat(32)}`)).toThrow(
      "compressed secp256k1 public key is invalid",
    );
  });
});

describe("Platform Identity proof values (AUD-036-FUN002)", () => {
  /** A source whose SDK proves an Identity with `balance`, `revision` and nonce `nonce`. */
  function source(balance: unknown, revision: unknown, nonce: unknown) {
    const identifier = base58.encode(Uint8Array.from({ length: 32 }, (_, index) => index + 1));
    const metadata = () => ({
      height: 8n,
      coreChainLockedHeight: 50,
      protocolVersion: 13,
      timeMs: 2n,
      free: vi.fn(),
    });
    const proof = <T>(data: T) => ({ data, metadata: metadata(), free: vi.fn() });
    const fakeIdentity = {
      get id() {
        return { toBase58: () => identifier, toHex: () => "01".repeat(32), free: vi.fn() };
      },
      balance,
      revision,
      publicKeys: [],
      free: vi.fn(),
    };
    const fakeSdk = {
      connect: vi.fn(async () => undefined),
      identities: {
        fetchWithProof: vi.fn(async () => proof(fakeIdentity)),
        nonceWithProof: vi.fn(async () => proof(nonce)),
      },
      dpns: {
        resolveName: vi.fn(async () => identifier),
        usernamesWithProof: vi.fn(async () => proof(["alice.dash"])),
      },
    } as unknown as EvoSDK;
    return new DashPlatformIdentitySource("mainnet", () => fakeSdk);
  }

  it.each([
    ["a negative balance", -1n, 0n, 4n],
    ["a negative revision", 1n, -2n, 4n],
    ["a negative nonce, whose mask would hide the sign", 1n, 0n, -1n],
    ["a balance of another type", "1", 0n, 4n],
    ["a revision above 2^64 − 1", 1n, 2n ** 64n, 4n],
  ])("refuses %s before it is shown", async (_name, balance, revision, nonce) => {
    const lookup = source(balance, revision, nonce);
    await lookup.connect();
    await expect(lookup.query(normalizeIdentityLookupInput("Alice"))).rejects.toThrow(
      /DAPI returned an invalid Identity/u,
    );
  });

  it("keeps zero and values above 2^53 exact, and the nonce's value bits", async () => {
    const lookup = source(2n ** 53n + 1n, 0n, (1n << 40n) + 4n);
    await lookup.connect();
    const result = await lookup.query(normalizeIdentityLookupInput("Alice"));
    expect(result.identities[0]).toMatchObject({
      balanceCredits: 2n ** 53n + 1n,
      revision: 0n,
      nonce: 4n,
    });
  });
});

describe("Platform Identity lookups by DPNS name and registration transition", () => {
  const identifier = base58.encode(Uint8Array.from({ length: 32 }, (_, index) => index + 1));

  /** A source whose DAPI resolves any name to `resolved`, where it finds an Identity of `names`. */
  async function dpnsSource(resolved: string | undefined, names: readonly string[] | null) {
    const proof = <T>(data: T) => ({
      data,
      metadata: {
        height: 8n,
        coreChainLockedHeight: 50,
        protocolVersion: 13,
        timeMs: 2n,
        free: vi.fn(),
      },
      free: vi.fn(),
    });
    const fakeIdentity = {
      get id() {
        return {
          toBase58: () => identifier,
          toHex: () => "01".repeat(32),
          free: vi.fn(),
        };
      },
      balance: 1n,
      revision: 0n,
      publicKeys: [],
      free: vi.fn(),
    };
    const fakeSdk = {
      connect: vi.fn(async () => undefined),
      identities: {
        fetchWithProof: vi.fn(async () => proof(names === null ? undefined : fakeIdentity)),
        nonceWithProof: vi.fn(async () => proof((1n << 40n) + 4n)),
      },
      dpns: {
        resolveName: vi.fn(async () => resolved),
        usernamesWithProof: vi.fn(async () => proof(names)),
      },
    } as unknown as EvoSDK;
    const source = new DashPlatformIdentitySource("mainnet", () => fakeSdk);
    await source.connect();
    return { source, fakeSdk };
  }

  it("resolves a DPNS name and reverse-confirms it with proof-verified usernames", async () => {
    const { source, fakeSdk } = await dpnsSource(identifier, ["alice.dash"]);
    const result = await source.query(normalizeIdentityLookupInput("Alice"));

    expect(result).toMatchObject({
      lookupValue: "alice.dash",
      resolvedDpnsName: "alice.dash",
      resolvedDpnsDocumentId: null,
      requests: 4,
      identities: [{ identifier, nonce: 4n, dpnsNames: ["alice.dash"] }],
    });
    expect(fakeSdk.dpns.resolveName).toHaveBeenCalledWith("alice.dash");
    expect(result.proofs).toHaveLength(3);
  });

  // AUD-048-FUN006: a name counts as resolved only when DAPI names an Identity ID for it.
  it("keeps an unresolved name, a resolved one without an Identity and an unconfirmed one apart", async () => {
    const lookup = normalizeIdentityLookupInput("Alice");
    const unresolved = await (await dpnsSource(undefined, null)).source.query(lookup);
    expect(unresolved).toMatchObject({
      lookupValue: "alice.dash",
      resolvedDpnsName: null,
      identities: [],
      proofs: [],
    });
    const absent = await (await dpnsSource(identifier, null)).source.query(lookup);
    expect(absent).toMatchObject({
      lookupValue: "alice.dash",
      resolvedDpnsName: "alice.dash",
      identities: [],
    });
    expect(absent.proofs).toHaveLength(1);
    const { source } = await dpnsSource(identifier, ["bob.dash"]);
    await expect(source.query(lookup)).rejects.toThrow();
  });

  it("resolves a verified registration transition owner before loading Identity proofs", async () => {
    const identifier = base58.encode(Uint8Array.from({ length: 32 }, (_, index) => index + 1));
    const transactionHash = "AB".repeat(32);
    const metadata = () => ({
      height: 8n,
      coreChainLockedHeight: 50,
      protocolVersion: 13,
      timeMs: 2n,
      free: vi.fn(),
    });
    const proof = <T>(data: T) => ({
      data,
      metadata: metadata(),
      free: vi.fn(),
    });
    const fakeIdentity = {
      get id() {
        return {
          toBase58: () => identifier,
          toHex: () => "01".repeat(32),
          free: vi.fn(),
        };
      },
      balance: 1n,
      revision: 0n,
      publicKeys: [],
      free: vi.fn(),
    };
    const fakeSdk = {
      connect: vi.fn(async () => undefined),
      identities: {
        fetchWithProof: vi.fn(async () => proof(fakeIdentity)),
        nonceWithProof: vi.fn(async () => proof(4n)),
      },
      dpns: {
        usernamesWithProof: vi.fn(async () => proof(["alice.dash"])),
      },
    } as unknown as EvoSDK;
    const fetcher = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            hash: transactionHash,
            type: "IDENTITY_CREATE",
            data: "encoded-registration-transition",
            owner: { identifier },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    );
    const decoder = vi.fn(() => identifier);
    const source = new DashPlatformIdentitySource("mainnet", () => fakeSdk, fetcher, decoder);

    await source.connect();
    const result = await source.query(normalizeIdentityLookupInput(`tx:${transactionHash}`));

    expect(result).toMatchObject({
      inputKind: "registration-transaction",
      resolvedRegistrationTransactionHash: transactionHash,
      requests: 4,
      identities: [{ identifier, nonce: 4n, dpnsNames: ["alice.dash"] }],
    });
    expect(fetcher).toHaveBeenCalledWith(
      `https://platform-explorer.pshenmic.dev/transaction/${transactionHash}`,
      {
        cache: "no-store",
        redirect: "error",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: expect.any(AbortSignal),
      },
    );
    expect(decoder).toHaveBeenCalledWith("encoded-registration-transition", transactionHash);
  });
});

describe("Platform Identity lookups by public-key HASH160", () => {
  it("paginates non-unique HASH160 matches and enriches every Identity with proof data", async () => {
    const hash = "ab".repeat(20);
    const ids = [
      base58.encode(Uint8Array.from({ length: 32 }, (_, index) => index + 1)),
      base58.encode(Uint8Array.from({ length: 32 }, (_, index) => index + 2)),
    ];
    const metadata = (height: bigint) => ({
      height,
      coreChainLockedHeight: 50,
      protocolVersion: 13,
      timeMs: 2n,
      free: vi.fn(),
    });
    const proof = <T>(data: T, height: bigint) => ({
      data,
      metadata: metadata(height),
      free: vi.fn(),
    });
    const identity = (identifier: string, balance: bigint) => ({
      get id() {
        return {
          toBase58: () => identifier,
          toHex: () => "01".repeat(32),
          free: vi.fn(),
        };
      },
      balance,
      revision: 3n,
      get publicKeys() {
        return [
          {
            keyId: 7,
            purpose: "AUTHENTICATION",
            purposeNumber: 0,
            securityLevel: "MASTER",
            securityLevelNumber: 0,
            keyType: "ECDSA_HASH160",
            keyTypeNumber: 2,
            data: hash,
            isReadOnly: false,
            isMaster: true,
            disabledAt: undefined,
            contractBounds: undefined,
            getPublicKeyHash: () => hash,
            free: vi.fn(),
          },
        ];
      },
      free: vi.fn(),
    });
    let nonUniquePage = 0;
    const byNonUnique = vi.fn(async (_publicKeyHash: Uint8Array, _startAfter?: string) => {
      const page = nonUniquePage;
      nonUniquePage += 1;
      return proof(
        page < ids.length ? [identity(ids[page]!, BigInt(page + 1))] : [],
        BigInt(page + 2),
      );
    });
    const fakeSdk = {
      connect: vi.fn(async () => undefined),
      identities: {
        byPublicKeyHashWithProof: vi.fn(async () => proof(undefined, 1n)),
        byNonUniquePublicKeyHashWithProof: byNonUnique,
        nonceWithProof: vi.fn(async (identifier: string) =>
          proof(BigInt(ids.indexOf(identifier) + 10), 8n),
        ),
      },
      dpns: {
        usernamesWithProof: vi.fn(async ({ identityId }: { identityId: string }) =>
          proof([`name-${ids.indexOf(identityId)}.dash`], 8n),
        ),
      },
    } as unknown as EvoSDK;
    const source = new DashPlatformIdentitySource("mainnet", () => fakeSdk);

    await source.connect();
    const result = await source.query(normalizeIdentityLookupInput(hash));

    expect(result.identities.map(({ identifier }) => identifier)).toEqual(ids);
    expect(result.identities[0]).toMatchObject({
      balanceCredits: 1n,
      nonce: 10n,
      dpnsNames: ["name-0.dash"],
      publicKeys: [{ keyId: 7, matchesLookup: true }],
    });
    expect(result.requests).toBe(8);
    expect(byNonUnique).toHaveBeenCalledTimes(3);
    expect(byNonUnique.mock.calls.map((call) => call[1])).toEqual([undefined, ids[0], ids[1]]);
  });
});

describe("bare hex as an Identity lookup", () => {
  // BIP32's first test-vector master key, a public test secret: a part of 32 hex digits or more,
  // cut short, written in groups or with 0x, is never a DPNS name or an Identity ID.
  const MASTER_KEY = "e8f32e723decf4051aefac8e2c93c9c5b214313817cdb01a1494b917c8436b35";

  it("refuses a bare run of 32 hex digits or more, hyphens aside, as possible key material", () => {
    for (const value of [
      MASTER_KEY.slice(0, 32),
      MASTER_KEY.slice(0, -1),
      `0x${MASTER_KEY.slice(0, 41).toUpperCase()}`,
      (MASTER_KEY.slice(0, 32).match(/.{4}/gu) ?? []).join("-"),
    ]) {
      expect(() => normalizeIdentityLookupInput(value), value).toThrow(PrivateMaterialError);
      expect(() => normalizeIdentityLookupInput(value), value).toThrow("use name.dash");
    }
  });

  it("takes fewer hex digits, and any hex run as name.dash, as a DPNS name", () => {
    expect(normalizeIdentityLookupInput(MASTER_KEY.slice(0, 31))).toMatchObject({
      kind: "dpns-name",
    });
    expect(normalizeIdentityLookupInput(`${MASTER_KEY.slice(0, 32)}.dash`)).toMatchObject({
      kind: "dpns-name",
      dpnsName: `${MASTER_KEY.slice(0, 32)}.dash`,
    });
  });
});

describe("an Identity lookup on a line of a batch", () => {
  it("takes a DPNS name only with .dash, and every other lookup as the single field does", () => {
    for (const bare of ["alice", "1234", "dead-beef", "Alice"])
      expect(() => normalizeBatchIdentityLookupInput(bare), bare).toThrow(
        "In a batch, write each DPNS name as name.dash.",
      );
    expect(normalizeBatchIdentityLookupInput("Alice.DASH")).toMatchObject({
      kind: "dpns-name",
      dpnsName: "alice.dash",
    });
    const identifier = base58.encode(Uint8Array.from({ length: 32 }, (_, index) => index + 1));
    expect(normalizeBatchIdentityLookupInput(identifier)).toMatchObject({ kind: "identity-id" });
    expect(normalizeBatchIdentityLookupInput("ab".repeat(20))).toMatchObject({
      kind: "public-key-hash",
    });
  });

  it("refuses a Dash address, which would read as a bare name, as no Identity lookup", () => {
    // Addresses of a synthetic 20-byte hash: Core P2PKH on Mainnet (0x4c) and Testnet (0x8c), and
    // Platform P2PKH (DIP18's 0xb0) on both networks.
    const hash = new Uint8Array(20).fill(7);
    const core = createBase58check(sha256);
    const platform = (prefix: string): string =>
      bech32m.encode(prefix, bech32m.toWords(Uint8Array.of(0xb0, ...hash)));
    for (const address of [
      core.encode(Uint8Array.of(0x4c, ...hash)),
      core.encode(Uint8Array.of(0x8c, ...hash)),
      platform("dash"),
      platform("tdash"),
    ])
      expect(() => normalizeBatchIdentityLookupInput(address), address).toThrow(
        "A Dash address is no Identity lookup, so it was not looked up. Look it up with Auto detection or the Core or Platform type.",
      );
  });
});
