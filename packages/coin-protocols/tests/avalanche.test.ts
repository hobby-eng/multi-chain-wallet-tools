// Avalanche's X-Chain and P-Chain addresses against published vectors: bip_utils' and hdwallet.js's
// addresses of the public "abandon … about" phrase, the Ledger Avalanche app's own vector,
// avalanchejs's address of a private key, Ava Labs' avalanche-wallet-sdk wallet of a 24-word phrase
// and the Avalanche documentation's one address under every network prefix. test/oracles/
// avalanche_oracle.py reproduces them, and the values below that no source publishes, with its own
// BIP32, RIPEMD-160 and bech32.
import { describe, expect, it } from "vitest";
import { bech32 } from "@scure/base";
import { hexToBytes, secp256k1 } from "@ckd/core/crypto.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { clearDerivationResult } from "@ckd/core/secrets.js";
import type { DerivationResult } from "@ckd/core/types.js";
import { AVALANCHE_COIN_ADAPTERS } from "@ckd/coins/adapters/avalanche.js";
import { avalancheDerivation, avalancheKeys } from "@ckd/coins/avalanche/index.js";
import { AVALANCHE_PROFILES } from "@ckd/coins/avalanche/profiles.js";

const ABANDON =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

/** The rows of adapter `id` for `phrase`, account `account`, branch `branch`, from `start`. */
function rows(
  id: string,
  phrase: string,
  { account = 0, branch = 0, start = 0, count = 1 } = {},
): DerivationResult {
  const derive = avalancheDerivation(id);
  if (derive === undefined) throw new Error(`${id} has no derivation.`);
  return derive({
    seed: mnemonicToSeed(phrase),
    network: "mainnet",
    account,
    branch,
    start,
    count,
  });
}

/** The values of field `key` of every row of `result`, which is wiped. */
function column(result: DerivationResult, key: string): string[] {
  try {
    return result.rows.map(
      (row) => [...row.basic, ...row.advanced].find((field) => field.key === key)?.value ?? "",
    );
  } finally {
    clearDerivationResult(result);
  }
}

describe("Avalanche X-Chain and P-Chain", () => {
  it("derive bip_utils' first five X-Chain addresses of abandon … about, and the same for the P-Chain", () => {
    // ebellocchia/bip_utils tests/bip/bip44/test_bip44.py at 5018581f, m/44'/9000'/0'/0/0..4.
    const tails = [
      "p9575chzhvcwvmvzaqh7yeld76r3af0ha56phl",
      "saceyycp6klllavjmt5xd9dxzk7mffzp6fzwtu",
      "y0gg2ymufvsvvnfxtzsuxdcnlfq6g76g06crer",
      "lwl7qfz6rx0kxnce3n0j24gyppm3c7kxkww490",
      "kcl5ywvftgtdlqp33gh69xem8h04en0ahramxy",
    ];
    expect(column(rows("avalanche-x-chain", ABANDON, { count: 5 }), "address")).toEqual(
      tails.map((tail) => `X-avax1${tail}`),
    );
    expect(column(rows("avalanche-p-chain", ABANDON, { count: 5 }), "address")).toEqual(
      tails.map((tail) => `P-avax1${tail}`),
    );
    expect(column(rows("avalanche-x-chain", ABANDON), "path")).toEqual(["m/44'/9000'/0'/0/0"]);
  });

  it("give the Fuji testnet form of the same bytes, as Keystone's firmware encodes them", () => {
    expect(column(rows("avalanche-x-chain", ABANDON), "fujiAddress")).toEqual([
      "X-fuji1p9575chzhvcwvmvzaqh7yeld76r3af0h3x77mq",
    ]);
  });

  it("derive the Ledger Avalanche app's vector", () => {
    // LedgerHQ/app-avalanche tests_zemu/tests/common.ts and addr.test.ts at de04642d.
    const phrase = "equip will roof matter pink blind book anxiety banner elbow sun young";
    const result = rows("avalanche-p-chain", phrase);
    expect(column(result, "publicKey")).toEqual([
      "02c6f477ff8e7136de982f898f6bfe93136bbe8dada6c17d0cd369acce90036ac4",
    ]);
    expect(column(rows("avalanche-p-chain", phrase), "address")).toEqual([
      "P-avax1tlq4m9js4ckqvz9umfz7tjxna3yysm79r2jz8e",
    ]);
  });

  it("derive the avalanche-wallet-sdk wallet's external and change addresses and account key", () => {
    // ava-labs/avalanche-wallet-sdk test/Wallet/constants.ts at a8bc8c4f.
    const phrase =
      "chimney noodle canyon tunnel sample stuff scan symbol sight club net own arrive cause suffer purity manage squirrel boost diesel bring cement father slide";
    expect(column(rows("avalanche-x-chain", phrase, { count: 2 }), "address")).toEqual([
      "X-avax19v8flm9qt2gv2tctztjjerlgs4k3vgjsfw8udh",
      "X-avax1vu6mxvgjc5yxevfm0hkz7gldaakeatw5qnuwtw",
    ]);
    expect(column(rows("avalanche-x-chain", phrase, { branch: 1 }), "address")).toEqual([
      "X-avax1fp5jw95s3s0sgylt5yvegpu03k5aggtypgpe02",
    ]);
    const result = rows("avalanche-x-chain", phrase);
    try {
      expect(result.summary.find(({ key }) => key === "accountXpub")?.value).toBe(
        "xpub6CvdTKLRh3ehvVLR2f3M1GUTFesrz5zoYFbw32iZqRShmoDnxtfSaF7mdCvXwNRfTwce5RYEADGb6YAzhqEAujEkvjTod6s2WEkpUBJZwqf",
      );
    } finally {
      clearDerivationResult(result);
    }
    // Its C-Chain address is Ethereum's m/44'/60'/0'/0/0 (MnemonicWallet.test.ts).
    expect(column(rows("avalanche-c-chain", phrase), "address")).toEqual([
      "0x6a23c16777a3A194b2773df90FEB8753A8e619Ee",
    ]);
  });

  it("derive change addresses and later accounts that the oracle recomputes", () => {
    expect(column(rows("avalanche-x-chain", ABANDON, { branch: 1 }), "address")).toEqual([
      "X-avax1trdu4jnt5z2w7ph823qu3vz466ua28285vvvut",
    ]);
    expect(column(rows("avalanche-x-chain", ABANDON, { account: 1 }), "address")).toEqual([
      "X-avax18z5zk9n4jt8clg0hnc2av4ra3jye7hz5qr7ypc",
    ]);
  });

  it("encode avalanchejs's address of a private key and the documentation's address bytes", () => {
    // ava-labs/avalanchejs src/utils/address.test.ts at 995034f7: the CB58 key 24jUJ9…ao5.
    const [, xChain] = AVALANCHE_PROFILES;
    if (xChain === undefined) throw new Error("The X-Chain profile is missing.");
    const keys = avalancheKeys(xChain);
    const key = hexToBytes("8c2bae69b0e1f6f3a5e784504ee93279226f997c5a6771b9bd6b881a8fee1e9d");
    expect(keys.address(secp256k1.getPublicKey(key, true)).address).toBe(
      "X-avax1lnk637g0edwnqc2tn8tel39652fswa3xmgyghf",
    );
    // build.avax.network "Cryptographic Primitives": one 20-byte address under each prefix.
    const bytes = bech32.fromWords(
      bech32.decode("avax19rknw8l0grnfunjrzwxlxync6zrlu33y2jxhrg").words,
    );
    expect(bech32.encode("fuji", bech32.toWords(bytes))).toBe(
      "fuji19rknw8l0grnfunjrzwxlxync6zrlu33yxqzg0h",
    );
  });

  it("compare X- and P-Chain addresses without their alias or case, and 0x addresses as hex", () => {
    const [cChain, xChain, pChain] = AVALANCHE_COIN_ADAPTERS;
    const address = "X-avax1p9575chzhvcwvmvzaqh7yeld76r3af0ha56phl";
    expect(xChain?.addressesEqual?.(address, "avax1p9575chzhvcwvmvzaqh7yeld76r3af0ha56phl")).toBe(
      true,
    );
    expect(pChain?.addressesEqual?.(address.replace("X-", "P-"), address.toUpperCase())).toBe(true);
    expect(xChain?.addressesEqual?.(address, "X-avax1saceyycp6klllavjmt5xd9dxzk7mffzp6fzwtu")).toBe(
      false,
    );
    expect(
      cChain?.addressesEqual?.(
        "0x9858EfFD232B4033E47d90003D41EC34EcaEda94",
        "0x9858effd232b4033e47d90003d41ec34ecaeda94",
      ),
    ).toBe(true);
  });

  it("show the paths of the three chains, the C-Chain's Ethereum's, and open on the C-Chain", () => {
    const input = { network: "mainnet", account: 2, branch: 1, start: 3, count: 1 } as const;
    expect(AVALANCHE_COIN_ADAPTERS.map((adapter) => adapter.pathPreview(input))).toEqual([
      "m/44'/60'/2'/1/3",
      "m/44'/9000'/2'/1/3",
      "m/44'/9000'/2'/1/3",
    ]);
    expect(AVALANCHE_COIN_ADAPTERS.map(({ defaultVariant }) => defaultVariant)).toEqual([
      true,
      false,
      false,
    ]);
    expect(avalancheDerivation("ethereum")).toBeUndefined();
  });
});
