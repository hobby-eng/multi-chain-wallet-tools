import { describe, expect, it } from "vitest";
import { base58, createBase58check } from "@scure/base";
import { encodeBase58Check, sha256 } from "@ckd/core/crypto.js";
import {
  assertPublicBatchLookupInput,
  assertPublicLookupInput,
  isRawPrivateKeyHex,
  PrivateMaterialError,
} from "../src/public-input-guard.js";

// The private key 1 and hex of a viewing key's lengths, as a document wraps them.
const KEY_ONE = `${"0".repeat(63)}1`;
const HEX_192 = "a5".repeat(96);
const wrapped = (hex: string, width: number): string =>
  Array.from({ length: Math.ceil(hex.length / width) }, (_, at) =>
    hex.slice(at * width, (at + 1) * width),
  ).join("\n");

// A public point (the first Ethereum key's), for DER keys and for 64 bytes that are no keypair.
const SOME_POINT =
  "0437b0bb7a8288d38ed49a524b5dc98cff3eb5ca824c9f9dc0dfdb3d9cd600f299a6179912b7451c09896c4098eca7ce6b2e58330672795e847c4d6af44e024230";

describe("raw, extended, labelled and PEM private keys", () => {
  it.each([
    "0x" + "11".repeat(32),
    "xprv9s21ZrQH143K3QTDL4J7vG4hXr7hQeK1M8k1xH8pK5Q6Y6sXQ5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q",
    "-----BEGIN PRIVATE KEY-----\nsecret\n-----END PRIVATE KEY-----",
    "private key: secret",
  ])("rejects secret-looking public input and exposes the cleanup error", (value) => {
    expect(() => assertPublicLookupInput(value)).toThrow(PrivateMaterialError);
    expect(() => assertPublicLookupInput(value)).toThrow(/erased|No network request/iu);
  });

  it("names 64 hex digits, with or without 0x and spaces at the ends, as a raw key", () => {
    expect(isRawPrivateKeyHex(KEY_ONE)).toBe(true);
    expect(isRawPrivateKeyHex(` 0x${"AB".repeat(32)}\t`)).toBe(true);
    expect(isRawPrivateKeyHex(`txid:${KEY_ONE}`)).toBe(false);
    expect(isRawPrivateKeyHex(KEY_ONE.slice(1))).toBe(false);
    expect(isRawPrivateKeyHex(`${KEY_ONE}0`)).toBe(false);
  });

  // The BIP32 master key of the public "abandon … about" phrase (BIP84's and BIP49's published root,
  // as xprv) in every private prefix of BIP32 and SLIP-132.
  const ABOUT_XPRV =
    "xprv9s21ZrQH143K3GJpoapnV8SFfukcVBSfeCficPSGfubmSFDxo1kuHnLisriDvSnRRuL2Qrg5ggqHKNVpxR86QEC8w35uxmGoggxtQTPvfUu";
  const PRIVATE_VERSIONS = {
    xprv: 0x0488ade4,
    yprv: 0x049d7878,
    zprv: 0x04b2430c,
    Yprv: 0x0295b005,
    Zprv: 0x02aa7a99,
    tprv: 0x04358394,
    uprv: 0x044a4e28,
    vprv: 0x045f18bc,
    Uprv: 0x024285b5,
    Vprv: 0x02575048,
  };
  const base58check = createBase58check(sha256);

  it.each(Object.entries(PRIVATE_VERSIONS))(
    "rejects the phrase's master key as %s, alone and inside text",
    (prefix, version) => {
      const payload = base58check.decode(ABOUT_XPRV);
      new DataView(payload.buffer, payload.byteOffset).setUint32(0, version);
      const key = base58check.encode(payload);
      expect(key.slice(0, 4)).toBe(prefix);
      for (const value of [key, `wpkh(${key}/0/*)`, `my key ${key} here`, `{"key":"${key}"}`])
        expect(() => assertPublicLookupInput(value)).toThrow(PrivateMaterialError);
    },
  );

  // Addresses that start with a private prefix's letters: in another case, found among random Tron
  // and Dash addresses, or with the exact prefix but no longer than a base58 address (a Solana key
  // of 32 bytes); the first 44 characters of a key hold no byte of its private key.
  it("accepts addresses and short values that start with a private prefix's letters", () => {
    const solanaShaped = `xprv${"2".repeat(39)}`;
    expect(base58.decode(solanaShaped)).toHaveLength(32);
    for (const value of [
      "TPRVtcLaaiBQHd6Fsc34PDoCWnqDGBimp6",
      "XprVT2gUJdj9uXoFGRktsv6eGqsd15pT4a",
      solanaShaped,
      "xprv9s21ZrQH143K3example",
    ])
      expect(() => assertPublicLookupInput(value)).not.toThrow();
  });
});

describe("Ed25519 keypairs and secret seeds", () => {
  // The Deriver's private key forms of the public "abandon … about" phrase's first keys: Solana's
  // keypair (Phantom's import form) and NEAR's secret key; their public counterparts pass.
  it("rejects an Ed25519 keypair in base58, bare or as a NEAR secret key, but not its public key", () => {
    for (const secret of [
      "27npWoNE4HfmLeQo1TyWcW7NEA28qnsnDK7kcttDQEWrCWnro83HMJ97rMmpvYYZRwDAvG4KRuB7hTBacvwD7bgi",
      "ed25519:F1kPR175szkGxEL52A9H6Z5ocS2BtaipprK2Hiob9DjGzHTkScrBb1yt44baXPZ3LxyHcsTPdBjHmn6zx147txH",
      "F1kPR175szkGxEL52A9H6Z5ocS2BtaipprK2Hiob9DjGzHTkScrBb1yt44baXPZ3LxyHcsTPdBjHmn6zx147txH",
    ])
      expect(() => assertPublicLookupInput(secret)).toThrow(PrivateMaterialError);
    for (const publicValue of [
      "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk",
      "ed25519:6j4b6zUaty6fD1awqcGCCU9JYGCWYUgdJhQrzfZhqE25",
    ])
      expect(() => assertPublicLookupInput(publicValue)).not.toThrow();
  });

  // The other private keys the Deriver's rows show for the public "abandon … about" phrase's first
  // keys: Stellar's secret seed and the 32-byte hex keys of XRP and Tron (their extended private
  // keys are xprv, refused above). Computed independently with Node's crypto, which also gave the
  // phrase's recorded Stellar account ID and XRP address from the same keys.
  it.each([
    ["Stellar's secret seed", "SBUV3MRWKNS6AYKZ6E6MOUVF2OYMON3MIUASWL3JLY5E3ISDJFELYBRZ"],
    [
      "Stellar's secret seed with a typo",
      "SBUV3MRWKNS6AYKZ6E6MOUVF2OYMON3MIUASWL3JLY5E3ISDJFELYBRA",
    ],
    ["XRP's private key", "90802a50aa84efb6cdb225f17c27616ea94048c179142fecf03f4712a07ea7a4"],
    ["Tron's private key", "b5a4cea271ff424d7c31dc12a3e43e401df7a40d7412a15750f3f0b6b5449a28"],
  ])("rejects %s as the Deriver shows it", (_, secret) => {
    expect(() => assertPublicLookupInput(secret)).toThrow(PrivateMaterialError);
  });

  it("accepts a Stellar account ID, the StrKey of a public key", () => {
    expect(() =>
      assertPublicLookupInput("GB3JDWCQJCWMJ3IILWIGDTQJJC5567PGVEVXSCVPEQOTDN64VJBDQBYX"),
    ).not.toThrow();
  });

  it("rejects the Ed25519 keypair as a JSON array of bytes and the NEAR secret key with a space", () => {
    const keypair = base58.decode(
      "27npWoNE4HfmLeQo1TyWcW7NEA28qnsnDK7kcttDQEWrCWnro83HMJ97rMmpvYYZRwDAvG4KRuB7hTBacvwD7bgi",
    );
    for (const secret of [
      JSON.stringify([...keypair]),
      `[ ${[...keypair].join(", ")} ]`,
      "ed25519: F1kPR175szkGxEL52A9H6Z5ocS2BtaipprK2Hiob9DjGzHTkScrBb1yt44baXPZ3LxyHcsTPdBjHmn6zx147txH",
    ])
      expect(() => assertPublicLookupInput(secret)).toThrow(PrivateMaterialError);
    for (const notKeypair of [
      JSON.stringify([...keypair].slice(1)),
      JSON.stringify([256, ...keypair.slice(1)]),
    ])
      expect(() => assertPublicLookupInput(notKeypair)).not.toThrow();
  });

  // Family seeds of 16 zero bytes, the BIP39 entropy of the public "abandon … about" phrase, in both
  // versions (secp256k1 "s…", Ed25519 "sEd…"); computed independently with Node's crypto.
  it.each([
    ["a secp256k1", "sp6JS7f14BuwFY8Mw6bTtLKWauoUs"],
    ["an Ed25519", "sEdSJHS4oiAdz7w2X2ni1gFiqtbJHqE"],
  ])("rejects %s XRP Ledger family seed, but not with a broken checksum", (_, seed) => {
    expect(() => assertPublicLookupInput(seed)).toThrow(PrivateMaterialError);
    expect(() => assertPublicLookupInput(`${seed.slice(0, -1)}a`)).not.toThrow();
  });

  // TON's secret key of the phrase's first Trust Wallet key (m/44'/607'/0'), as the Deriver shows it:
  // the 32-byte seed, then its public key.
  const TON_SECRET =
    "b477ef5ed17fb8a2b8faddd7a9835a227243a82c70b190c7af4896155aa7df9f7952e94118f34607c75e23258dd9220d66ccac5a3ee074125c25068e8107bfbf";

  it("rejects an Ed25519 keypair in hex, in any case and with 0x", () => {
    for (const secret of [TON_SECRET, TON_SECRET.toUpperCase(), `0x${TON_SECRET}`])
      expect(() => assertPublicLookupInput(secret)).toThrow(PrivateMaterialError);
  });

  it("accepts 64 bytes in hex that are not a keypair, as Dash's Orchard viewing keys are not", () => {
    for (const publicValue of [
      SOME_POINT.slice(2),
      `${TON_SECRET.slice(0, -2)}00`,
      `${TON_SECRET.slice(64)}${TON_SECRET.slice(0, 64)}`,
    ]) {
      expect(() => assertPublicLookupInput(publicValue)).not.toThrow();
      expect(() => assertPublicBatchLookupInput(`${publicValue}\n${publicValue}`)).not.toThrow();
    }
  });
});

describe("private keys in DER", () => {
  // Hedera's private keys of the public "abandon … about" phrase as DER in hex: the Ed25519 key's
  // PKCS#8 as the Deriver shows it (m/44'/3030'/0'/0'/0'), and the ECDSA key (m/44'/3030'/0'/0/0)
  // in the Hiero SDK's PKCS#8 form and in SEC1's ECPrivateKey with a public key.
  const HEDERA_ED25519_PRIVATE =
    "302e020100300506032b657004220420523f9ff611ac02e8e188617750e7e50feabd2ef9ee9b218a5c8ce2693275361d";
  const HEDERA_ECDSA_KEY = "2d08cac6b0640a3afe45acd9e3ec1c879626944f8812e05ce86ff4295ff3c097";

  it.each([
    ["an Ed25519 PKCS#8 key", HEDERA_ED25519_PRIVATE],
    ["the same key with 0x in upper case", `0x${HEDERA_ED25519_PRIVATE.toUpperCase()}`],
    [
      "an ECDSA key in the Hiero SDK's PKCS#8 form",
      `3030020100300706052b8104000a04220420${HEDERA_ECDSA_KEY}`,
    ],
    [
      "an ECDSA key in SEC1 with its public key",
      `30740201010420${HEDERA_ECDSA_KEY}a00706052b8104000aa144034200${SOME_POINT}`,
    ],
    [
      "an ECDSA key in SEC1 without its public key",
      `302e0201010420${HEDERA_ECDSA_KEY}a00706052b8104000a`,
    ],
  ])("rejects %s, a private key in DER", (_, secret) => {
    expect(() => assertPublicLookupInput(secret)).toThrow(PrivateMaterialError);
  });

  it("accepts public keys in DER and short values that open like a private key's DER", () => {
    for (const publicValue of [
      "302a300506032b657003210010fcec8c5db29aeab62272a08be39b1ec75eba50624351fba9948ff5d3d78ecf",
      "302d300706052b8104000a032200021de0d6f31872bbda0cfd1680e41a5a88af2646b8d1d015c5e1541ab21a0f4499",
      "0.0.302a300506032b657003210010fcec8c5db29aeab62272a08be39b1ec75eba50624351fba9948ff5d3d78ecf",
      // An EVM address may open with the same bytes; its 20 bytes hold no 32-byte key.
      "0x3012020100aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    ])
      expect(() => assertPublicLookupInput(publicValue)).not.toThrow();
  });
});

describe("phrases", () => {
  it("rejects a valid mnemonic embedded in a multiline batch", () => {
    const mnemonic =
      "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
    expect(() =>
      assertPublicBatchLookupInput(`public-value\n${mnemonic}\nother-public-value`),
    ).toThrow(PrivateMaterialError);
  });

  // Public BIP39 vector for entropy ff..ff; its short words fit a DPNS name when joined.
  const ZOO = `${"zoo ".repeat(11)}wrong`;
  const ABANDON = `${"abandon ".repeat(11)}about`;

  it.each([
    ["hyphens", ZOO.replaceAll(" ", "-")],
    ["no separator", ZOO.replaceAll(" ", "")],
    ["dots", ZOO.replaceAll(" ", ".")],
    ["underscores", ZOO.replaceAll(" ", "_")],
    ["commas", ABANDON.replaceAll(" ", ",")],
    ["commas and spaces", ABANDON.replaceAll(" ", ", ")],
    ["slashes, upper case", ABANDON.replaceAll(" ", "/").toUpperCase()],
  ])("rejects a phrase joined with %s (AUD-019-SEC001)", (_, value) => {
    expect(() => assertPublicLookupInput(value)).toThrow(PrivateMaterialError);
  });

  it("rejects a batch with twelve phrase words in a row, even with a wrong checksum", () => {
    // Twelve times "zoo" fails the BIP39 checksum, like a phrase with a typo.
    const oneWordPerLine = `${"zoo\n".repeat(11)}zoo`;
    expect(() => assertPublicLookupInput("zoo")).not.toThrow();
    expect(() => assertPublicBatchLookupInput(oneWordPerLine)).toThrow(PrivateMaterialError);
    expect(() =>
      assertPublicBatchLookupInput(`public-value\n${ZOO.replaceAll(" ", ",\n")}`),
    ).toThrow(PrivateMaterialError);
  });

  it("accepts names that only resemble a joined phrase", () => {
    for (const value of [
      "alice-bob",
      "zoo-zoo-zoo",
      "thisisaverylongdpnsnamethatisnotaphrase",
      `${"zoo-".repeat(10)}zoo`,
    ])
      expect(() => assertPublicLookupInput(value)).not.toThrow();
    expect(() => assertPublicBatchLookupInput(`${"zoo\n".repeat(10)}zoo`)).not.toThrow();
  });
});

describe("public values", () => {
  it("accepts lines of complete hex values, and short hex between other values", () => {
    const evm = "0x7e5f4552091a69125d5dfcb7b8c2659029395bdf";
    const compressed = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
    const hederaDer =
      "302a300506032b657003210010fcec8c5db29aeab62272a08be39b1ec75eba50624351fba9948ff5d3d78ecf";
    for (const batch of [
      [evm, evm.toUpperCase().replace("0X", "0x"), evm.slice(2)],
      [compressed, evm.slice(2), compressed],
      [hederaDer, hederaDer, evm],
      [HEX_192.slice(0, 128), evm, HEX_192],
      ["1BoatSLRHtKNngkdXEeobR76b53LETtpyT", "cafe", "beef", "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5"],
    ])
      expect(() => assertPublicBatchLookupInput(batch.join("\n"))).not.toThrow();
  });

  it("accepts public values and rejects empty input explicitly", () => {
    expect(() =>
      assertPublicBatchLookupInput("1BoatSLRHtKNngkdXEeobR76b53LETtpyT\nDashIdentityName"),
    ).not.toThrow();
    expect(() => assertPublicLookupInput("   ")).toThrow(/Enter a public/iu);
  });
});

// The private key 1 as WIF, uncompressed and compressed, in the versions of the tools' coins: 0x80
// (Bitcoin), 0xcc (Dash), 0xef (testnets), 0xb0 (Litecoin) and 0x9e (Dogecoin). Encoded
// independently with Python's hashlib.
const WIFS = [
  "5HpHagT65TZzG1PH3CSu63k8DbpvD8s5ip4nEB3kEsreAnchuDf",
  "KwDiBf89QgGbjEhKnhXJuH7LrciVrZi3qYjgd9M7rFU73sVHnoWn",
  "7qYrzJZWqnyCWMYswFcqaRJypGdVceudXPSxmZKsngN7fyo7aAV",
  "XBHddvWWiMu3nZhhpTXBQWJMmdz5JNKJD85b9fgKAckCT2coW3Y4",
  "91avARGdfge8E4tZfYLoxeJ5sGBdNJQH4kvjJoQFacbgwmaKkrx",
  "cMahea7zqjxrtgAbB7LSGbcQUr1uX1ojuat9jZodMN87JcbXMTcA",
  "6u823ozcyt2rjPH8Z2ErsSXJB5PPQwK7VVTwwN4mxLBFrao69XQ",
  "T33ydQRKp4FCW5LCLLUB7deioUMoveiwekdwUwyfRDeGZm76aUjV",
  "6J8csdv3eDrnJcpSEb4shfjMh2JTiG9MKzC1Yfge4Y4GyUsjdM6",
  "QNcdLVw8fHkixm6NNyN6nVwxKek4u7qrioRbQmjxac5TVoTtZuot",
] as const;

describe("a WIF whatever its checksum", () => {
  it.each(WIFS)("rejects the WIF %s, with a typo, and a character short or long", (wif) => {
    const typo = `${wif.slice(0, 20)}${wif[20] === "a" ? "b" : "a"}${wif.slice(21)}`;
    for (const value of [wif, typo, wif.slice(0, -1), `${wif}a`])
      expect(() => assertPublicLookupInput(value), value).toThrow(PrivateMaterialError);
  });

  it("rejects base58 of a WIF's length whatever its first character, and accepts other lengths", () => {
    for (const value of [`A${"2".repeat(51)}`, `z${"2".repeat(49)}`, "2".repeat(53)])
      expect(() => assertPublicLookupInput(value), value).toThrow(PrivateMaterialError);
    for (const value of [
      "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk",
      "TPRVtcLaaiBQHd6Fsc34PDoCWnqDGBimp6",
      `K${"2".repeat(48)}`,
      `K${"2".repeat(53)}`,
    ])
      expect(() => assertPublicLookupInput(value), value).not.toThrow();
  });
});

describe("keys wrapped over lines of hex", () => {
  it("rejects a key wrapped at any width from 16 to 200 characters a line, with or without 0x", () => {
    for (let width = 16; width <= 200; width += 1)
      for (const hex of [KEY_ONE, HEX_192.slice(0, 128), HEX_192])
        for (const text of [hex, `0x${hex}`]) {
          const lines = wrapped(text, width);
          if (lines.includes("\n"))
            expect(() => assertPublicBatchLookupInput(lines), `${width}`).toThrow(
              PrivateMaterialError,
            );
        }
  });

  it("rejects a key wrapped over lines with 0x, spaces and blank lines, and names the reason", () => {
    const split = `0x${KEY_ONE.slice(0, 32)}\n\n${KEY_ONE.slice(32, 48)} ${KEY_ONE.slice(48)}`;
    expect(() => assertPublicLookupInput(KEY_ONE.slice(0, 32))).not.toThrow();
    expect(() => assertPublicBatchLookupInput(split)).toThrow(
      "Lines made only of hex digits (0-9 and a-f)",
    );
  });

  it("rejects a key whose digits are in groups, wrapped at fewer digits a line than a DPNS name refuses", () => {
    const grouped = (hex: string, size: number): string =>
      (hex.match(new RegExp(`.{1,${size}}`, "gu")) ?? []).join("-");
    for (const [hex, size, width] of [
      [HEX_192, 4, 30],
      [KEY_ONE, 8, 20],
      [HEX_192.slice(0, 128), 4, 24],
    ] as const)
      expect(() => assertPublicBatchLookupInput(wrapped(grouped(hex, size), width))).toThrow(
        PrivateMaterialError,
      );
    // Hyphenated names of hex letters that do not add up to a key's length pass.
    expect(() =>
      assertPublicBatchLookupInput(["dead-beef", "cafe-babe", "face-feed"].join("\n")),
    ).not.toThrow();
  });

  it("rejects a key wrapped after a complete value, on the lines that hold the key", () => {
    const evm = "7e5f4552091a69125d5dfcb7b8c2659029395bdf";
    for (const width of [32, 48])
      expect(() => assertPublicBatchLookupInput(`${evm}\n${wrapped(KEY_ONE, width)}`)).toThrow(
        PrivateMaterialError,
      );
  });

  // Synthetic values of the complete forms' lengths: a DER public key of the line's own length (88
  // from 302a, 94 from 302d), a SEC1 key (66 from 02 or 03, 130 from 04), and a 40-hex address.
  const der = (prefix: string, length: number): string =>
    `${prefix}${"ab".repeat((length - prefix.length) / 2)}`;
  const EVM_HEX = "7e5f4552091a69125d5dfcb7b8c2659029395bdf";

  it("takes 66, 88, 94 and 130 hex for complete values only with their forms' first bytes", () => {
    // Each list holds a whole number of keys' hex in complete values only.
    for (const lines of [
      [der("302a", 88), EVM_HEX],
      [der("302d", 94), der("302d", 94), der("02", 66), der("03", 66)],
      [der("04", 130), der("302d", 94), EVM_HEX, EVM_HEX, EVM_HEX, EVM_HEX],
    ]) {
      expect(() => assertPublicBatchLookupInput(lines.join("\n"))).not.toThrow();
      // The same lengths from other first bytes are parts of something longer: an IVK wrapped at
      // 88 gives such lines.
      const parts = lines.map((line) => (line.length === 40 ? line : `a5${line.slice(2)}`));
      expect(() => assertPublicBatchLookupInput(parts.join("\n"))).toThrow(PrivateMaterialError);
    }
  });

  it("accepts lists whose shorter values do not add up to a key's length", () => {
    const evm = "0x7e5f4552091a69125d5dfcb7b8c2659029395bdf";
    const hash160 = "751e76e8199196d454941c45d1b3a323f1433bd6";
    const compressed = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
    for (const lines of [
      // 119, 69, 84 and 131 hex: an address mistyped among addresses, and short DPNS names.
      [evm, evm.toUpperCase().replace("0X", "0x"), evm.slice(0, -1)],
      [compressed, "ada"],
      [hash160, hash160.toUpperCase(), "cafe"],
      [HEX_192.slice(0, 128), "deb"],
    ])
      expect(() => assertPublicBatchLookupInput(lines.join("\n"))).not.toThrow();
  });

  it("rejects sixteen four-digit lines, which hold a key's length of hex as a key wrapped at four does", () => {
    const names = Array.from({ length: 16 }, (_, at) => String(2000 + at));
    expect(() => assertPublicBatchLookupInput(names.join("\n"))).toThrow(
      "Lines made only of hex digits (0-9 and a-f)",
    );
    // Half of them, or the names with a suffix that is no hex, pass.
    expect(() => assertPublicBatchLookupInput(names.slice(0, 8).join("\n"))).not.toThrow();
    expect(() =>
      assertPublicBatchLookupInput(names.map((name) => `${name}.dash`).join("\n")),
    ).not.toThrow();
  });
});

// BIP32's first test vector's master keys, and a public Solana address that is no keypair's half.
const XPRV =
  "xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi";
const XPUB =
  "xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8";
// The Deriver's Solana keypair and NEAR secret key of the public "abandon … about" phrase.
const SOLANA_KEYPAIR =
  "27npWoNE4HfmLeQo1TyWcW7NEA28qnsnDK7kcttDQEWrCWnro83HMJ97rMmpvYYZRwDAvG4KRuB7hTBacvwD7bgi";
const NEAR_SECRET =
  "ed25519:F1kPR175szkGxEL52A9H6Z5ocS2BtaipprK2Hiob9DjGzHTkScrBb1yt44baXPZ3LxyHcsTPdBjHmn6zx147txH";
const SOLANA_ADDRESS = "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk";
/** `key` with its version changed to `version`: an extended key of another coin. */
const reversioned = (key: string, version: number): string => {
  const check = createBase58check(sha256);
  const payload = check.decode(key);
  new DataView(payload.buffer, payload.byteOffset).setUint32(0, version);
  return check.encode(payload);
};
/** The two halves of `key` with `between` on a line of its own. */
const around = (key: string, between: string): string =>
  `${key.slice(0, key.length / 2)}\n${between}\n${key.slice(key.length / 2)}`;
/** `value` in hyphen groups of `size` characters. */
const grouped = (value: string, size: number): string =>
  (value.match(new RegExp(`.{1,${size}}`, "gu")) ?? []).join("-");

describe("base58 keys split over lines", () => {
  const rejectedAtEveryWidth = (key: string): void => {
    for (let width = 8; width < key.length; width += 1)
      expect(() => assertPublicBatchLookupInput(wrapped(key, width)), `${width}`).toThrow(
        PrivateMaterialError,
      );
  };

  it.each(WIFS)("rejects the WIF %s wrapped at every width from 8 characters a line", (wif) => {
    rejectedAtEveryWidth(wif);
  });

  it("rejects extended private keys of any version, Dogecoin's dgpv among them, at every width", () => {
    const dgpv = reversioned(XPRV, 0x02fac398);
    expect(dgpv.slice(0, 4)).toBe("dgpv");
    expect(() => assertPublicLookupInput(dgpv)).toThrow(PrivateMaterialError);
    for (const key of [XPRV, dgpv]) rejectedAtEveryWidth(key);
  });

  it("rejects the Solana keypair and the NEAR secret key at every width", () => {
    for (const key of [SOLANA_KEYPAIR, NEAR_SECRET]) rejectedAtEveryWidth(key);
  });

  it("rejects a key's halves around another line, and a key in groups on one line or two", () => {
    const wif = WIFS[1];
    for (const text of [
      around(wif, "# continued"),
      around(wif, "continued"),
      around(wif, "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5"),
      `XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5\n${wrapped(wif, 20)}\n${SOLANA_ADDRESS}`,
      grouped(WIFS[3], 5),
      grouped(wif, 4).replaceAll("-", " "),
      `${grouped(WIFS[3].slice(0, 25), 5)}\n${grouped(WIFS[3].slice(25), 5)}`,
      wrapped(XPRV, 37).replaceAll("\n", "\n# continued\n"),
      around(SOLANA_KEYPAIR, SOLANA_ADDRESS),
      `${SOLANA_KEYPAIR.slice(0, 40)}\n${"2".repeat(200)}\n${SOLANA_KEYPAIR.slice(40)}`,
    ])
      expect(() => assertPublicBatchLookupInput(text), text).toThrow(PrivateMaterialError);
  });

  it("accepts extended public keys, wrapped or not", () => {
    for (const text of [XPUB, wrapped(XPUB, 37), reversioned(XPUB, 0x02facafd)])
      expect(() => assertPublicBatchLookupInput(text)).not.toThrow();
  });

  // Synthetic public values: addresses of 20-byte hashes in each version, 32-byte Solana
  // addresses and Identity IDs.
  const hashOf = (seed: string): Uint8Array => sha256(new TextEncoder().encode(seed));
  const address = (version: number, at: number): string =>
    encodeBase58Check(Uint8Array.from([version, ...hashOf(`${version}:${at}`).subarray(0, 20)]));
  const thirtyTwoBytes = (at: number): string => base58.encode(hashOf(`32:${at}`));

  it.each([
    ["Dash", [0x4c, 0x10, 0x8c, 0x13]],
    ["Bitcoin", [0x00, 0x05, 0x6f, 0xc4]],
    ["Tron", [0x41]],
  ] as const)("accepts lists of %s addresses", (_coin, versions) => {
    for (const version of versions) {
      const list = Array.from({ length: 100 }, (_, at) => address(version, at));
      expect(() => assertPublicBatchLookupInput(list.join("\n"))).not.toThrow();
    }
  });

  it("accepts lists of Solana addresses and Identity IDs, and every pair of them on two lines", () => {
    const values = Array.from({ length: 600 }, (_, at) => thirtyTwoBytes(at));
    expect(() => assertPublicBatchLookupInput(values.slice(0, 100).join("\n"))).not.toThrow();
    for (let at = 0; at < values.length; at += 2)
      expect(() => assertPublicBatchLookupInput(`${values[at]}\n${values[at + 1]}`)).not.toThrow();
    const mixed = values
      .slice(0, 60)
      .map((value, at) => (at % 3 === 0 ? value : at % 3 === 1 ? address(0x4c, at) : `name${at}`));
    expect(() => assertPublicBatchLookupInput(mixed.join("\n"))).not.toThrow();
  });
});
