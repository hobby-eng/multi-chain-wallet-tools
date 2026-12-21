// The Inspector's multisig wallets and their Dash Core imports: concrete and ranged wallets, BIP67
// order, key limits, network versions and cosigner origins.
import { describe, expect, it } from "vitest";
import { HDKey } from "@scure/bip32";
import { bytesToHex, secp256k1 } from "@ckd/core/crypto.js";
import { getDashNetwork } from "@ckd/core/networks.js";
import { decodeDescriptor, descriptorChecksum } from "../src/descriptor.js";
import { buildDashCoreImport } from "../src/dash-import.js";
import {
  buildConcreteMultisigWallet,
  buildRangedWallet,
  concreteDescriptor,
} from "../src/multisig-wallet.js";
import { buildPolicy, policyHex } from "../src/policy.js";
import { DASH_CORE_BIP67_VECTORS } from "./psbt-fixtures.js";
describe("multisig wallets and Dash Core imports", () => {
  it("exports a full Dash Core v21 descriptor plus explicit legacy and address fallbacks", () => {
    const payload =
      "sh(sortedmulti(1,02a607f5d60a500fe36478f510fd6121addddbd0aff20bdb019609abfaba7503a9))";
    const descriptor = `${payload}#${descriptorChecksum(payload)}`;
    const exported = buildDashCoreImport(
      "7WfjqozJ8GGMLEo5Hoh8jvBSpFk29PrqjR",
      "51",
      descriptor,
      "mainnet",
    );
    expect(exported.legacyCommand).toMatch(/^dash-cli importmulti /u);
    expect(exported.legacyCommand).toContain(`"redeemscript":"51"`);
    expect(exported.fullPolicyGuiCommand).toMatch(/^importdescriptors /u);
    expect(exported.fullPolicyGuiCommand).toContain(descriptor);
    expect(exported.addressFallbackGuiCommand).toContain(
      "addr(7WfjqozJ8GGMLEo5Hoh8jvBSpFk29PrqjR)#xzphyxv5",
    );
    expect(JSON.parse(exported.rpcJson)).toMatchObject({
      method: "importdescriptors",
      params: [[{ desc: descriptor, timestamp: "now", active: false, internal: false }]],
    });
  });

  it("names the selected network in the legacy dash-cli command (R62 L-2)", () => {
    // A Dash testnet P2SH address (a relative-locked 2-of-2); the RPC JSON is network-neutral.
    const testnet = buildDashCoreImport(
      "8yZHEs85oPTcpiV7f2GVLYuuyBgTrcVi21",
      "51",
      "raw(51)",
      "testnet",
    );
    expect(testnet.legacyCommand).toMatch(/^dash-cli -testnet importmulti /u);
    expect(testnet.fullPolicyGuiCommand).toBeNull();
    expect(testnet.rpcMethod).toBe("importmulti");
    expect(JSON.parse(testnet.rpcJson)).toMatchObject({ method: "importmulti" });
  });

  it("builds the documented Dash 2-of-3 P2SH example", () => {
    const policy = buildPolicy({
      chain: "dash",
      network: "testnet",
      required: 2,
      publicKeys: [
        "03fa8866cccae3c975a72884443a351801a0ea9721cbe7215586ddd6fab5f39f26",
        "03b2259f42a241f4870e794521594f2af7aadf0e4c580a43582e58630e46186346",
        "038007ef6fd812d73da054271b68a42dae06672cff2a30b2814935537e5930ebf6",
      ],
      lockKind: "none",
      lockValue: 0,
      bitcoinWrapper: "p2sh",
    });

    expect(policy.address).toBe("8meEZF54K7GxhHhdLCCeNwFQjHENv4CK86");
    expect(policy.compatibility).toContain("watch-only by itself");
    expect(policyHex(policy).redeemScript).toBe(
      "522103fa8866cccae3c975a72884443a351801a0ea9721cbe7215586ddd6fab5f39f262103b2259f42a241f4870e794521594f2af7aadf0e4c580a43582e58630e4618634621038007ef6fd812d73da054271b68a42dae06672cff2a30b2814935537e5930ebf653ae",
    );
  });

  it("makes concrete supplied-order and BIP67 descriptors explicit", () => {
    const keys = [
      "03fa8866cccae3c975a72884443a351801a0ea9721cbe7215586ddd6fab5f39f26",
      "03b2259f42a241f4870e794521594f2af7aadf0e4c580a43582e58630e46186346",
    ];
    const supplied = concreteDescriptor("bitcoin", "p2sh", 2, keys, "supplied");
    const sorted = concreteDescriptor("bitcoin", "p2sh", 2, keys, "bip67");
    expect(supplied).toMatch(/^sh\(multi\(2,03fa/u);
    expect(sorted).toMatch(/^sh\(sortedmulti\(2,03b2/u);
    expect(supplied).not.toBe(sorted);
    const policy = buildPolicy({
      chain: "bitcoin",
      network: "mainnet",
      required: 2,
      publicKeys: keys,
      keyOrder: "bip67",
      lockKind: "none",
      lockValue: 0,
      bitcoinWrapper: "p2sh",
    });
    expect(policy.spendingRequirement).toContain("BIP67 lexicographic sortedmulti");
    const dashDescriptor = concreteDescriptor("dash", "p2sh", 2, keys, "bip67");
    const decoded = decodeDescriptor(dashDescriptor, { chain: "dash", network: "mainnet" });
    expect(decoded.classification).toContain("sh output descriptor");
    expect(
      decoded.compiledOutput?.rows.some(
        ({ label, value }) => label === "Address" && value.startsWith("7"),
      ),
    ).toBe(true);
  });

  it("builds one concrete multisig wallet output with import payloads", () => {
    const keys = [
      "03fa8866cccae3c975a72884443a351801a0ea9721cbe7215586ddd6fab5f39f26",
      "03b2259f42a241f4870e794521594f2af7aadf0e4c580a43582e58630e46186346",
    ];
    const wallet = buildConcreteMultisigWallet({
      chain: "dash",
      network: "mainnet",
      required: 2,
      keyOrder: "supplied",
      wrapper: "p2sh",
      publicKeys: keys,
    });
    expect(wallet.address).toMatch(/^7/u);
    expect(wallet.descriptor).toMatch(/^sh\(multi\(2,/u);
    expect(wallet.importText).toMatch(/^dash-cli importdescriptors/u);
    expect(JSON.parse(wallet.importJson)).toMatchObject({ method: "importdescriptors" });
    expect(wallet.orderedPublicKeys).toEqual(keys);
    expect(wallet.derivationDetails).toContain("child public key supplied directly");
  });

  it("builds one concrete multisig address directly from account xpubs at a selected suffix", () => {
    const accounts = [51, 52].map((value) => {
      const seed = new Uint8Array(32).fill(value);
      return HDKey.fromMasterSeed(seed).derive("m/48'/1'/0'/0'");
    });
    const xpubs = accounts.map(
      (account, index) =>
        `[${index === 0 ? "aaaaaaaa" : "bbbbbbbb"}/48h/1h/0h/0h]${account.publicExtendedKey}`,
    );
    const concrete = buildConcreteMultisigWallet({
      chain: "dash",
      network: "mainnet",
      required: 2,
      keyOrder: "bip67",
      wrapper: "p2sh",
      publicKeys: xpubs,
      branch: 0,
      index: 3,
    });
    const ranged = buildRangedWallet({
      chain: "dash",
      network: "mainnet",
      required: 2,
      keyOrder: "bip67",
      wrapper: "p2sh",
      accountXpubs: xpubs,
      branches: [0],
      startIndex: 3,
      endIndex: 3,
    });
    expect(concrete.address).toBe(ranged.rows[0]?.address);
    expect(concrete.redeemScript).toBe(ranged.rows[0]?.redeemScript);
    expect(concrete.derivationDetails).toContain("account xpub -> /0/3");
  });

  it("still rejects xpubs in the low-level concrete public-key-only policy builder", () => {
    expect(() =>
      buildPolicy({
        chain: "dash",
        network: "mainnet",
        required: 1,
        publicKeys: [
          "xpub6EHhWk3orDvW8dgKQVfpFCV1WSY2iqmNxkNYQRA76Sp4X3rD3kfSf6Bp6PsCHcTV4vZWGZDDRXs6UhX9HCwFxK8poPZP1GLAdHqVns5NtWj",
        ],
        lockKind: "none",
        lockValue: 0,
        bitcoinWrapper: "p2sh",
      }),
    ).toThrow(/account xpub, not a compressed child public key/u);
  });

  it("matches Dash Core official BIP67 sortedmulti P2SH vectors", () => {
    for (const vector of DASH_CORE_BIP67_VECTORS) {
      const policy = buildPolicy({
        chain: "dash",
        network: "testnet",
        required: 2,
        publicKeys: vector.keys,
        keyOrder: "bip67",
        lockKind: "none",
        lockValue: 0,
        bitcoinWrapper: "p2sh",
      });
      expect(policy.address).toBe(vector.address);
      expect(policyHex(policy).redeemScript).toBe(vector.script);
    }
  });

  it("builds a ranged Bitcoin P2SH watch-only wallet from account xpubs", () => {
    const accounts = [21, 22].map((value) => {
      const seed = new Uint8Array(32).fill(value);
      return HDKey.fromMasterSeed(seed).derive("m/48'/0'/0'/2'");
    });
    const wallet = buildRangedWallet({
      chain: "bitcoin",
      network: "mainnet",
      required: 2,
      keyOrder: "supplied",
      wrapper: "p2sh",
      accountXpubs: accounts.map(
        (account, index) =>
          `[${index === 0 ? "aaaaaaaa" : "bbbbbbbb"}/48h/0h/0h/2h]${account.publicExtendedKey}`,
      ),
      branches: [0, 1],
      startIndex: 0,
      endIndex: 1,
    });
    expect(wallet.descriptors).toHaveLength(2);
    expect(wallet.descriptors[0]?.descriptor).toContain("sh(multi(2,[aaaaaaaa/48h/0h/0h/2h]");
    expect(wallet.descriptors[0]?.descriptor).toContain("/0/*))#");
    expect(wallet.descriptors[1]).toMatchObject({ branch: 1, label: "change /1/*" });
    expect(wallet.rows).toHaveLength(4);
    expect(wallet.rows[0]?.address).toMatch(/^3/u);
    expect(wallet.rows[0]?.pathSuffix).toBe("/0/0");
    expect(wallet.rows[0]?.publicKeys).toEqual(
      accounts.map((account) => bytesToHex(account.deriveChild(0).deriveChild(0).publicKey!)),
    );
    const importJson = JSON.parse(wallet.importJson);
    expect(importJson).toHaveLength(2);
    expect(importJson.map((item: { internal: boolean }) => item.internal)).toEqual([false, true]);
    expect(importJson[0].range).toEqual([0, 1]);
    expect(wallet.importText).toContain("bitcoin-cli -named createwallet");
    expect(importJson.every((item: { active: boolean }) => item.active)).toBe(true);
    expect(importJson.map((item: { next_index: number }) => item.next_index)).toEqual([0, 0]);
    expect(wallet.derivationDetails).toContain("supplied-order multi");
  });

  it("builds a ranged Dash P2SH watch-only import set and BIP67-sorted scripts", () => {
    const accounts = [31, 32, 33].map((value) => {
      const seed = new Uint8Array(32).fill(value);
      return HDKey.fromMasterSeed(seed, getDashNetwork("testnet").versions).derive(
        "m/48'/5'/0'/0'",
      );
    });
    const wallet = buildRangedWallet({
      chain: "dash",
      network: "testnet",
      required: 2,
      keyOrder: "bip67",
      wrapper: "p2sh",
      accountXpubs: accounts.map(
        (account, index) =>
          `[${String(index + 1).repeat(8)}/48h/5h/0h/0h]${account.publicExtendedKey}`,
      ),
      branches: [0, 1],
      startIndex: 0,
      endIndex: 0,
    });
    expect(wallet.descriptors[0]?.descriptor).toContain("sh(sortedmulti(2,");
    expect(wallet.rows).toHaveLength(2);
    expect(wallet.rows[0]?.address).toMatch(/^[78]/u);
    expect(wallet.rows[0]?.publicKeys).toEqual(
      [...wallet.rows[0]!.publicKeys].sort((left, right) => left.localeCompare(right)),
    );
    const importJson = JSON.parse(wallet.importJson);
    expect(importJson).toMatchObject({ method: "importdescriptors" });
    expect(importJson.params[0]).toHaveLength(2);
    expect(importJson.params[0][0]).toMatchObject({
      desc: wallet.descriptors[0]?.descriptor,
      range: [0, 0],
      next_index: 0,
      active: true,
      internal: false,
    });
    expect(importJson.params[0][0]).not.toHaveProperty("label");
    expect(importJson.params[0][1]).toMatchObject({ active: true, internal: true });
    expect(importJson.params[0][1]).not.toHaveProperty("label");
    expect(wallet.importText).toContain("disable_private_keys=true blank=true descriptors=true");
    expect(wallet.importText).toContain("-rpcwallet=multisig-watch-only importdescriptors");
    expect(wallet.derivationDetails).toContain("BIP67 sortedmulti P2SH");
  });

  it("accepts the public checksummed pkh descriptor exported by a Dash Core signer wallet", () => {
    const account = HDKey.fromMasterSeed(
      new Uint8Array(32).fill(62),
      getDashNetwork("mainnet").versions,
    ).derive("m/44'/5'/0'");
    const keyExpression = `[a1b2c3d4/44h/5h/0h]${account.publicExtendedKey}`;
    const body = `pkh(${keyExpression}/0/*)`;
    const wallet = buildRangedWallet({
      chain: "dash",
      network: "mainnet",
      required: 1,
      keyOrder: "bip67",
      wrapper: "p2sh",
      accountXpubs: [`${body}#${descriptorChecksum(body)}`],
      branches: [0, 1],
      startIndex: 0,
      endIndex: 0,
    });
    expect(wallet.descriptors[0]?.descriptor).toContain(`sh(sortedmulti(1,${keyExpression}/0/*))#`);
    expect(wallet.descriptors[1]?.descriptor).toContain(`sh(sortedmulti(1,${keyExpression}/1/*))#`);
  });

  it("uses script-family multisig key limits", () => {
    const compressedKeys = Array.from({ length: 16 }, (_, index) =>
      bytesToHex(secp256k1.getPublicKey(new Uint8Array(32).fill(index + 1), true)),
    );
    expect(() =>
      buildConcreteMultisigWallet({
        chain: "dash",
        network: "mainnet",
        required: 2,
        keyOrder: "bip67",
        wrapper: "p2sh",
        publicKeys: compressedKeys,
      }),
    ).toThrow(/1 to 15/u);
    expect(() =>
      buildConcreteMultisigWallet({
        chain: "bitcoin",
        network: "mainnet",
        required: 2,
        keyOrder: "bip67",
        wrapper: "p2wsh",
        publicKeys: compressedKeys,
      }),
    ).not.toThrow();
  });

  it("explains mainnet xpub versus testnet tpub mismatches", () => {
    const account = HDKey.fromMasterSeed(
      new Uint8Array(32).fill(61),
      getDashNetwork("mainnet").versions,
    ).derive("m/48'/5'/0'/0'");
    expect(() =>
      buildRangedWallet({
        chain: "dash",
        network: "testnet",
        required: 1,
        keyOrder: "bip67",
        wrapper: "p2sh",
        accountXpubs: [account.publicExtendedKey],
        branches: [0],
        startIndex: 0,
        endIndex: 0,
      }),
    ).toThrow(/mainnet xpub/u);
  });

  it("preserves each independent cosigner origin instead of requiring matching account paths", () => {
    const first = HDKey.fromMasterSeed(
      new Uint8Array(32).fill(41),
      getDashNetwork("mainnet").versions,
    ).derive("m/48'/5'/0'/0'");
    const second = HDKey.fromMasterSeed(
      new Uint8Array(32).fill(42),
      getDashNetwork("mainnet").versions,
    ).derive("m/45'/0");
    const wallet = buildRangedWallet({
      chain: "dash",
      network: "mainnet",
      required: 2,
      keyOrder: "supplied",
      wrapper: "p2sh",
      accountXpubs: [
        `[aaaaaaaa/48h/5h/0h/0h]${first.publicExtendedKey}`,
        `[bbbbbbbb/45h/0]${second.publicExtendedKey}`,
      ],
      branches: [0],
      startIndex: 0,
      endIndex: 0,
    });
    expect(wallet.descriptors[0]?.descriptor).toContain("/48h/5h/0h/0h");
    expect(wallet.descriptors[0]?.descriptor).toContain("/45h/0");
  });
});
