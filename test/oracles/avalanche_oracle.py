"""Independent reimplementation (standard library only) of Avalanche's X-Chain and
P-Chain addresses, to check the Deriver's TypeScript: BIP39's seed, BIP32 at coin type
9000 (bip32_oracle's child derivation), RIPEMD-160 of SHA-256 of the compressed key, and
bech32 (BIP-173, written out below from its reference code) under the prefix "avax" or
the Fuji testnet's "fuji". It first reproduces the published vectors: bip_utils'
addresses and account key of "abandon ... about", the Ledger Avalanche app's vector, Ava
Labs' avalanche-wallet-sdk wallet, avalanchejs's address of a private key and the
Avalanche documentation's one address under each prefix. Then it checks the values the
Deriver's startup self-test and unit tests hold that no source publishes."""
import hashlib
import hmac

from bip32_oracle import N, b58check, check, ckd, h160, mul, ser

CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l"
GENERATOR = [0x3B6A57B2, 0x26508E6D, 0x1EA119FA, 0x3D4233DD, 0x2A1462B3]


def polymod(values):
    checksum = 1
    for value in values:
        top = checksum >> 25
        checksum = (checksum & 0x1FFFFFF) << 5 ^ value
        for i in range(5):
            checksum ^= GENERATOR[i] if (top >> i) & 1 else 0
    return checksum


def hrp_expand(hrp):
    return [ord(c) >> 5 for c in hrp] + [0] + [ord(c) & 31 for c in hrp]


def to_words(data):
    acc, bits, words = 0, 0, []
    for byte in data:
        acc = (acc << 8) | byte
        bits += 8
        while bits >= 5:
            bits -= 5
            words.append((acc >> bits) & 31)
    if bits:
        words.append((acc << (5 - bits)) & 31)
    return words


def from_words(words):
    acc, bits, data = 0, 0, bytearray()
    for word in words:
        acc = (acc << 5) | word
        bits += 5
        if bits >= 8:
            bits -= 8
            data.append((acc >> bits) & 255)
    return bytes(data)


def bech32(hrp, data):
    words = to_words(data)
    value = polymod(hrp_expand(hrp) + words + [0] * 6) ^ 1
    checksum = [(value >> 5 * (5 - i)) & 31 for i in range(6)]
    return hrp + "1" + "".join(CHARSET[w] for w in words + checksum)


def bech32_data(address):
    hrp, _, rest = address.rpartition("1")
    words = [CHARSET.index(c) for c in rest]
    if polymod(hrp_expand(hrp) + words) != 1:
        raise ValueError(f"bad checksum: {address}")
    return hrp, from_words(words[:-6])


def seed_of(phrase):
    return hashlib.pbkdf2_hmac("sha512", phrase.encode(), b"mnemonic", 2048)


def master_of(seed):
    out = hmac.new(b"Bitcoin seed", seed, hashlib.sha512).digest()
    return (int.from_bytes(out[:32], "big"), out[32:])


def node_at(seed, path):
    node, parent, index = master_of(seed), None, 0
    for part in path.split("/")[1:]:
        index = int(part.rstrip("'")) + (2**31 if part.endswith("'") else 0)
        parent, node = node, ckd(node, index)
    return node, parent, index, len(path.split("/")) - 1


def xpub(seed, path):
    node, parent, index, depth = node_at(seed, path)
    return b58check(
        bytes.fromhex("0488b21e")
        + bytes([depth])
        + h160(ser(mul(parent[0])))[:4]
        + index.to_bytes(4, "big")
        + node[1]
        + ser(mul(node[0]))
    )


def address(seed, path, alias="X", hrp="avax"):
    key = ser(mul(node_at(seed, path)[0][0]))
    return f"{alias}-{bech32(hrp, h160(key))}"


def main():
    abandon = seed_of(" ".join(["abandon"] * 11 + ["about"]))
    check(
        "BIP39 seed of abandon ... about",
        abandon.hex()[:16],
        "5eb00bbddcf06908",
    )
    # Published: bip_utils tests/bip/bip44/test_bip44.py (5018581f), m/44'/9000'/0'/0/0..4.
    tails = [
        "p9575chzhvcwvmvzaqh7yeld76r3af0ha56phl",
        "saceyycp6klllavjmt5xd9dxzk7mffzp6fzwtu",
        "y0gg2ymufvsvvnfxtzsuxdcnlfq6g76g06crer",
        "lwl7qfz6rx0kxnce3n0j24gyppm3c7kxkww490",
        "kcl5ywvftgtdlqp33gh69xem8h04en0ahramxy",
    ]
    for i, tail in enumerate(tails):
        check(
            f"bip_utils X-Chain address {i}",
            address(abandon, f"m/44'/9000'/0'/0/{i}"),
            f"X-avax1{tail}",
        )
    check(
        "bip_utils account key m/44'/9000'/0'",
        xpub(abandon, "m/44'/9000'/0'"),
        "xpub6BqVigHfL2TNNs8HyeEHn4JFFyTw1vL8kC5ZhzBhrhDbQ3FhgakpivT97Cd7oVCJiAwiqWu313vKMZMwCghXgSVDnYR3FrYzTz24yY3nFHR",
    )
    # Published: the Ledger Avalanche app's tests_zemu (de04642d).
    ledger_phrase = "equip will roof matter pink blind book anxiety banner elbow sun young"
    ledger = seed_of(ledger_phrase)
    check(
        "Ledger app public key m/44'/9000'/0'/0/0",
        ser(mul(node_at(ledger, "m/44'/9000'/0'/0/0")[0][0])).hex(),
        "02c6f477ff8e7136de982f898f6bfe93136bbe8dada6c17d0cd369acce90036ac4",
    )
    check(
        "Ledger app P-Chain address",
        address(ledger, "m/44'/9000'/0'/0/0", "P"),
        "P-avax1tlq4m9js4ckqvz9umfz7tjxna3yysm79r2jz8e",
    )
    # Published: avalanche-wallet-sdk test/Wallet/constants.ts (a8bc8c4f).
    sdk = seed_of(
        "chimney noodle canyon tunnel sample stuff scan symbol sight club net own arrive cause"
        " suffer purity manage squirrel boost diesel bring cement father slide"
    )
    check(
        "wallet-sdk external 0",
        address(sdk, "m/44'/9000'/0'/0/0"),
        "X-avax19v8flm9qt2gv2tctztjjerlgs4k3vgjsfw8udh",
    )
    check(
        "wallet-sdk external 1",
        address(sdk, "m/44'/9000'/0'/0/1"),
        "X-avax1vu6mxvgjc5yxevfm0hkz7gldaakeatw5qnuwtw",
    )
    check(
        "wallet-sdk change 0",
        address(sdk, "m/44'/9000'/0'/1/0"),
        "X-avax1fp5jw95s3s0sgylt5yvegpu03k5aggtypgpe02",
    )
    check(
        "wallet-sdk XPUB_AVAX",
        xpub(sdk, "m/44'/9000'/0'"),
        "xpub6CvdTKLRh3ehvVLR2f3M1GUTFesrz5zoYFbw32iZqRShmoDnxtfSaF7mdCvXwNRfTwce5RYEADGb6YAzhqEAujEkvjTod6s2WEkpUBJZwqf",
    )
    # Published: avalanchejs src/utils/address.test.ts (995034f7), the key behind
    # CB58 24jUJ9...ao5.
    key = int("8c2bae69b0e1f6f3a5e784504ee93279226f997c5a6771b9bd6b881a8fee1e9d", 16)
    check(
        "avalanchejs private key address",
        "X-" + bech32("avax", h160(ser(mul(key % N)))),
        "X-avax1lnk637g0edwnqc2tn8tel39652fswa3xmgyghf",
    )
    # Published: build.avax.network "Cryptographic Primitives", one address under each prefix.
    _, data = bech32_data("avax19rknw8l0grnfunjrzwxlxync6zrlu33y2jxhrg")
    check(
        "documentation Fuji form",
        bech32("fuji", data),
        "fuji19rknw8l0grnfunjrzwxlxync6zrlu33yxqzg0h",
    )
    check(
        "documentation local form",
        bech32("local", data),
        "local19rknw8l0grnfunjrzwxlxync6zrlu33ynpm3qq",
    )
    # The Deriver's own literals (derivation-self-test-avalanche.ts, tests/avalanche.test.ts).
    check(
        "Fuji form of abandon ... about",
        address(abandon, "m/44'/9000'/0'/0/0", "X", "fuji"),
        "X-fuji1p9575chzhvcwvmvzaqh7yeld76r3af0h3x77mq",
    )
    check(
        "X-Chain change address",
        address(abandon, "m/44'/9000'/0'/1/0"),
        "X-avax1trdu4jnt5z2w7ph823qu3vz466ua28285vvvut",
    )
    check(
        "X-Chain account 1",
        address(abandon, "m/44'/9000'/1'/0/0"),
        "X-avax18z5zk9n4jt8clg0hnc2av4ra3jye7hz5qr7ypc",
    )
    check(
        "Ledger phrase seed of the startup self-test",
        ledger.hex(),
        "ed2f664e65b5ef0dd907ae15a2788cfc98e41970bc9fcb46f5900f6919862075"
        "e721f37212304a56505dab99b001cc8907ef093b7c5016a46b50c01cc3ec1cac",
    )


if __name__ == "__main__":
    main()
