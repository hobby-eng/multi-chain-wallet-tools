import { describe, expect, it } from "vitest";
import { bytesToHex, hash160, hexToBytes } from "@ckd/core/crypto.js";
import { litecoinKeys } from "@ckd/coins/litecoin/index.js";
import { LITECOIN_PROFILES } from "@ckd/coins/litecoin/profiles.js";
import { BITCOIN_CASH_KEYS } from "@ckd/coins/bitcoin-cash/index.js";
import { DOGECOIN_KEYS } from "@ckd/coins/dogecoin/index.js";
import { Bip38Input } from "../src/bip38-input.js";
import { readTokenOutput } from "../src/cash-tokens.js";
import { DescriptorDecoder } from "../src/descriptor.js";
import { verifySignedMessage } from "../src/message-verifier.js";
import { buildConcreteMultisigWallet } from "../src/multisig-wallet.js";
import { InspectorNetworkChoice } from "../src/network-choice.js";
import { InspectorNetworkProfile } from "../src/network-profile.js";
import { buildPolicy } from "../src/policy.js";
import { describeScript, parsePsbt } from "../src/psbt.js";
import { analyzeInputSigning, analyzeSighash } from "../src/signing-commitments.js";
import { readTransaction } from "../src/transaction.js";
import { BIP67_KEYS } from "../src/self-test-checks.js";
import { BITCOIN_CASH_SIGHASH } from "../src/coins/bitcoin-cash-sighash.js";
import { DOGECOIN_PSBT } from "../src/self-test-vectors-dogecoin.js";
import { ELECTRON_CASH_MESSAGE } from "../src/self-test-vectors-bitcoin-cash.js";

// Public secp256k1 generator multiples 1G, 2G and 3G: no private key is derived here.
const PUBLIC_KEYS = [
  "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
  "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5",
  "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9",
].map(hexToBytes);

const p2pkh = (hash: Uint8Array) => Uint8Array.of(0x76, 0xa9, 20, ...hash, 0x88, 0xac);
const p2sh = (hash: Uint8Array) => Uint8Array.of(0xa9, 20, ...hash, 0x87);

function litecoinProfile(purpose: number) {
  const profile = LITECOIN_PROFILES.find((candidate) => candidate.purpose === purpose);
  if (profile === undefined) throw new Error(`No Litecoin purpose ${purpose}.`);
  return litecoinKeys(profile);
}

describe("the Inspector's coins agree with the Deriver's adapters", () => {
  it.each(PUBLIC_KEYS)("encodes Litecoin's three address forms of %s alike", (key) => {
    const hash = hash160(key);
    expect(describeScript(p2pkh(hash), "litecoin", "mainnet").address).toBe(
      litecoinProfile(44).address(key).address,
    );
    expect(describeScript(Uint8Array.of(0, 20, ...hash), "litecoin", "mainnet").address).toBe(
      litecoinProfile(84).address(key).address,
    );
    const nested = litecoinProfile(49).address(key);
    const description = describeScript(
      p2sh(hash160(Uint8Array.of(0, 20, ...hash))),
      "litecoin",
      "mainnet",
    );
    expect(description.address).toBe(nested.address);
    expect(description.otherForm?.address).toBe(
      nested.details?.find(({ key: field }) => field === "oldP2shAddress")?.value,
    );
  });

  it.each(PUBLIC_KEYS)("encodes Bitcoin Cash's CashAddr and legacy form of %s alike", (key) => {
    const deriver = BITCOIN_CASH_KEYS.address(key);
    const description = describeScript(p2pkh(hash160(key)), "bitcoin-cash", "mainnet");
    expect(description.address).toBe(deriver.address);
    expect(description.otherForm?.address).toBe(
      deriver.details?.find(({ key: field }) => field === "legacyAddress")?.value,
    );
  });

  it.each(PUBLIC_KEYS)("encodes Dogecoin's address of %s alike, with its dgub versions", (key) => {
    expect(describeScript(p2pkh(hash160(key)), "dogecoin", "mainnet").address).toBe(
      DOGECOIN_KEYS.address(key).address,
    );
    expect(new InspectorNetworkProfile("dogecoin", "mainnet").versions).toEqual(
      DOGECOIN_KEYS.versions,
    );
  });

  it("parses every address form back to its script, refusing another network's", () => {
    const hash = hash160(PUBLIC_KEYS[0]!);
    for (const chain of ["litecoin", "bitcoin-cash", "dogecoin"] as const) {
      const profile = new InspectorNetworkProfile(chain, "mainnet");
      const forms = [profile.p2pkhForms(hash), profile.p2shForms(hash)];
      for (const { address, otherForm } of forms)
        for (const text of [address, otherForm?.address].filter((value) => value !== undefined))
          expect(bytesToHex(profile.addressScript(text)), text).toMatch(/^(?:76a914|a914)/u);
      const testnet = new InspectorNetworkProfile(chain, "testnet");
      expect(() => testnet.addressScript(forms[0]!.address)).toThrow();
    }
  });
});

describe("network choices of the new coins", () => {
  it("keeps a test network when a coin without regtest is chosen", () => {
    expect(InspectorNetworkChoice.transition("dogecoin", "regtest")).toBe("testnet");
    expect(InspectorNetworkChoice.offers("litecoin", "regtest")).toBe(true);
    expect(InspectorNetworkChoice.offers("bitcoin-cash", "regtest")).toBe(true);
  });
});

/** Bitcoin Cash's rule over BIP143's analysis, as the signing analysis applies it. */
const forkid = (value: number, correspondingOutput = true) =>
  BITCOIN_CASH_SIGHASH.analyze(value, (base) =>
    analyzeSighash(base, "segwit-v0", correspondingOutput),
  );

describe("Bitcoin Cash signature hashes", () => {
  it.each([
    [0x41, "SIGHASH_ALL | FORKID", true, false],
    [0xc1, "SIGHASH_ALL | ANYONECANPAY | FORKID", true, true],
    [0x61, "SIGHASH_ALL | UTXOS | FORKID", true, false],
    [0x42, "SIGHASH_NONE | FORKID", true, true],
  ])("reads 0x%s as %s", (value, label, known, unusual) => {
    expect(forkid(value)).toMatchObject({
      label,
      known,
      unusual,
      currentInputAmount: "Committed",
    });
  });

  it("refuses a sighash without FORKID, and UTXOS with ANYONECANPAY", () => {
    expect(forkid(0x01)).toMatchObject({
      label: "Sighash 0x01 without SIGHASH_FORKID",
      known: false,
      outputs: "Invalid · Bitcoin Cash nodes refuse this signature hash",
    });
    expect(forkid(0xe1)).toMatchObject({ known: false, unusual: true });
  });

  it("commits no output for SINGLE without a corresponding output, as BIP143 does", () => {
    expect(forkid(0x43, false).outputs).toBe("No corresponding output is committed");
  });

  it("commits every spent output under SIGHASH_UTXOS", () => {
    expect(forkid(0x61).otherInputs).toBe(
      "Committed · with every spent output's amount and script (SIGHASH_UTXOS)",
    );
  });
});

describe("CashTokens outputs", () => {
  const category = Array.from({ length: 32 }, (_, index) => index);
  const locking = p2pkh(hash160(PUBLIC_KEYS[0]!));

  it("names the token data and reads the address after it", () => {
    // HasCommitmentLength | HasNFT | HasAmount, minting capability, commitment abcd, amount 5.
    const script = Uint8Array.of(0xef, ...category, 0x72, 2, 0xab, 0xcd, 5, ...locking);
    const description = describeScript(script, "bitcoin-cash", "mainnet");
    expect(description.tokens).toBe(
      `CashTokens · category ${bytesToHex(Uint8Array.from(category).reverse())} · minting NFT with commitment abcd · fungible amount 5`,
    );
    expect(description).toMatchObject({
      type: "P2PKH",
      address: describeScript(locking, "bitcoin-cash", "mainnet").address,
    });
  });

  it("reads an NFT commitment of 128 bytes, the limit since upgrade 12, and refuses 129", () => {
    for (const [length, readable] of [
      [128, true],
      [129, false],
    ] as const) {
      const commitment = new Uint8Array(length).fill(7);
      const script = Uint8Array.of(0xef, ...category, 0x60, length, ...commitment, ...locking);
      expect(
        describeScript(script, "bitcoin-cash", "mainnet").address !== null,
        String(length),
      ).toBe(readable);
    }
  });

  it("checks a redeem script against the locking bytecode after the token prefix", () => {
    const redeem = hexToBytes(`51`);
    const tokenP2sh = Uint8Array.of(0xef, ...category, 0x10, 5, ...p2sh(hash160(redeem)));
    // One input whose UTXO (0x00) is a token-carrying P2SH output, and its redeem script (0x04).
    const output = Uint8Array.of(...new Uint8Array(8), tokenP2sh.length, ...tokenP2sh);
    const unsigned =
      "0200000001" + "00".repeat(32) + "00000000" + "00" + "ffffffff" + "00" + "00000000";
    const psbt =
      "70736274ff0100" +
      (unsigned.length / 2).toString(16).padStart(2, "0") +
      unsigned +
      "00" +
      "0100" +
      output.length.toString(16).padStart(2, "0") +
      bytesToHex(output) +
      "010401" +
      "51" +
      "00";
    const parsed = parsePsbt(psbt, "bitcoin-cash");
    expect(
      parsed.inputVerification[0]?.find(
        // Bitcoin Cash Node defines no witness script: the check speaks of the redeem script.
        ({ relationship }) => relationship === "Redeem script commitment",
      )?.status,
    ).toBe("verified");
  });

  it.each([
    ["a reserved bit", 0x90],
    ["no token at all", 0x00],
    ["a capability without an NFT", 0x11],
  ])("names a malformed prefix with %s and derives no address", (_label, bitfield) => {
    const script = Uint8Array.of(0xef, ...category, bitfield, 5, ...locking);
    expect(readTokenOutput(script)?.summary).toBe(
      "CashTokens prefix 0xef with malformed token data, which cannot be read",
    );
    expect(describeScript(script, "bitcoin-cash", "mainnet").address).toBeNull();
  });

  it("reads no tokens on another coin, and names Bitcoin Cash's 32-byte P2SH", () => {
    const script = Uint8Array.of(0xef, ...category, 0x10, 5, ...locking);
    expect(describeScript(script, "litecoin", "mainnet").tokens).toBeNull();
    const p2sh32 = Uint8Array.of(0xaa, 0x20, ...new Uint8Array(32), 0x87);
    // Bitcoin Cash Node 29.2.0's decodescript of this script.
    expect(describeScript(p2sh32, "bitcoin-cash", "mainnet")).toMatchObject({
      type: "P2SH32",
      address: "bitcoincash:pvqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqae05xh4w",
    });
    expect(describeScript(p2sh32, "bitcoin", "mainnet").type).toBe("Non-standard / unrecognized");
  });
});

describe("Litecoin and Dogecoin transactions", () => {
  it("refuses a Litecoin transaction with MWEB data, naming it", () => {
    // Version 2, marker 0, flags 0x09 (witness and MWEB), then no inputs.
    expect(() => readTransaction(hexToBytes("02000000000901"), "litecoin")).toThrow(/MWEB/u);
    expect(() => readTransaction(hexToBytes("02000000000901"), "bitcoin")).toThrow(
      "Bitcoin transaction contains unsupported witness flags.",
    );
  });

  it("refuses a witness serialization on Dogecoin, which has no SegWit", () => {
    expect(() => readTransaction(hexToBytes("020000000001"), "dogecoin")).toThrow();
  });

  it("states that Dogecoin enforces no relative lock", () => {
    // The Dogecoin vector's transaction, at version 2, with a sequence that encodes 10 blocks.
    const psbt = DOGECOIN_PSBT.psbt;
    const parsed = parsePsbt(psbt, "dogecoin");
    const transaction = parsed.transaction!;
    const relative = {
      ...parsed,
      transaction: {
        ...transaction,
        version: 2,
        inputs: [{ ...transaction.inputs[0]!, sequence: 10 }],
      },
    };
    expect(analyzeInputSigning(relative, 0).relativeLocktime).toBe(
      "Not enforced · Dogecoin has no BIP68 relative locks",
    );
    expect(analyzeInputSigning(relative, 0).rbf).toBe("Opt-in RBF signaled · sequence 0x0000000a");
  });
});

describe("the tabs refuse what a coin cannot do", () => {
  const G = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
  const descriptor = (text: string, chain: "litecoin" | "bitcoin-cash" | "dogecoin") => () =>
    new DescriptorDecoder(text, { chain });

  it("decodes Litecoin's SegWit descriptors and refuses its missing Taproot", () => {
    expect(
      new DescriptorDecoder(`wpkh(${G})`, { chain: "litecoin" }).decode().compiledOutput,
    ).toBeDefined();
    expect(descriptor(`tr(${G.slice(2)})`, "litecoin")).toThrow(
      expect.objectContaining({ code: "descriptor.segwit" }),
    );
  });

  it("limits Bitcoin Cash to legacy descriptors and gives Dogecoin none", () => {
    expect(descriptor(`wpkh(${G})`, "bitcoin-cash")).toThrow(
      expect.objectContaining({
        code: "descriptor.legacy",
        message: expect.stringMatching(/^Bitcoin Cash descriptors are limited to legacy/u),
      }),
    );
    expect(descriptor(`pkh(${G})`, "dogecoin")).toThrow(
      expect.objectContaining({
        code: "descriptor.none",
        message: "Dogecoin has no output descriptors; decode its Script hex instead.",
      }),
    );
  });

  it("offers each coin its own output forms and locks in the policy builder", () => {
    const request = {
      network: "mainnet",
      required: 2,
      publicKeys: BIP67_KEYS,
      keyOrder: "bip67",
      lockKind: "none",
      lockValue: 0,
    } as const;
    expect(() => buildPolicy({ ...request, chain: "litecoin", bitcoinWrapper: "p2tr" })).toThrow(
      "Litecoin policy construction supports Native P2WSH and Legacy P2SH only.",
    );
    expect(() =>
      buildPolicy({
        ...request,
        chain: "dogecoin",
        bitcoinWrapper: "p2sh",
        lockKind: "relative-blocks",
        lockValue: 10,
      }),
    ).toThrow(/Dogecoin enforces no relative locks/u);
    const custom = buildPolicy({
      ...request,
      chain: "bitcoin-cash",
      bitcoinWrapper: "p2sh",
      lockKind: "height",
      lockValue: 900_000,
      mode: "delayed-recovery",
      recoveryPublicKey: G,
    });
    expect(custom.descriptor).toMatch(/^raw\(a914[0-9a-f]{40}87\)#/u);
    expect(custom.compatibility).toMatch(/^ADVANCED CUSTOM BITCOIN CASH SCRIPT/u);
  });

  it("gives each node its own import, and leaves Dogecoin to the policy builder", () => {
    const request = {
      network: "testnet",
      required: 2,
      publicKeys: BIP67_KEYS,
      keyOrder: "bip67",
      wrapper: "p2wsh",
    } as const;
    const litecoin = buildConcreteMultisigWallet({ ...request, chain: "litecoin" });
    // Litecoin Core v0.21 has no descriptor wallets: its import is importmulti (watch-only).
    expect(litecoin.importText).toMatch(/^litecoin-cli -testnet importmulti '/u);
    expect(litecoin.address).toMatch(/^tltc1q/u);
    // Bitcoin Cash has no SegWit: P2WSH is refused, never turned into P2SH (AUD-035-API001).
    expect(() => buildConcreteMultisigWallet({ ...request, chain: "bitcoin-cash" })).toThrow(
      expect.objectContaining({ code: "multisig.wrapper" }),
    );
    const bitcoinCash = buildConcreteMultisigWallet({
      ...request,
      chain: "bitcoin-cash",
      wrapper: "p2sh",
    });
    expect(bitcoinCash.address).toMatch(/^bchtest:p/u);
    expect(bitcoinCash.importJson).toBe("");
    expect(bitcoinCash.importText).toMatch(/^# Bitcoin Cash Node has no descriptor wallet/u);
    expect(() => buildConcreteMultisigWallet({ ...request, chain: "dogecoin" })).toThrow(
      expect.objectContaining({ code: "multisig.chain" }),
    );
  });

  it("offers BIP38 for every coin and refuses a chain the Inspector does not read", () => {
    for (const chain of ["bitcoin", "bitcoin-cash", "dash", "dogecoin", "litecoin"])
      expect(Bip38Input.chain(chain)).toBe(chain);
    expect(() => Bip38Input.chain("ethereum")).toThrow();
  });
});

describe("compact message verification of the new coins", () => {
  // Litecoin Core test/functional/rpc_signmessage.py's message and signature, whose testnet
  // address mpLQjfK79b7CCV4VMJWEWAj5Mpx8Up5zxB the Deriver re-encodes for mainnet; the
  // typed-header signatures and their addresses are the Deriver's, from the published r || s
  // (packages/coin-protocols/tests/litecoin-message-signing.test.ts).
  const MESSAGE = "This is just a test message";
  const R_S =
    "Gve8AOjIcu+a/nYW1PABSfmp2oQlEqLIOwPgNW5/Y5teggr8S0vy4SMdjL2Viv3iuBZjJbhvyBo0tv5m3H63b8=";

  it("verifies Litecoin Core's published testnet vector", async () => {
    const result = await verifySignedMessage(
      "mpLQjfK79b7CCV4VMJWEWAj5Mpx8Up5zxB",
      MESSAGE,
      `I${R_S}`,
      "litecoin",
      "testnet",
    );
    expect(result).toMatchObject({
      valid: true,
      format: "Litecoin compact P2PKH · compressed key",
    });
  });

  it.each([
    ["LU3QhpXxRDuzgBH2osX9xGaWi3ihkjGdKH", `I${R_S}`, "Litecoin compact P2PKH · compressed key"],
    [
      "MDxzgdz1A29o9XF1nXi8wwLF1Ns1jgbZL3",
      `J${R_S}`,
      "Litecoin compact P2SH-P2WPKH (BIP137) · compressed key",
    ],
    [
      "ltc1qvza2pay5kwxw8j2qm6n87wqym3fdr7u55fd9ep",
      `K${R_S}`,
      "Litecoin compact P2WPKH (BIP137) · compressed key",
    ],
  ])("verifies %s and names its format", async (address, signature, format) => {
    const result = await verifySignedMessage(address, MESSAGE, signature, "litecoin", "mainnet");
    expect(result).toMatchObject({ valid: true, format, recoveredAddress: address });
    const other = await verifySignedMessage(
      address,
      `${MESSAGE}!`,
      signature,
      "litecoin",
      "mainnet",
    );
    expect(other.valid).toBe(false);
  });

  it("reads a Bitcoin Cash CashAddr without its prefix or in upper case", async () => {
    // Electron Cash's vector (self-test-vectors-bitcoin-cash.ts).
    const { cashAddr, message, signature } = ELECTRON_CASH_MESSAGE;
    for (const address of [cashAddr.slice("bitcoincash:".length), cashAddr.toUpperCase()]) {
      const result = await verifySignedMessage(
        address,
        message,
        signature,
        "bitcoin-cash",
        "mainnet",
      );
      expect(result).toMatchObject({ valid: true, recoveredAddress: cashAddr });
    }
  });

  it("reads a Litecoin Bech32 address written in upper case", async () => {
    const address = "ltc1qvza2pay5kwxw8j2qm6n87wqym3fdr7u55fd9ep";
    const result = await verifySignedMessage(
      address.toUpperCase(),
      MESSAGE,
      `K${R_S}`,
      "litecoin",
      "mainnet",
    );
    expect(result).toMatchObject({ valid: true, recoveredAddress: address });
  });

  it("refuses a BIP137 header on Dogecoin, whose wallets write Bitcoin Core's", async () => {
    const signature = `K${R_S}`;
    await expect(
      verifySignedMessage(
        "DFpN6QqFfUm3gKNaxN6tNcab1FArL9cZLE",
        "m",
        signature,
        "dogecoin",
        "mainnet",
      ),
    ).rejects.toThrow("Dogecoin compact signature header must be from 27 to 34.");
  });
});
