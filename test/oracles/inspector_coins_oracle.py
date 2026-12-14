"""Independent reimplementation (standard library only) of Base58Check, Bech32 and CashAddr, to
check the literals of the PSBT Inspector's Litecoin, Bitcoin Cash and Dogecoin known answers
(apps/psbt-inspector/src/self-test-vectors-*.ts). It first reproduces published vectors of each
encoding: Bitcoin's genesis address, BIP173's P2WPKH address and the CashAddr specification's."""
import base64
import hashlib
import sys

from bip32_oracle import B58, b58check, h160


def sha256(data):
    return hashlib.sha256(data).digest()


def b58decode(text):
    n = 0
    for character in text:
        n = n * 58 + B58.index(character)
    raw = n.to_bytes((n.bit_length() + 7) // 8, "big")
    raw = b"\0" * (len(text) - len(text.lstrip("1"))) + raw
    if sha256(sha256(raw[:-4]))[:4] != raw[-4:]:
        sys.exit(f"MISMATCH Base58Check checksum of {text}")
    return raw[:-4]


CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l"


def convertbits(data, source, target, pad=True):
    accumulator = bits = 0
    result = []
    mask = (1 << target) - 1
    for value in data:
        accumulator = (accumulator << source) | value
        bits += source
        while bits >= target:
            bits -= target
            result.append((accumulator >> bits) & mask)
    if pad and bits:
        result.append((accumulator << (target - bits)) & mask)
    return result


def bech32_polymod(values):
    generators = [0x3B6A57B2, 0x26508E6D, 0x1EA119FA, 0x3D4233DD, 0x2A1462B3]
    checksum = 1
    for value in values:
        top = checksum >> 25
        checksum = (checksum & 0x1FFFFFF) << 5 ^ value
        for bit in range(5):
            checksum ^= generators[bit] if ((top >> bit) & 1) else 0
    return checksum


def bech32(hrp, version, program):
    data = [version] + convertbits(program, 8, 5)
    constant = 1 if version == 0 else 0x2BC830A3
    expanded = [ord(x) >> 5 for x in hrp] + [0] + [ord(x) & 31 for x in hrp]
    polymod = bech32_polymod(expanded + data + [0] * 6) ^ constant
    checksum = [(polymod >> 5 * (5 - i)) & 31 for i in range(6)]
    return hrp + "1" + "".join(CHARSET[d] for d in data + checksum)


def bech32_program(address):
    _, data = address.rsplit("1", 1)
    values = [CHARSET.index(c) for c in data]
    return bytes(convertbits(values[1:-6], 5, 8, False))


def cashaddr_polymod(values):
    generators = [0x98F2BC8E61, 0x79B76D99E2, 0xF33E5FB3C4, 0xAE2EABE2A8, 0x1E4F43E470]
    checksum = 1
    for value in values:
        top = checksum >> 35
        checksum = ((checksum & 0x07FFFFFFFF) << 5) ^ value
        for bit, generator in enumerate(generators):
            if top & (1 << bit):
                checksum ^= generator
    return checksum ^ 1


def cashaddr(prefix, kind, digest):
    payload = convertbits([kind] + list(digest), 8, 5)
    polymod = cashaddr_polymod([ord(x) & 31 for x in prefix] + [0] + payload + [0] * 8)
    checksum = [(polymod >> 5 * (7 - i)) & 31 for i in range(8)]
    return prefix + ":" + "".join(CHARSET[d] for d in payload + checksum)


def cashaddr_hash(address):
    _, data = address.split(":")
    values = [CHARSET.index(c) for c in data]
    return bytes(convertbits(values[:-8], 5, 8, False))[1:]


def check(label, got, want):
    if got != want:
        sys.exit(f"MISMATCH {label}: {got} != {want}")
    print(f"ok {label}")


def main():
    genesis = bytes.fromhex("62e907b15cbf27d5425399ebf6f0fb50ebb88f18")
    check("Base58Check genesis address", b58check(b"\0" + genesis), "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa")
    witness = bytes.fromhex("751e76e8199196d454941c45d1b3a323f1433bd6")
    check("BIP173 P2WPKH", bech32("bc", 0, witness), "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4")
    spec = bytes.fromhex("76a04053bda0a88bda5177b86a15c3b29f559873")
    check(
        "CashAddr specification P2KH",
        cashaddr("bitcoincash", 0, spec),
        "bitcoincash:qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a",
    )
    check(
        "CashAddr specification P2SH",
        cashaddr("bitcoincash", 8, spec),
        "bitcoincash:ppm2qsznhks23z7629mms6s4cwef74vcwvn0h829pq",
    )

    # wallet-core's addresses of the private key 0x46 x 32 hold one key hash (self-test-vectors-*.ts).
    key_hash = bech32_program("ltc1qhkfq3zahaqkkzx5mjnamwjsfpq2jk7z0tamvsu")
    check("wallet-core key hash", key_hash.hex(), "bd92088bb7e82d611a9b94fbb74a0908152b784f")
    check("Dogecoin wallet-core hash", b58decode("DNRTC6GZ5evmM7BZWwPqF54fyDqUqULMyu")[1:], key_hash)
    check(
        "Bitcoin Cash wallet-core hash",
        cashaddr_hash("bitcoincash:qz7eyzytkl5z6cg6nw20hd62pyyp22mcfuardfd2vn"),
        key_hash,
    )
    check("Bitcoin Cash legacy form", b58check(b"\0" + key_hash), "1JHMeqKunF2Up6zxnMQGhJu5667BXz98YQ")

    # BIP67's 2-of-2 sortedmulti redeem script (self-test-checks.ts).
    bip67 = bytes.fromhex(
        "522102fe6f0a5a297eb38c391581c4413e084773ea23954d93f7753db7dc0adc188b2f"
        "2102ff12471208c14bd580709cb2358d98975247d8765f92bc25eab3b2763ed605f852ae"
    )
    script_hash = h160(bip67)
    check("Litecoin P2SH of BIP67", b58check(bytes([50]) + script_hash), "MFopd5XPCigDzvsnJxJaTPnjD5a9pBiXfP")
    check("Litecoin old P2SH of BIP67", b58check(bytes([5]) + script_hash), "39bgKC7RFbpoCRbtD5KEdkYKtNyhpsNa3Z")
    check(
        "Litecoin P2WSH of BIP67",
        bech32("ltc", 0, sha256(bip67)),
        "ltc1qknwt9mhqpd7hrjrvpqz57zjqk28xlp2h90te6v22en0m3uctnamsj9wyzu",
    )
    check("Dogecoin P2SH of BIP67", b58check(bytes([22]) + script_hash), "9zLw43BKKfhh6nyMdCyestAhaxMjqXLwtA")
    check(
        "Dogecoin testnet P2SH of BIP67",
        b58check(bytes([196]) + script_hash),
        "2N19tNw3Ss4L9QDERtCw7FhXb6jBsYmeXNu",
    )
    check(
        "Bitcoin Cash P2SH of BIP67",
        cashaddr("bitcoincash", 8, script_hash),
        "bitcoincash:ppttar4f8yf0xa592s4z4pj22cq03zn82sqt8glpum",
    )
    check(
        "Bitcoin Cash testnet P2SH of BIP67",
        cashaddr("bchtest", 8, script_hash),
        "bchtest:ppttar4f8yf0xa592s4z4pj22cq03zn82syer0akm8",
    )

    # Litecoin Core's rpc_psbt.json valid[5]: its one P2SH output.
    output = bytes.fromhex("6e91b72d5593e7d4391e2ff44e91e985c31641f0")
    check("Litecoin rpc_psbt valid[5] output", b58check(bytes([50]) + output), "MHyo82NTAkh5MrAS1hBjxQ3ARSBZfkhZYB")
    # Bitcoin Cash Node's rpc_psbt.json valid[0]: its two outputs.
    check(
        "Bitcoin Cash Node rpc_psbt valid[0] output 0",
        cashaddr("bitcoincash", 0, bytes.fromhex("d0c59903c5bac2868760e90fd521a4665aa76520")),
        "bitcoincash:qrgvtxgrckav9p58vr5sl4fp53n94fm9yqx5my8c6a",
    )
    check(
        "Bitcoin Cash Node rpc_psbt valid[0] output 1",
        cashaddr("bitcoincash", 8, bytes.fromhex("3545e6e33b832c47050f24d3eeb93c9c03948bc7")),
        "bitcoincash:pq65tehr8wpjc3c9pujd8m4e8jwq89ytcunrsa46df",
    )

    # The Dogecoin PSBT of self-test-vectors-dogecoin.ts: a previous transaction with one P2PKH
    # output of 5 DOGE to the key hash, spent by an unsigned transaction paying 4.99 DOGE to it.
    p2pkh = bytes([25]) + bytes.fromhex("76a914") + key_hash + bytes.fromhex("88ac")
    previous = (
        bytes.fromhex("0100000001") + bytes(32) + bytes.fromhex("ffffffff00ffffffff01")
        + (500_000_000).to_bytes(8, "little") + p2pkh + bytes(4)
    )
    previous_id = sha256(sha256(previous))
    unsigned = (
        bytes.fromhex("0100000001") + previous_id + bytes(4) + bytes.fromhex("00ffffffff01")
        + (499_000_000).to_bytes(8, "little") + p2pkh + bytes(4)
    )
    psbt = (
        b"psbt\xff" + b"\x01\x00" + bytes([len(unsigned)]) + unsigned + b"\x00"
        + b"\x01\x00" + bytes([len(previous)]) + previous + b"\x00" + b"\x00"
    )
    check(
        "Dogecoin PSBT",
        base64.b64encode(psbt).decode(),
        "cHNidP8BAFUBAAAAAbj95gF4e9jJWqAuRbJJWbJHl2nR4HWHsehTVdevvMTBAAAAAAD/////AcAivh0AAAAAGXapFL2SCIu36C1hGpuU+7dKCQgVK3hPiKwAAAAAAAEAVQEAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/////AP////8BAGXNHQAAAAAZdqkUvZIIi7foLWEam5T7t0oJCBUreE+IrAAAAAAAAA==",
    )
    check(
        "Dogecoin PSBT transaction ID",
        sha256(sha256(unsigned))[::-1].hex(),
        "6e847b503748d67e40edb65319d5eee6ec0fcd15003dbbb20491f698e2600df6",
    )


if __name__ == "__main__":
    main()
