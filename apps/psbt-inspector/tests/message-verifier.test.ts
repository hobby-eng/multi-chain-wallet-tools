import { describe, expect, it } from "vitest";
import { encodeBase58Check, hash160, secp256k1, sha256 } from "@ckd/core/crypto.js";
import { signCompactP2pkhMessage } from "@ckd/core/compact-message.js";
import { verifySignedMessage } from "../src/message-verifier.js";

function concat(...values: readonly Uint8Array[]): Uint8Array {
  const result = new Uint8Array(values.reduce((total, value) => total + value.length, 0));
  let offset = 0;
  for (const value of values) {
    result.set(value, offset);
    offset += value.length;
  }
  return result;
}

function dashFixture(message: string): { address: string; signature: string } {
  const secret = new Uint8Array(32);
  secret[31] = 1;
  const publicKey = secp256k1.getPublicKey(secret, true);
  const address = encodeBase58Check(concat(Uint8Array.of(0x4c), hash160(publicKey)));
  const encoder = new TextEncoder();
  const magic = encoder.encode("DarkCoin Signed Message:\n");
  const messageBytes = encoder.encode(message);
  const serialized = concat(
    Uint8Array.of(magic.length),
    magic,
    Uint8Array.of(messageBytes.length),
    messageBytes,
  );
  const digest = sha256(sha256(serialized));
  const recovered = secp256k1.sign(digest, secret, { prehash: false, format: "recovered" });
  const signature = concat(Uint8Array.of(31 + recovered[0]!), recovered.slice(1));
  return { address, signature: Buffer.from(signature).toString("base64") };
}

describe("signed message verifier", () => {
  // AUD-036-FUN007: the recovered address is the signing key's, not the one it was checked against.
  it("names the address of the key a compact signature recovers, not the address checked", async () => {
    const key = (n: number) => Uint8Array.from({ length: 32 }, (_, i) => (i === 31 ? n : 0));
    const address = (n: number) =>
      encodeBase58Check(concat(Uint8Array.of(0x00), hash160(secp256k1.getPublicKey(key(n), true))));
    const message = "Public compact signature of key 1";
    const { signature } = signCompactP2pkhMessage(
      key(1),
      address(1),
      message,
      "bitcoin",
      "mainnet",
    );
    const wrong = await verifySignedMessage(address(2), message, signature, "bitcoin", "mainnet");
    expect(wrong.valid).toBe(false);
    expect(wrong.recoveredAddress).toBe(address(1));
    const right = await verifySignedMessage(address(1), message, signature, "bitcoin", "mainnet");
    expect(right).toMatchObject({ valid: true, recoveredAddress: address(1) });
  });

  it("uses Bitcoin testnet P2PKH prefixes for compact regtest proofs", async () => {
    const privateKey = new Uint8Array(32);
    privateKey[31] = 1;
    const address = encodeBase58Check(
      concat(Uint8Array.of(0x6f), hash160(secp256k1.getPublicKey(privateKey, true))),
    );
    const message = "Public regtest compact signature regression";
    const { signature } = signCompactP2pkhMessage(
      privateKey,
      address,
      message,
      "bitcoin",
      "testnet",
    );
    const verified = await verifySignedMessage(address, message, signature, "bitcoin", "regtest");
    expect(verified.valid).toBe(true);
    // The public key of private key 1 is the generator G, compressed (secp256k1, SEC 2).
    expect(verified.recoveredPublicKey).toBe(
      "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
    );
    expect(
      (await verifySignedMessage(address, `${message}!`, signature, "bitcoin", "regtest")).valid,
    ).toBe(false);
    expect(
      (await verifySignedMessage(address, message, signature, "bitcoin", "mainnet")).valid,
    ).toBe(false);
  });
  it("names the compact format as not accepted for P2SH and SegWit addresses", async () => {
    const privateKey = new Uint8Array(32);
    privateKey[31] = 1;
    const keyHash = hash160(secp256k1.getPublicKey(privateKey, true));
    const p2pkh = encodeBase58Check(concat(Uint8Array.of(0x00), keyHash));
    const message = "Public compact signature on another address type";
    const { signature } = signCompactP2pkhMessage(privateKey, p2pkh, message, "bitcoin", "mainnet");
    const bytes = Buffer.from(signature, "base64");
    // BIP137's typed P2WPKH header: 39 plus the recovery id of Core's compressed header 31.
    const typed = Buffer.from(bytes);
    typed[0] = 39 + (bytes[0]! - 31);
    const p2sh = encodeBase58Check(concat(Uint8Array.of(0x05), keyHash));
    for (const address of ["bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4", p2sh])
      for (const candidate of [signature, typed.toString("base64")])
        await expect(
          verifySignedMessage(address, message, candidate, "bitcoin", "mainnet"),
        ).rejects.toThrow(/^Compact signature format not accepted for this address type/u);
    expect((await verifySignedMessage(p2pkh, message, signature, "bitcoin", "mainnet")).valid).toBe(
      true,
    );
  });

  it("verifies official BIP-322 simple and full vectors", async () => {
    const simple = await verifySignedMessage(
      "bc1q9vza2e8x573nczrlzms0wvx3gsqjx7vavgkx0l",
      "Hello World",
      "smpAkcwRAIgZRfIY3p7/DoVTty6YZbWS71bc5Vct9p9Fia83eRmw2QCICK/ENGfwLtptFluMGs2KsqoNSk89pO7F29zJLUx9a/sASECx/EgAxlkQpQ9hYjgGu6EBCPMVPwVIVJqO4XCsMvViHI=",
      "bitcoin",
      "mainnet",
    );
    expect(simple).toMatchObject({ valid: true, format: "BIP-322 simple" });

    const full = await verifySignedMessage(
      "13vU5PUSuArDXJdCWZvUFEbgJ2wcmtSJWn",
      "MOISC5NCQ42ADH2SUXLELUJOWH",
      "fulAgAAAAGn3Z6t/gsHNyHdgZTOVro0Hej+qbd/ilU1ACalKoHX3gAAAABqRzBEAiB+8t/tm8Jm6zYv9JGZZVlAUjmqg7ZglIA39U+bim8EKQIgDv3E5cHOagN+xYgN3ZQjTYlAJp/WyslwJWuFP1TmM3IBIQJcPK2h9SY+Ki1oussvHnMdFAhJgsYBFPl+rNcMv9P1ROAHAAABAAAAAAAAAAABauAHAAA=",
      "bitcoin",
      "mainnet",
    );
    expect(full).toMatchObject({ valid: true, format: "BIP-322 full" });
  });

  it("verifies Dash Core compact P2PKH messages without exposing a signer", async () => {
    const message = "Dash verifier fixture";
    const fixture = dashFixture(message);
    const result = await verifySignedMessage(
      fixture.address,
      message,
      fixture.signature,
      "dash",
      "mainnet",
    );
    expect(result).toMatchObject({
      valid: true,
      format: "Dash Core compact P2PKH · compressed key",
      recoveredAddress: fixture.address,
    });
  });

  it.each([
    [
      "text that is no signature",
      "13vU5PUSuArDXJdCWZvUFEbgJ2wcmtSJWn",
      "not a signature",
      "The signature is not a BIP-322 signature.",
    ],
    [
      "BIP-322's simple vector for a P2PKH address",
      "13vU5PUSuArDXJdCWZvUFEbgJ2wcmtSJWn",
      "smpAkcwRAIgZRfIY3p7/DoVTty6YZbWS71bc5Vct9p9Fia83eRmw2QCICK/ENGfwLtptFluMGs2KsqoNSk89pO7F29zJLUx9a/sASECx/EgAxlkQpQ9hYjgGu6EBCPMVPwVIVJqO4XCsMvViHI=",
      "A BIP-322 simple signature proves only native SegWit addresses; this address needs a full one.",
    ],
  ])("refuses %s with the library's text", async (_name, address, signature, text) => {
    await expect(
      verifySignedMessage(address, "Hello World", signature, "bitcoin", "mainnet"),
    ).rejects.toThrow(text);
  });
});
