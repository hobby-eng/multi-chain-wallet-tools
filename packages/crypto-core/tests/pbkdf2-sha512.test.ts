import { pbkdf2Sync } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { javascriptPbkdf2Sha512, webCryptoPbkdf2Sha512 } from "../src/pbkdf2-sha512.js";
import { bip39Seed } from "../src/bip39-wallet-check.js";

// Public inputs only: Trezor's first BIP39 vector, whose seed with "TREZOR" is published.
const ABOUT = `${"abandon ".repeat(11)}about`;
const ABOUT_SEED =
  "c55257c360c07c72029aebc1b53c05ed0362ada38ead3e3e9efa3708e53495531f09a6987599d18264c1e1c92f2cf141630c7a3c4ab7c81b2f001698e7463b04";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PBKDF2-HMAC-SHA512 by WebCrypto and by JavaScript", () => {
  it.each([
    [390, 1],
    [390, 64],
    [2048, 64],
  ])(
    "matches Node's PBKDF2 at %i iterations for %i bytes, by both engines",
    async (iterations, bytes) => {
      const password = new TextEncoder().encode("public password");
      const salt = new TextEncoder().encode("TON seed version");
      const expected = pbkdf2Sync(password, salt, iterations, bytes, "sha512").toString("hex");
      for (const derive of [webCryptoPbkdf2Sha512, javascriptPbkdf2Sha512])
        expect(Buffer.from(await derive(password, salt, iterations, bytes)).toString("hex")).toBe(
          expected,
        );
      // The caller's bytes are left as they were.
      expect(new TextDecoder().decode(password)).toBe("public password");
    },
  );

  it.each(["resolves", "refuses"] as const)(
    "wipes its WebCrypto copies of the password and salt after WebCrypto %s (AUD-034-SEC004)",
    async (outcome) => {
      const handed: Uint8Array[] = [];
      // The browser's WebCrypto, passive: it keeps the buffers it is given and answers at once.
      vi.stubGlobal("crypto", {
        subtle: {
          importKey: async (_format: string, material: Uint8Array) => {
            handed.push(material);
            return {};
          },
          deriveBits: async (parameters: { salt: Uint8Array }) => {
            handed.push(parameters.salt);
            if (outcome === "refuses") throw new Error("Passive WebCrypto refusal");
            return Uint8Array.of(1, 2, 3, 4).buffer;
          },
        },
      });
      const password = new TextEncoder().encode("public password");
      const salt = new TextEncoder().encode("mnemonicTREZOR");
      const derived = webCryptoPbkdf2Sha512(password, salt, 2048, 4);
      if (outcome === "refuses") await expect(derived).rejects.toThrow("Passive WebCrypto refusal");
      else expect(Array.from(await derived)).toEqual([1, 2, 3, 4]);
      expect(handed.map((bytes) => Array.from(bytes))).toEqual([
        Array.from({ length: 15 }, () => 0),
        Array.from({ length: 14 }, () => 0),
      ]);
      // Only the adapter's copies are wiped; the caller's bytes are left as they were.
      expect(new TextDecoder().decode(password)).toBe("public password");
      expect(new TextDecoder().decode(salt)).toBe("mnemonicTREZOR");
    },
  );

  it("gives Trezor's published BIP39 seed by both engines", async () => {
    for (const derive of [webCryptoPbkdf2Sha512, javascriptPbkdf2Sha512])
      expect(Buffer.from(await bip39Seed(ABOUT, "TREZOR", derive)).toString("hex")).toBe(
        ABOUT_SEED,
      );
  });
});
