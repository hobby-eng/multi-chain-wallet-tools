import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_BATCH_SIZE } from "../packages/crypto-core/src/bip32-limits.ts";
import { MAX_MATCHER_TARGETS } from "../packages/wallet-recovery/src/matcher-targets.ts";
import {
  initSync,
  orchard_account,
  orchard_receiver_checks,
} from "../packages/zcash-orchard-wasm/generated/zcash_orchard_wasm.js";
import {
  assertZcashOrchardLock,
  FVK_BYTES,
  IVK_BYTES,
  RECEIVER_BYTES,
} from "./verify-zcash-orchard-wasm.mjs";

const LOCK = readFileSync(
  new URL("../packages/zcash-orchard-wasm/rust/Cargo.lock", import.meta.url),
  "utf8",
);
const CRATES_IO = "registry+https://github.com/rust-lang/crates.io-index";

/** The lock with one more package entry. */
function withPackage(name, version, source) {
  return `${LOCK}\n[[package]]\nname = "${name}"\nversion = "${version}"\nsource = "${source}"\n`;
}

describe("the lock guard of the Zcash Orchard WebAssembly", () => {
  it("accepts the committed lock", () => {
    expect(() => assertZcashOrchardLock(LOCK)).not.toThrow();
  });

  it("refuses the system's randomness and the proving circuit with its tracing", () => {
    for (const name of ["getrandom", "halo2_proofs", "halo2_gadgets", "tracing"])
      expect(() => assertZcashOrchardLock(withPackage(name, "1.0.0", CRATES_IO))).toThrow(
        `The Zcash Orchard Cargo.lock holds ${name}, which the module must not link.`,
      );
  });

  it("refuses another version or archive of orchard and zip32, and a second orchard", () => {
    for (const [reviewed, other] of [
      ['name = "orchard"\nversion = "0.16.0"', 'name = "orchard"\nversion = "0.16.1"'],
      ['checksum = "4ae7ceb7', 'checksum = "0ae7ceb7'],
      ['name = "zip32"\nversion = "0.3.0"', 'name = "zip32"\nversion = "0.3.1"'],
      ['checksum = "601ab4bc', 'checksum = "001ab4bc'],
    ]) {
      expect(LOCK).toContain(reviewed);
      expect(() => assertZcashOrchardLock(LOCK.replace(reviewed, other))).toThrow(
        /does not pin (?:orchard 0\.16\.0|zip32 0\.3\.0) from crates\.io/u,
      );
    }
    const fork = `git+https://github.com/dashpay/orchard.git?tag=dashified-0.14.1#${"0".repeat(40)}`;
    expect(() => assertZcashOrchardLock(withPackage("orchard", "0.14.0", fork))).toThrow(
      /does not pin orchard 0\.16\.0/u,
    );
  });
});

/** The value `call` throws: the module throws its refusals as their codes. */
function thrown(call) {
  try {
    call();
  } catch (value) {
    return value;
  }
  throw new Error("The call threw nothing.");
}

describe("the bounds of the Zcash Orchard WebAssembly", () => {
  // Its MAX_ROWS and MAX_RECEIVERS are deliberate copies of these two (rust/src/lib.rs).
  it("are the page's batch size and the Wallet Matcher's count of known addresses", () => {
    initSync({
      module: readFileSync(
        new URL(
          "../packages/zcash-orchard-wasm/generated/zcash_orchard_wasm_bg.wasm",
          import.meta.url,
        ),
      ),
    });
    const account = (count) => orchard_account(new Uint8Array(32), 0, 0, count);
    expect(account(MAX_BATCH_SIZE)).toHaveLength(
      FVK_BYTES + IVK_BYTES + RECEIVER_BYTES * MAX_BATCH_SIZE,
    );
    expect(thrown(() => account(MAX_BATCH_SIZE + 1))).toBe("zcash.orchard.count");
    const checks = (count) => orchard_receiver_checks(new Uint8Array(RECEIVER_BYTES * count));
    expect(checks(MAX_MATCHER_TARGETS)).toHaveLength(MAX_MATCHER_TARGETS);
    expect(thrown(() => checks(MAX_MATCHER_TARGETS + 1))).toBe("zcash.orchard.receivers");
  });
});
