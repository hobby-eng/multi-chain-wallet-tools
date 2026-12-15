"""Independent reimplementation (standard library only) of BIP38's encryption without EC
multiplication, to check the literals of the BIP38 known answers for Dash, Litecoin, Dogecoin and
Bitcoin Cash: the PSBT Inspector's (apps/psbt-inspector/src/self-test-vectors-*.ts), the Deriver's
(apps/key-derivation/src/workers/bip38-<coin>.ts) and the Inspector's Encrypt tests
(apps/psbt-inspector/tests/bip38-encrypt.test.ts). It first reproduces BIP38's published
uncompressed and compressed vectors (bitcoin/bips bip-0038.mediawiki, "No compression, no EC
multiply" test 1 and "Compression, no EC multiply" test 2), then encrypts the same key for each
coin's own P2PKH address: the address hash is the only coin-specific part."""
import hashlib
import sys

from bip32_oracle import b58check, h160, mul, ser
from inspector_coins_oracle import cashaddr
from zcash_sapling_oracle import aes256

# BIP38's scrypt parameters for a key without EC multiplication.
SCRYPT_N, SCRYPT_R, SCRYPT_P = 16384, 8, 8


def sha256d(data):
    return hashlib.sha256(hashlib.sha256(data).digest()).digest()


def public_key(key, compressed):
    point = mul(int.from_bytes(key, "big"))
    if compressed:
        return ser(point)
    return b"\x04" + point[0].to_bytes(32, "big") + point[1].to_bytes(32, "big")


def p2pkh(key, compressed, version):
    return b58check(bytes([version]) + h160(public_key(key, compressed)))


def encrypt(key, passphrase, compressed, version):
    """BIP38 "Encryption when EC multiply flag is not used", step by step."""
    address = p2pkh(key, compressed, version)
    salt = sha256d(address.encode("ascii"))[:4]
    derived = hashlib.scrypt(
        passphrase.encode("utf-8"), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=64
    )
    half1, half2 = derived[:32], derived[32:]
    blocks = [
        aes256(half2, bytes(a ^ b for a, b in zip(key[i : i + 16], half1[i : i + 16])))
        for i in (0, 16)
    ]
    flag = 0xE0 if compressed else 0xC0
    return b58check(bytes([0x01, 0x42, flag]) + salt + blocks[0] + blocks[1]), address


def wif(key, compressed, version):
    return b58check(bytes([version]) + key + (b"\x01" if compressed else b""))


def check(label, got, want):
    if got != want:
        sys.exit(f"MISMATCH {label}: {got} != {want}")
    print(f"ok {label}")


# bip-0038.mediawiki, the two vectors this oracle reproduces before computing anything else.
BIP38_UNCOMPRESSED = (
    "cbf4b9f70470856bb4f40f80b87edb90865997ffee6df315ab166d713af433a5",
    "TestingOneTwoThree",
    "6PRVWUbkzzsbcVac2qwfssoUJAN1Xhrg6bNk8J7Nzm5H7kxEbn2Nh2ZoGg",
    "1Jq6MksXQVWzrznvZzxkV6oY57oWXD9TXB",
)
BIP38_COMPRESSED = (
    "09c2686880095b1a4c249ee3ac4eea8a014f11e6f986d0b5025ac1f39afbd9ae",
    "Satoshi",
    "6PYLtMnXvfG3oJde97zRyLYFZCYizPU5T3LwgdYJz1fRhh16bU7u6PPmY7",
    "1HmPbwsvG5qJ3KJfxzsZRZWhbm1xBMuS8B",
)

# Mainnet P2PKH and WIF versions: Dash Core chainparams.cpp, Litecoin Core chainparams.cpp,
# Dogecoin Core chainparams.cpp, and Bitcoin Cash's legacy form, which is Bitcoin's.
COINS = {
    "dash": (0x4C, 0xCC),
    "litecoin": (0x30, 0xB0),
    "dogecoin": (0x1E, 0x9E),
    "bitcoin-cash": (0x00, 0x80),
}

# The literals of the known answers: BIP38's two keys encrypted for each coin, as
# (encrypted key, P2PKH address, WIF). The PyPI package bip38 1.5.1 (talonlab) gives the same
# encrypted keys and addresses; its Dogecoin mainnet WIF prefix is Dogecoin Core's testnet one.
EXPECTED = {
    ("dash", False): ("6PRKQ6UsNkWTbEfu1VxQ4qmAcSTPb846QztH6WyDSMmzM4RuWuAuaaDpor", "XtWwC1XRNCjb1wPWRtGyLdVKuTPCTFA5zZ", "7s6gmcwjrHHEhjBGJFiumZT5TCRtK3e2oLSLhEbJSSnNYeYez5m"),
    ("dash", True): ("6PYMfcjoDw2h66ho6AkKVzv9tQVv5dbeBG4mUQEaTzVQtJ2A2Ts4Sn4BpH", "XsTESCXpDo3tCFuFptBnH6CVS6beCGeKVh", "XBcbxQ4zGQdkZdY5RCtvm591aj5ezUKJQLyTHsuFrCbCmU6nVyFo"),
    ("litecoin", False): ("6PRN5VK4JF3nwBuPWMkAe1gWdDsGwUjddrNAW2bC8XYEgPGKYTTLG2h4ri", "Ld43cyBMV9m47oV5k8x3m7sJHLAnaNC9mq", "6vfqq8NqzNLtvkuWv2Lw4afPp1Bn7L3WmSTKs3LCc6bWjDkycfE"),
    ("litecoin", True): ("6PYNABbD98Y6wdjhrTXdVraZhhUAMuGPapUwzZvBxg6YatKHs4F5b15qfZ", "LbzLsABkLk5MJ7zq98rrhaaToyPEHUJaj1", "T3NwwsyoN6yuH9AZw5qvUCVNcZTPckiwqyXodACc6oVGtCTs6wZC"),
    ("dogecoin", False): ("6PRPmE7GvNUySQMUGKpeMrUPcpfJDyRB69GHyH6NrqKEVBGVBL3WJpeceb", "DNyBu1pAhuRHPzyXJaxK2ry8xFXomuszbX", "6KgSexJGeiApVzSpbbAwtosTKx6rQeskbwBPULx4iJUXr2nJVpS"),
    ("dogecoin", True): ("6PYUoqMrNQVh8ygWbpX2jGNXndP2MBgN4E2XY9iCaaRdLAPBghH5vop7CK", "DMuV9CpZZVjaaKVGhas7yKgJUtkFTBco7J", "QNwbeyVcDLVRjpvjyijr94nc8jqebDqrv2KTYyxuGBvTpEugfx8A"),
    ("bitcoin-cash", False): ("6PRVWUbkzzsbcVac2qwfssoUJAN1Xhrg6bNk8J7Nzm5H7kxEbn2Nh2ZoGg", "1Jq6MksXQVWzrznvZzxkV6oY57oWXD9TXB", "5KN7MzqK5wt2TP1fQCYyHBtDrXdJuXbUzm4A9rKAteGu3Qi5CVR"),
    ("bitcoin-cash", True): ("6PYLtMnXvfG3oJde97zRyLYFZCYizPU5T3LwgdYJz1fRhh16bU7u6PPmY7", "1HmPbwsvG5qJ3KJfxzsZRZWhbm1xBMuS8B", "KwYgW8gcxj1JWJXhPSu4Fqwzfhp5Yfi42mdYmMa4XqK7NJxXUSK7"),
}
# BIP38's compressed key on networks whose versions differ: Dogecoin testnet (113, 241) and Bitcoin
# Cash regtest, whose legacy form is Bitcoin's testnet one and whose CashAddr prefix is bchreg.
EXPECTED_TEST_NETWORKS = {
    "dogecoin testnet": (0x71, 0xF1, "6PYNjj8aZ83tcjnQwHEo2EMAZtzoWLi4LiCPSTah2MEUigBGGStVew7qX1", "nkxYsDZUVUCJTJ4TjQWaDjGbim8YUASXsE", "cf4w7NQGk6Xqcn2Vt1VyDWe2noWnsxMCRh2Gzgim1uUYBiTNJnY6"),
    "bitcoin-cash regtest": (0x6F, 0xEF, "6PYR63Hbut6L25z7t9mufV6wiiqcjfkV3AEKkyKCCNUZXoE6f8yoAc4JPq", "mxHLtzxu57GYpRnHgZqwFUj2Tkcf5LPQg5", "cMufy3gUPnhZfjzxmriBdAT4Hw7VD7ok6on1sn2a2wy7d41whF9n"),
}
EXPECTED_BCHREG = "bchreg:qzm7wt4hmgqcccs7x9ppx2zgjtpg435dzvvedcrxvh"
# Bitcoin Cash shows its addresses in CashAddr too.
EXPECTED_CASHADDR = {
    False: "bitcoincash:qrpe9yah9cn9lw2rqx2z873e2zz52998puwu2js9gd",
    True: "bitcoincash:qzm7wt4hmgqcccs7x9ppx2zgjtpg435dzvjhl7zzgd",
}


def main():
    for label, (key, passphrase, encrypted, address) in (
        ("BIP38 uncompressed test 1", BIP38_UNCOMPRESSED),
        ("BIP38 compressed test 2", BIP38_COMPRESSED),
    ):
        compressed = label.startswith("BIP38 compressed")
        got, got_address = encrypt(bytes.fromhex(key), passphrase, compressed, 0x00)
        check(f"{label} address", got_address, address)
        check(f"{label} encrypted key", got, encrypted)
    for coin, (p2pkh_version, wif_version) in COINS.items():
        for key, passphrase, _, _ in (BIP38_UNCOMPRESSED, BIP38_COMPRESSED):
            compressed = passphrase == "Satoshi"
            raw = bytes.fromhex(key)
            got, address = encrypt(raw, passphrase, compressed, p2pkh_version)
            form = "compressed" if compressed else "uncompressed"
            want = EXPECTED[(coin, compressed)]
            check(f"{coin} {form} encrypted key", got, want[0])
            check(f"{coin} {form} address", address, want[1])
            check(f"{coin} {form} WIF", wif(raw, compressed, wif_version), want[2])
            if coin == "bitcoin-cash":
                digest = h160(public_key(raw, compressed))
                got_cash = cashaddr("bitcoincash", 0, digest)
                check(f"{coin} {form} CashAddr", got_cash, EXPECTED_CASHADDR[compressed])

    key, passphrase = bytes.fromhex(BIP38_COMPRESSED[0]), BIP38_COMPRESSED[1]
    for label, (p2pkh_version, wif_version, encrypted, address, wif_text) in EXPECTED_TEST_NETWORKS.items():
        got, got_address = encrypt(key, passphrase, True, p2pkh_version)
        check(f"{label} encrypted key", got, encrypted)
        check(f"{label} address", got_address, address)
        check(f"{label} WIF", wif(key, True, wif_version), wif_text)
    check("bitcoin-cash regtest CashAddr", cashaddr("bchreg", 0, h160(public_key(key, True))), EXPECTED_BCHREG)


if __name__ == "__main__":
    main()
