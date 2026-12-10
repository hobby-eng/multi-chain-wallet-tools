import { describe, expect, it } from "vitest";
import { runPublicInputGuardSelfTest } from "../src/public-input-guard-self-test.js";

describe("the public-input guard self-test", () => {
  it("passes: secrets refused, public values accepted", () => {
    expect(runPublicInputGuardSelfTest()).toEqual([
      "Public-input guard refuses phrases, WIF, extended private keys, Ed25519 secret keys, DER private keys, secret seeds and codex32 records",
      "Public-input guard refuses a key wrapped over lines of hex",
      "Public-input guard refuses a WIF, an extended private key or a keypair wrapped over lines of base58",
      "Public-input guard refuses BIP38 keys and spending keys with a known prefix",
      "Public-input guard refuses key files, secret-key prefixes that end in _sk or _xsk, and extended Ed25519 private keys in hex",
    ]);
  });
});
