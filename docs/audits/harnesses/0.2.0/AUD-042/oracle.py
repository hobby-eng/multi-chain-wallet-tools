"""Independent BIP39/32 derivation for disposable Scanner fixtures. stdin only."""
import hashlib
import hmac
import json
from pathlib import Path
import sys
import unicodedata
from functools import lru_cache
from cryptography.hazmat.primitives.asymmetric import ec

sys.path.insert(0, str(Path.cwd() / "test/oracles"))
from bip32_oracle import N, P, h160, b58check, add, ser


def public(key):
    point = ec.derive_private_key(key, ec.SECP256K1()).public_key().public_numbers()
    return point.x, point.y


def octets(key):
    return key.to_bytes(32, "big")


def derive(words, password):
    def normalized(s):
        return unicodedata.normalize("NFKD", s).encode()
    seed = hashlib.pbkdf2_hmac("sha512", normalized(words), b"mnemonic" + normalized(password), 2048)
    root = hmac.digest(b"Bitcoin seed", seed, "sha512")

    @lru_cache(maxsize=None)
    def node(path):
        if path == "m":
            return int.from_bytes(root[:32], "big"), root[32:]
        base, part = path.rsplit("/", 1)
        key, chain = node(base)
        hard = part.endswith("'")
        parent = b"\0" + octets(key) if hard else ser(public(key))
        index = int(part.rstrip("'")) + (hard << 31)
        child = hmac.digest(chain, parent + index.to_bytes(4, "big"), "sha512")
        offset = int.from_bytes(child[:32], "big")
        assert offset < N and (offset + key) % N
        return (offset + key) % N, child[32:]
    return lambda path: public(node(path)[0])


def witness(version, data):
    alphabet = "qpzry9x8gf2tvdw0s3jn54khce6mua7l"
    bits = "".join(f"{b:08b}" for b in data)
    payload = [version] + [int(bits[i:i+5].ljust(5, "0"), 2) for i in range(0, len(bits), 5)]
    check = 1
    for symbol in [3, 3, 0, 2, 3] + payload + [0] * 6:
        top = check >> 25
        check = ((check & 0x1ffffff) << 5) ^ symbol
        for i, g in enumerate([0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]):
            if top & (1 << i):
                check ^= g
    check ^= 0x2bc830a3 if version else 1
    return "bc1" + "".join(alphabet[n] for n in payload + [(check >> i) & 31 for i in range(25, -1, -5)])


def address(point, family):
    x, y = point
    if family == "evm":
        return (octets(x) + octets(y)).hex()
    digest = h160(ser(point))
    if family == "49":
        return b58check(b"\x05" + h160(b"\0\x14" + digest))
    if family == "84":
        return witness(0, digest)
    if family == "86":
        tag = hashlib.sha256(b"TapTweak").digest()
        tweak = int.from_bytes(hashlib.sha256(tag + tag + octets(x)).digest(), "big")
        output = add((x, P - y if y % 2 else y), public(tweak))
        return witness(1, octets(output[0]))
    return b58check(bytes([{"dash": 76, "tdash": 140, "44": 0}[family]]) + digest)


def calculate(row):
    key = derive(row["words"], row["pass"])
    return [address(key(path), kind) for path, kind in row["paths"]]


if __name__ == "__main__":
    print(json.dumps([calculate(row) for row in json.load(sys.stdin)]))
