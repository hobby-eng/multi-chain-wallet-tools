import { describe, expect, it } from "vitest";
import { decryptBip38Key } from "../src/bip38-decryptor.js";

// BIP38's two keys without EC multiplication, "TestingOneTwoThree" uncompressed and "Satoshi"
// compressed (bip-0038.mediawiki), encrypted for each coin's own P2PKH address. The values come
// from test/oracles/bip38_oracle.py, which first reproduces BIP38's published vectors; the PyPI
// package bip38 1.5.1 gives the same encrypted keys and addresses.
const UNCOMPRESSED_KEY = "cbf4b9f70470856bb4f40f80b87edb90865997ffee6df315ab166d713af433a5";
const COMPRESSED_KEY = "09c2686880095b1a4c249ee3ac4eea8a014f11e6f986d0b5025ac1f39afbd9ae";

const CASES = [
  {
    chain: "litecoin",
    passphrase: "TestingOneTwoThree",
    encrypted: "6PRN5VK4JF3nwBuPWMkAe1gWdDsGwUjddrNAW2bC8XYEgPGKYTTLG2h4ri",
    key: UNCOMPRESSED_KEY,
    address: "Ld43cyBMV9m47oV5k8x3m7sJHLAnaNC9mq",
    legacy: null,
    wif: "6vfqq8NqzNLtvkuWv2Lw4afPp1Bn7L3WmSTKs3LCc6bWjDkycfE",
    compressed: false,
  },
  {
    chain: "litecoin",
    passphrase: "Satoshi",
    encrypted: "6PYNABbD98Y6wdjhrTXdVraZhhUAMuGPapUwzZvBxg6YatKHs4F5b15qfZ",
    key: COMPRESSED_KEY,
    address: "LbzLsABkLk5MJ7zq98rrhaaToyPEHUJaj1",
    legacy: null,
    wif: "T3NwwsyoN6yuH9AZw5qvUCVNcZTPckiwqyXodACc6oVGtCTs6wZC",
    compressed: true,
  },
  {
    chain: "dogecoin",
    passphrase: "TestingOneTwoThree",
    encrypted: "6PRPmE7GvNUySQMUGKpeMrUPcpfJDyRB69GHyH6NrqKEVBGVBL3WJpeceb",
    key: UNCOMPRESSED_KEY,
    address: "DNyBu1pAhuRHPzyXJaxK2ry8xFXomuszbX",
    legacy: null,
    wif: "6KgSexJGeiApVzSpbbAwtosTKx6rQeskbwBPULx4iJUXr2nJVpS",
    compressed: false,
  },
  {
    chain: "dogecoin",
    passphrase: "Satoshi",
    encrypted: "6PYUoqMrNQVh8ygWbpX2jGNXndP2MBgN4E2XY9iCaaRdLAPBghH5vop7CK",
    key: COMPRESSED_KEY,
    address: "DMuV9CpZZVjaaKVGhas7yKgJUtkFTBco7J",
    legacy: null,
    wif: "QNwbeyVcDLVRjpvjyijr94nc8jqebDqrv2KTYyxuGBvTpEugfx8A",
    compressed: true,
  },
  {
    // Bitcoin Cash's legacy address is Bitcoin's, so BIP38's own vectors are its keys too.
    chain: "bitcoin-cash",
    passphrase: "TestingOneTwoThree",
    encrypted: "6PRVWUbkzzsbcVac2qwfssoUJAN1Xhrg6bNk8J7Nzm5H7kxEbn2Nh2ZoGg",
    key: UNCOMPRESSED_KEY,
    address: "bitcoincash:qrpe9yah9cn9lw2rqx2z873e2zz52998puwu2js9gd",
    legacy: "1Jq6MksXQVWzrznvZzxkV6oY57oWXD9TXB",
    wif: "5KN7MzqK5wt2TP1fQCYyHBtDrXdJuXbUzm4A9rKAteGu3Qi5CVR",
    compressed: false,
  },
  {
    chain: "bitcoin-cash",
    passphrase: "Satoshi",
    encrypted: "6PYLtMnXvfG3oJde97zRyLYFZCYizPU5T3LwgdYJz1fRhh16bU7u6PPmY7",
    key: COMPRESSED_KEY,
    address: "bitcoincash:qzm7wt4hmgqcccs7x9ppx2zgjtpg435dzvjhl7zzgd",
    legacy: "1HmPbwsvG5qJ3KJfxzsZRZWhbm1xBMuS8B",
    wif: "KwYgW8gcxj1JWJXhPSu4Fqwzfhp5Yfi42mdYmMa4XqK7NJxXUSK7",
    compressed: true,
  },
] as const;

describe("BIP38 decryption for Litecoin, Dogecoin and Bitcoin Cash", () => {
  it.each(CASES)(
    "decrypts a $chain key encrypted for its own address ($passphrase)",
    async ({ chain, passphrase, encrypted, key, address, legacy, wif, compressed }) => {
      const decrypted = await decryptBip38Key(encrypted, passphrase, chain, "mainnet");
      expect(decrypted).toEqual({
        address,
        otherForm: legacy === null ? null : { label: "Legacy address", address: legacy },
        privateKeyHex: key,
        wif,
        compressed,
      });
    },
    60_000,
  );

  it.each([
    // Dogecoin's testnet versions (113, 241) differ from Bitcoin's; Bitcoin Cash's regtest shows its
    // address in CashAddr with the bchreg prefix, beside the legacy form BIP38 hashed.
    [
      "dogecoin",
      "testnet",
      "6PYNjj8aZ83tcjnQwHEo2EMAZtzoWLi4LiCPSTah2MEUigBGGStVew7qX1",
      "nkxYsDZUVUCJTJ4TjQWaDjGbim8YUASXsE",
      null,
      "cf4w7NQGk6Xqcn2Vt1VyDWe2noWnsxMCRh2Gzgim1uUYBiTNJnY6",
    ],
    [
      "bitcoin-cash",
      "regtest",
      "6PYR63Hbut6L25z7t9mufV6wiiqcjfkV3AEKkyKCCNUZXoE6f8yoAc4JPq",
      "bchreg:qzm7wt4hmgqcccs7x9ppx2zgjtpg435dzvvedcrxvh",
      "mxHLtzxu57GYpRnHgZqwFUj2Tkcf5LPQg5",
      "cMufy3gUPnhZfjzxmriBdAT4Hw7VD7ok6on1sn2a2wy7d41whF9n",
    ],
  ] as const)(
    "decrypts a %s %s key with that network's address and WIF",
    async (chain, network, encrypted, address, legacy, wif) => {
      const decrypted = await decryptBip38Key(encrypted, "Satoshi", chain, network);
      expect(decrypted).toEqual({
        address,
        otherForm: legacy === null ? null : { label: "Legacy address", address: legacy },
        privateKeyHex: COMPRESSED_KEY,
        wif,
        compressed: true,
      });
    },
    60_000,
  );

  it.each([
    ["litecoin", "dogecoin", CASES[1].encrypted],
    ["dogecoin", "litecoin", CASES[3].encrypted],
    ["litecoin", "bitcoin-cash", CASES[1].encrypted],
  ] as const)(
    "refuses a %s key decrypted as %s, whose address does not match the key's address hash",
    async (_owner, chain, encrypted) => {
      await expect(decryptBip38Key(encrypted, "Satoshi", chain, "mainnet")).rejects.toThrow(
        expect.objectContaining({ code: "failed" }),
      );
    },
    60_000,
  );

  it("refuses a wrong password for a Litecoin key", async () => {
    await expect(
      decryptBip38Key(CASES[1].encrypted, "Satoshi!", "litecoin", "mainnet"),
    ).rejects.toThrow(expect.objectContaining({ code: "failed" }));
  }, 60_000);
});
