import { describe, expect, it } from "vitest";
import { Bip38Batch } from "../src/bip38-batch.js";
import { encryptBip38Key } from "../src/bip38-encryptor.js";

// Expected values come from test/oracles/bip38_oracle.py, an independent standard-library
// implementation that first reproduces BIP38's published vectors (EXPECTED there), not from this code.
const SATOSHI_KEY = "09c2686880095b1a4c249ee3ac4eea8a014f11e6f986d0b5025ac1f39afbd9ae";

describe("BIP38 encryption on the Inspector's Encrypt sub-tab", () => {
  it.each([
    [
      "bitcoin",
      "TestingOneTwoThree",
      "5KN7MzqK5wt2TP1fQCYyHBtDrXdJuXbUzm4A9rKAteGu3Qi5CVR",
      "6PRVWUbkzzsbcVac2qwfssoUJAN1Xhrg6bNk8J7Nzm5H7kxEbn2Nh2ZoGg",
      "1Jq6MksXQVWzrznvZzxkV6oY57oWXD9TXB",
      false,
    ],
    [
      "litecoin",
      "Satoshi",
      "T3NwwsyoN6yuH9AZw5qvUCVNcZTPckiwqyXodACc6oVGtCTs6wZC",
      "6PYNABbD98Y6wdjhrTXdVraZhhUAMuGPapUwzZvBxg6YatKHs4F5b15qfZ",
      "LbzLsABkLk5MJ7zq98rrhaaToyPEHUJaj1",
      true,
    ],
    [
      "litecoin",
      "TestingOneTwoThree",
      "6vfqq8NqzNLtvkuWv2Lw4afPp1Bn7L3WmSTKs3LCc6bWjDkycfE",
      "6PRN5VK4JF3nwBuPWMkAe1gWdDsGwUjddrNAW2bC8XYEgPGKYTTLG2h4ri",
      "Ld43cyBMV9m47oV5k8x3m7sJHLAnaNC9mq",
      false,
    ],
    [
      "dogecoin",
      "Satoshi",
      "QNwbeyVcDLVRjpvjyijr94nc8jqebDqrv2KTYyxuGBvTpEugfx8A",
      "6PYUoqMrNQVh8ygWbpX2jGNXndP2MBgN4E2XY9iCaaRdLAPBghH5vop7CK",
      "DMuV9CpZZVjaaKVGhas7yKgJUtkFTBco7J",
      true,
    ],
    [
      "bitcoin-cash",
      "Satoshi",
      "KwYgW8gcxj1JWJXhPSu4Fqwzfhp5Yfi42mdYmMa4XqK7NJxXUSK7",
      "6PYLtMnXvfG3oJde97zRyLYFZCYizPU5T3LwgdYJz1fRhh16bU7u6PPmY7",
      "bitcoincash:qzm7wt4hmgqcccs7x9ppx2zgjtpg435dzvjhl7zzgd",
      true,
    ],
  ] as const)(
    "encrypts a %s WIF under %s as the oracle does, keeping its public-key encoding",
    async (chain, password, wif, encryptedKey, address, compressed) => {
      const result = await encryptBip38Key(wif, password, chain, "mainnet");
      expect(result).toMatchObject({ encryptedKey, address, compressed });
      if (chain === "bitcoin-cash")
        expect(result.otherForm?.address).toBe("1HmPbwsvG5qJ3KJfxzsZRZWhbm1xBMuS8B");
      else expect(result.otherForm).toBeNull();
    },
  );

  it("reads 64 hexadecimal digits as a key with a compressed public key", async () => {
    const result = await encryptBip38Key(SATOSHI_KEY, "Satoshi", "dogecoin", "mainnet");
    expect(result.encryptedKey).toBe("6PYUoqMrNQVh8ygWbpX2jGNXndP2MBgN4E2XY9iCaaRdLAPBghH5vop7CK");
    expect(result.compressed).toBe(true);
  });

  it("refuses a WIF of another coin, a BIP38 key, an address and an invalid key", async () => {
    const litecoinWif = "T3NwwsyoN6yuH9AZw5qvUCVNcZTPckiwqyXodACc6oVGtCTs6wZC";
    await expect(
      encryptBip38Key(litecoinWif, "Satoshi", "dogecoin", "mainnet"),
    ).rejects.toMatchObject({ code: "wifNetwork" });
    for (const text of [
      "6PYNABbD98Y6wdjhrTXdVraZhhUAMuGPapUwzZvBxg6YatKHs4F5b15qfZ",
      "LbzLsABkLk5MJ7zq98rrhaaToyPEHUJaj1",
      "00".repeat(32),
    ])
      await expect(encryptBip38Key(text, "Satoshi", "litecoin", "mainnet")).rejects.toMatchObject({
        code: "plainKey",
      });
  });

  it("refuses a repeated password that differs before any key is read", () => {
    expect(() =>
      Bip38Batch.encryption(SATOSHI_KEY, "Satoshi", "Satoshi ", "litecoin", "mainnet"),
    ).toThrow(expect.objectContaining({ code: "repeat" }));
    expect(() => Bip38Batch.encryption(" ", "Satoshi", "Satoshi", "litecoin", "mainnet")).toThrow(
      expect.objectContaining({ code: "emptyPlain" }),
    );
    using batch = Bip38Batch.encryption(SATOSHI_KEY, "Satoshi", "Satoshi", "litecoin", "mainnet");
    expect(batch.count).toBe(1);
  });
});
