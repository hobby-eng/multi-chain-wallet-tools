import { HDKey } from "@scure/bip32";
import { describe, expect, it } from "vitest";
import { deriveDashPlatform } from "../src/coins/dash/platform.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { bytesToHex } from "@ckd/core/crypto.js";
import { getDashNetwork } from "@ckd/core/networks.js";
import { rowValue, TEST_MNEMONIC } from "@ckd/test-support/helpers.js";

describe("Dash Platform DIP17/DIP18 official vectors", () => {
  it("matches the default key-class mainnet vectors", () => {
    const seed = mnemonicToSeed(TEST_MNEMONIC);
    const result = deriveDashPlatform({
      seed,
      network: "mainnet",
      account: 0,
      branch: 0,
      start: 0,
      count: 2,
    });
    seed.fill(0);

    expect(rowValue(result, "privateKeyHex")).toBe(
      "6bca392f43453b7bc33a9532b69221ce74906a8815281637e0c9d0bee35361fe",
    );
    expect(rowValue(result, "privateKey")).toBe(
      "6bca392f43453b7bc33a9532b69221ce74906a8815281637e0c9d0bee35361fe",
    );
    expect(rowValue(result, "publicKey")).toBe(
      "03de102ed1fc43cbdb16af02e294945ffaed8e0595d3072f4c592ae80816e6859e",
    );
    expect(rowValue(result, "publicKeyHash")).toBe("f7da0a2b5cbd4ff6bb2c4d89b67d2f3ffeec0525");
    expect(rowValue(result, "address")).toBe("dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs");

    expect(rowValue(result, "privateKeyHex", 1)).toBe(
      "eef58ce73383f63d5062f281ed0c1e192693c170fbc0049662a73e48a1981523",
    );
    expect(rowValue(result, "address", 1)).toBe("dash1kzjl7qzxy9lar37j8r37z3kvt07epqe20ckxfezw");
  });

  it("matches the non-default key-class vector", () => {
    const seed = mnemonicToSeed(TEST_MNEMONIC);
    const result = deriveDashPlatform({
      seed,
      network: "mainnet",
      account: 0,
      branch: 1,
      start: 0,
      count: 1,
    });
    seed.fill(0);

    expect(rowValue(result, "privateKeyHex")).toBe(
      "cc05b4389712a2e724566914c256217685d781503d7cc05af6642e60260830db",
    );
    expect(rowValue(result, "address")).toBe("dash1kpkeye606ez89g7lelp7hnldwwpt76va0v3j6x28");
  });

  // The summary's path runs through the hardened key class, one level below the account, and its
  // extended keys are that class's (AUD-044-UI006): the account stays, the class changes. The
  // addresses are ethers' BIP32 keys under DIP18's encoding.
  it.each([
    ["mainnet", 5, 0, "dash1kpv7u562ccudacgt9udzex269nhh575m5cwp8jge"],
    ["mainnet", 5, 1, "dash1kzqeg5mkmuwsxycsv8pspfglh7svhtvctsg3jhz9"],
    ["testnet", 1, 0, "tdash1krsp9zwc46xry9e709w6w0g8ltn9cx632qusmdqe"],
    ["testnet", 1, 1, "tdash1kq5y95ffulsyn66s5n59wqvj8x8na7v7qu76nwyk"],
  ] as const)(
    "labels the %s summary path by its key class (coin type %i, class %i)",
    (network, coinType, branch, address) => {
      const seed = mnemonicToSeed(TEST_MNEMONIC);
      const result = deriveDashPlatform({ seed, network, account: 7, branch, start: 4, count: 1 });
      seed.fill(0);
      const summary = (key: string) => result.summary.find((entry) => entry.key === key);
      const path = `m/9'/${coinType}'/17'/7'/${branch}'`;
      expect(summary("accountPath")).toMatchObject({ label: "DIP17 key-class path", value: path });
      expect(summary("accountXpub")?.label).toBe("DIP17 key-class xpub");
      expect(result.rows[0]?.path).toBe(`${path}/4`);
      // The class's xpub derives the row's key, so the labelled path is the xpub's own.
      const child = HDKey.fromExtendedKey(
        summary("accountXpub")!.value,
        getDashNetwork(network).versions,
      ).deriveChild(4);
      expect(bytesToHex(child.publicKey!)).toBe(rowValue(result, "publicKey"));
      expect(rowValue(result, "address")).toBe(address);
    },
  );

  it.each([-1, 2, 17, 0x7fffffff])(
    "rejects undefined DIP17 payment key class %s at the library boundary",
    (branch) => {
      const seed = mnemonicToSeed(TEST_MNEMONIC);
      try {
        expect(() =>
          deriveDashPlatform({ seed, network: "mainnet", account: 0, branch, start: 0, count: 1 }),
        ).toThrow(/[Kk]ey class must/u);
      } finally {
        seed.fill(0);
      }
    },
  );

  it("matches the platform-address vector used by Dash Desktop", () => {
    const seed = mnemonicToSeed(
      "deliver frame tomato ring tool second dream mutual fade sponsor visa teach",
    );
    const result = deriveDashPlatform({
      seed,
      network: "testnet",
      account: 0,
      branch: 0,
      start: 0,
      count: 3,
    });
    seed.fill(0);

    expect(rowValue(result, "address", 0)).toBe("tdash1kr0xt5wj85ht5u464rfysjrq75rewz9mysjwf59p");
    expect(rowValue(result, "address", 1)).toBe("tdash1kqgy7ngm2wf0zsv20k4mc62s5rapw26yeg6em4jq");
    expect(rowValue(result, "address", 2)).toBe("tdash1kzlatzl0u06uxrqz8hkc7naz9d2g3v8g7gw83ew3");
  });
});
