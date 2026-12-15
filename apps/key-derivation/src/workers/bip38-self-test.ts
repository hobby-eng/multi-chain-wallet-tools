// The BIP38 known answers of the build's coins, for the full self-test: BIP38's test key with the
// passphrase of its second compressed vector, encrypted for each coin with the encrypter that the
// build composed. scrypt makes each check take a noticeable moment, so they run in the full
// self-test only.
import type { CryptoSelfTestReport } from "@ckd/self-test-types";
import { hexToBytes } from "@ckd/core/crypto.js";
import { expectEqual, now } from "../../../../packages/verification/src/helpers.js";
import type { Bip38Encrypter } from "./bip38-encrypter.js";
import type { FeatureFunctions } from "./worker-runtime.js";

/** BIP38's test key and passphrase of the second compressed vector. */
const TEST_KEY = "09c2686880095b1a4c249ee3ac4eea8a014f11e6f986d0b5025ac1f39afbd9ae";
const PASSPHRASE = "Satoshi";

/** The full self-test of the coins of `encrypter`, run through the build's composed encrypter. */
export function bip38FullSelfTest(encrypter: Bip38Encrypter) {
  return async (features: FeatureFunctions): Promise<CryptoSelfTestReport> => {
    const started = now();
    const encrypt = features.encryptDerivedP2pkhKey;
    if (encrypt === undefined)
      throw new Error("Self-test failed: BIP38 encryption is not composed into this build.");
    const checks: string[] = [];
    for (const [adapterId, { coin, knownAnswer }] of encrypter.coins) {
      const key = hexToBytes(TEST_KEY);
      try {
        const { encryptedKey } = await encrypt(key, adapterId, "mainnet", PASSPHRASE);
        expectEqual(`BIP38 ${coin}`, encryptedKey, knownAnswer);
      } finally {
        key.fill(0);
      }
      checks.push(`BIP38 ${coin} encryption vector`);
    }
    return { passed: true, checks, durationMs: Math.round(now() - started) };
  };
}
