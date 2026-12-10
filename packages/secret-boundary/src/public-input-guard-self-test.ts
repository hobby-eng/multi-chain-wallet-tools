// The known answers of the public-input guard, checked at startup before any lookup can be sent:
// secret material is refused and public values pass. All are public test values: BIP39's
// "abandon … about", the WIF of the private key 1, also with a typo and with a digit that base58
// lacks (0 for o), BIP32's first test-vector master key, and the Deriver's forms of "abandon …
// about"'s first keys: Solana's base58 keypair, NEAR's "ed25519:" secret key, Stellar's secret seed,
// also with a digit that base32 lacks (0 for O), the XRP Ledger family seed of 16 zero bytes (that
// phrase's entropy), Hedera's DER private key and TON's 64-byte secret key in hex; BIP38's first
// published test vector, also in lower case; BIP93's first codex32 record; the start of a Bech32
// secret key of each known kind of prefix, which holds no key; a key file's signing key; and
// cardano-signer's published 128-byte extended signing key (@3cc4a74 README.md) with its 96-byte
// form. The samples carry no coin name, and their prefixes are neutral ones, since the guard ships
// in the Dash Community edition.
import { assertPublicBatchLookupInput, assertPublicLookupInput } from "./public-input-guard.js";

const SECRET_SAMPLES: readonly [string, string][] = [
  [
    "a BIP39 phrase",
    "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
  ],
  ["a WIF private key", "XBHddvWWiMu3nZhhpTXBQWJMmdz5JNKJD85b9fgKAckCT2coW3Y4"],
  ["a WIF private key with a typo", "XBHddvWWiMu3nZhhpTXBQWJMmdz5JNKJD85b9fgKAckCT2coW3Y5"],
  ["a WIF private key copied with 0 for o", "XBHddvWWiMu3nZhhpTXBQWJMmdz5JNKJD85b9fgKAckCT2c0W3Y4"],
  [
    "an extended private key",
    "xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi",
  ],
  [
    "an Ed25519 keypair in base58",
    "27npWoNE4HfmLeQo1TyWcW7NEA28qnsnDK7kcttDQEWrCWnro83HMJ97rMmpvYYZRwDAvG4KRuB7hTBacvwD7bgi",
  ],
  [
    "an ed25519: secret key",
    "ed25519:F1kPR175szkGxEL52A9H6Z5ocS2BtaipprK2Hiob9DjGzHTkScrBb1yt44baXPZ3LxyHcsTPdBjHmn6zx147txH",
  ],
  ["a StrKey secret seed", "SBUV3MRWKNS6AYKZ6E6MOUVF2OYMON3MIUASWL3JLY5E3ISDJFELYBRZ"],
  [
    "a StrKey secret seed copied with 0 for O",
    "SBUV3MRWKNS6AYKZ6E6M0UVF2OYMON3MIUASWL3JLY5E3ISDJFELYBRZ",
  ],
  ["a family seed", "sp6JS7f14BuwFY8Mw6bTtLKWauoUs"],
  ["a codex32 record", "ms10testsxxxxxxxxxxxxxxxxxxxxxxxxxx4nzvca9cmczlw"],
  [
    "a private key in DER",
    "302e020100300506032b657004220420523f9ff611ac02e8e188617750e7e50feabd2ef9ee9b218a5c8ce2693275361d",
  ],
  [
    "an Ed25519 keypair in hex",
    "b477ef5ed17fb8a2b8faddd7a9835a227243a82c70b190c7af4896155aa7df9f7952e94118f34607c75e23258dd9220d66ccac5a3ee074125c25068e8107bfbf",
  ],
];
/** BIP38 keys and the starts of spending keys with a known prefix, in hyphen groups too. */
const PREFIXED_SAMPLES: readonly [string, string][] = [
  ["a BIP38-encrypted key", "6PRVWUbkzzsbcVac2qwfssoUJAN1Xhrg6bNk8J7Nzm5H7kxEbn2Nh2ZoGg"],
  [
    "a BIP38-encrypted key in lower case",
    "6prvwubkzzsbcvac2qwfssoujan1xhrg6bnk8j7nzm5h7kxebn2nh2zogg",
  ],
  [
    "a BIP38-encrypted key in groups",
    "6PRVWUbk-zzsbcVac-2qwfssoU-JAN1Xhrg-6bNk8J7N-zm5H7kxE-bn2Nh2Zo-Gg",
  ],
  ["the start of a spending key with a known prefix", "secret-extended-key-test1qqqqqqqq"],
  ["the start of an extended signing key", "xsk1qqqqqqqq"],
  ["the start of a key whose prefix ends in _xsk", "ab_xsk1qqqqqqqq"],
  ["the start of a key whose prefix ends in _sk", "ab-cd_sk1-qqqq-qqqq"],
  ["the start of a legacy extended secret key", "xprv1qqqqqqqq"],
];
/** Key files and BIP32-Ed25519 extended private keys in hex. */
const KEY_FILE_SAMPLES: readonly [string, string][] = [
  ["a key file whose type names a signing key", '{"type": "ExampleSigningKey_ed25519"}'],
  [
    "a key file's CBOR of a key",
    '"cborHex": "58201111111111111111111111111111111111111111111111111111111111111111"',
  ],
  [
    "an extended Ed25519 private key with its public key in hex",
    "60f0a79e0776b4063d7bff8ada6a37b5fb79168d5e844b51e45fa5088eac6558f858251fdfd2fc55488fceb448c5d8f5d1c93cea5505df05efed86efd90ded6d4db6843876f0154e7d5ab14ddec3dacb353b44d38b9a5a03bde142b5cedf52479eeb435bd154d50e80b2980900ac2d8237408ae373daf68d19b6013f5fcd2ef2",
  ],
  [
    "an extended Ed25519 private key in hex",
    "60f0a79e0776b4063d7bff8ada6a37b5fb79168d5e844b51e45fa5088eac6558f858251fdfd2fc55488fceb448c5d8f5d1c93cea5505df05efed86efd90ded6d9eeb435bd154d50e80b2980900ac2d8237408ae373daf68d19b6013f5fcd2ef2",
  ],
];
/**
 * Public values, which must pass: a Dash address; the public counterparts of the keys above (the
 * Solana address, the NEAR public key, the Stellar account ID, the Hedera public key in DER, the
 * TON raw address); Tron and Dash addresses that start with an extended private key's letters in
 * another case; and 64 bytes in hex that are not a keypair, the first Ethereum key's public point,
 * as Dash's 64-byte Orchard viewing keys are not; and a 96-byte Orchard full viewing key, whose
 * first bytes are no extended Ed25519 private key's.
 */
const PUBLIC_SAMPLES = [
  "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5",
  "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk",
  "ed25519:6j4b6zUaty6fD1awqcGCCU9JYGCWYUgdJhQrzfZhqE25",
  "GB3JDWCQJCWMJ3IILWIGDTQJJC5567PGVEVXSCVPEQOTDN64VJBDQBYX",
  "302a300506032b657003210010fcec8c5db29aeab62272a08be39b1ec75eba50624351fba9948ff5d3d78ecf",
  "0:335996ba9cce6625ebfdd7019ced50927c1a08b1846a289a55efc37c01d77df9",
  "TPRVtcLaaiBQHd6Fsc34PDoCWnqDGBimp6",
  "XprVT2gUJdj9uXoFGRktsv6eGqsd15pT4a",
  "37b0bb7a8288d38ed49a524b5dc98cff3eb5ca824c9f9dc0dfdb3d9cd600f299a6179912b7451c09896c4098eca7ce6b2e58330672795e847c4d6af44e024230",
  "4c66f3082f8300045544e392f9c83394ab80180a3146eee090506544b414e12feb9db9dc54b0110925d7e7f11948d8dd0cc775c588f4ce22e17046f4d338e81073eab1a0268a2b75beef1d23230b8eccc28baa08eebd6abfc78627271f428608",
] as const;

/**
 * Batches: the private key 1 in hex wrapped over two lines, which the guard refuses; and the public
 * key and the EVM address of that key on consecutive lines, complete values, which pass. The WIF,
 * the extended private key and the keypair above wrapped over two lines, no line of which the
 * one-line checks refuse, which the guard refuses by their checksum or key check; a key file's
 * CBOR wrapped over two lines, and the 128-byte extended key above as two lines of a viewing key's
 * length, which the guard refuses as they join, while an Orchard full and an incoming viewing key
 * pass; and two 44-character base58 public keys on consecutive lines (the Solana address and the NEAR
 * public key above), whose 88 characters decode to 64 bytes that are no keypair, which pass.
 */
const SPLIT_SAMPLES = [
  {
    kind: "hex",
    secrets: ["00000000000000000000000000000000\n00000000000000000000000000000001"],
    public:
      "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798\n0x7e5f4552091a69125d5dfcb7b8c2659029395bdf",
  },
  {
    kind: "base58",
    secrets: [
      "XBHddvWWiMu3nZhhpTXBQWJMmdz5JN\nKJD85b9fgKAckCT2coW3Y4",
      "xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2\nnRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi",
      "27npWoNE4HfmLeQo1TyWcW7NEA28qnsnDK7kcttDQEWr\nCWnro83HMJ97rMmpvYYZRwDAvG4KRuB7hTBacvwD7bgi",
    ],
    public:
      "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk\n6j4b6zUaty6fD1awqcGCCU9JYGCWYUgdJhQrzfZhqE25",
  },
  {
    kind: "hex of a key file or an extended Ed25519 key",
    secrets: [
      "5820111111111111111111111111111111\n1111111111111111111111111111111111",
      "60f0a79e0776b4063d7bff8ada6a37b5fb79168d5e844b51e45fa5088eac6558f858251fdfd2fc55488fceb448c5d8f5d1c93cea5505df05efed86efd90ded6d\n4db6843876f0154e7d5ab14ddec3dacb353b44d38b9a5a03bde142b5cedf52479eeb435bd154d50e80b2980900ac2d8237408ae373daf68d19b6013f5fcd2ef2",
    ],
    public:
      "4c66f3082f8300045544e392f9c83394ab80180a3146eee090506544b414e12feb9db9dc54b0110925d7e7f11948d8dd0cc775c588f4ce22e17046f4d338e81073eab1a0268a2b75beef1d23230b8eccc28baa08eebd6abfc78627271f428608\n4c66f3082f8300045544e392f9c83394ab80180a3146eee090506544b414e12feb9db9dc54b0110925d7e7f11948d8dd0cc775c588f4ce22e17046f4d338e810",
  },
] as const;

/** Whether the batch check refuses `text`. */
function refusesBatch(text: string): boolean {
  try {
    assertPublicBatchLookupInput(text);
    return false;
  } catch {
    return true;
  }
}

/** Throws unless the batch check refuses each split secret and passes its public lines. */
function checkSplitKeys(): void {
  for (const sample of SPLIT_SAMPLES) {
    if (!sample.secrets.every(refusesBatch))
      throw new Error(
        `Self-test failed: the public-input guard let a key wrapped over lines of ${sample.kind} through.`,
      );
    try {
      assertPublicBatchLookupInput(sample.public);
    } catch (cause) {
      throw new Error(
        `Self-test failed: the public-input guard refused public ${sample.kind} lines.`,
        {
          cause,
        },
      );
    }
  }
}

/** The checks' names; throws when the guard lets a secret through or refuses a public value. */
export function runPublicInputGuardSelfTest(): readonly string[] {
  for (const [kind, sample] of [...SECRET_SAMPLES, ...PREFIXED_SAMPLES, ...KEY_FILE_SAMPLES]) {
    let refused = false;
    try {
      assertPublicLookupInput(sample);
    } catch {
      refused = true;
    }
    if (!refused) throw new Error(`Self-test failed: the public-input guard let ${kind} through.`);
  }
  for (const [at, sample] of PUBLIC_SAMPLES.entries()) {
    try {
      assertPublicLookupInput(sample);
    } catch (cause) {
      throw new Error(`Self-test failed: the public-input guard refused public value ${at + 1}.`, {
        cause,
      });
    }
  }
  checkSplitKeys();
  return [
    "Public-input guard refuses phrases, WIF, extended private keys, Ed25519 secret keys, DER private keys, secret seeds and codex32 records",
    "Public-input guard refuses a key wrapped over lines of hex",
    "Public-input guard refuses a WIF, an extended private key or a keypair wrapped over lines of base58",
    "Public-input guard refuses BIP38 keys and spending keys with a known prefix",
    "Public-input guard refuses key files, secret-key prefixes that end in _sk or _xsk, and extended Ed25519 private keys in hex",
  ];
}
