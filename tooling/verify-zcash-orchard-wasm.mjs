// The Zcash Orchard WebAssembly as the Deriver's worker runs it, the runtime check of its
// wasm32-unknown-unknown build (RUST-16): its offline declarations, its size, the lock it is built
// from, and its three exports against published values, with their refusals and the wiping of the
// seed buffer. Public test data only.
//
//   node tooling/verify-zcash-orchard-wasm.mjs
//
// The build script calls assertZcashOrchardLock before it compiles.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { assertNoBuilderPaths } from "./builder-paths.mjs";
import { isMainScript } from "./run-script.mjs";
import { assertOfflineWasmDeclarations } from "./verify-wasm-producers.mjs";
import { WASM_MODULES } from "./wasm-modules.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const MODULE = WASM_MODULES.find(
  ({ packageDirectory }) => packageDirectory === "zcash-orchard-wasm",
);

/**
 * The most bytes the module may have, 320 KiB: room for orchard's keys and addresses, while the
 * proving circuit, whose halo2 adds megabytes, or another feature drift goes over it.
 */
export const MAX_ZCASH_ORCHARD_WASM_BYTES = 327_680;

const CRATES_IO = "registry+https://github.com/rust-lang/crates.io-index";
/** The crates the module is reviewed at, each with the SHA-256 of its crates.io archive. */
const PINNED_CRATES = [
  {
    name: "orchard",
    version: "0.16.0",
    checksum: "4ae7ceb7b5387bd76cf3c0712f57708795c925cecf097036cedb60b5c3706e8f",
  },
  {
    name: "zip32",
    version: "0.3.0",
    checksum: "601ab4bc5f8312fa39f5411e07eb66b538687064c6e936b34eaa78f1e99ebe4d",
  },
];
/**
 * Crates the module must not link: the system's randomness, which no key here needs, and the
 * proving circuit (halo2) with the tracing it brings.
 */
const FORBIDDEN_CRATES = ["getrandom", "halo2_proofs", "halo2_gadgets", "tracing"];

/** How many package entries of `lock` are named `name`. */
function lockEntries(lock, name) {
  return lock.match(new RegExp(`^name = "${name}"$`, "gmu"))?.length ?? 0;
}

/**
 * Refuses a Cargo.lock of the module that holds a forbidden crate, or that does not pin orchard
 * and zip32 once each, from crates.io with their reviewed checksums.
 */
export function assertZcashOrchardLock(
  lock = readFileSync(resolve(root, MODULE.lockPath), "utf8"),
) {
  for (const name of FORBIDDEN_CRATES)
    if (lockEntries(lock, name) > 0)
      throw new Error(
        `The Zcash Orchard Cargo.lock holds ${name}, which the module must not link.`,
      );
  for (const { name, version, checksum } of PINNED_CRATES) {
    const entry = `[[package]]\nname = "${name}"\nversion = "${version}"\nsource = "${CRATES_IO}"\nchecksum = "${checksum}"\n`;
    if (lockEntries(lock, name) !== 1 || !lock.includes(entry))
      throw new Error(
        `The Zcash Orchard Cargo.lock does not pin ${name} ${version} from crates.io with its reviewed checksum.`,
      );
  }
}

/** The seed of zcash-test-vectors' generators: bytes(range(32)). */
const vectorSeed = () => Uint8Array.from({ length: 32 }, (_, index) => index);
/**
 * zcash-android-wallet-sdk @1aaf2c4cca83a8a64cf3b8ccb714437e0155b4c8, TransparentTest.kt: the BIP39
 * seed of its test phrase, and the Orchard receiver of the unified address (`uAddr`) it asserts for
 * account 0, at diversifier index 1.
 */
const ANDROID = {
  seed: "6ef5f84def6f4b9d38f466586a8380a38593bd47c8cda77f091856176da47f26b5bd1c8d097486e5635df5a66e820d28e1d73346f499801c86228d43f390304f",
  receiver:
    "dc17d8d56665a0744ee69f5a116167b4f117962b1c558c0cd40bb462296184539e230bda9fa9161e565eb7",
};
/**
 * The Android d with the pk_d of account 9's receiver at j = 0 of unified_address.json: a Pallas
 * point, but not the Android account's for that d.
 */
const FORGED =
  "dc17d8d56665a0744ee69f4eab448adbb5a8c0f4d386eeff337e88e6915f6c3ec1b6ea835a88d56612d2bd";
/** The Android d with a pk_d of 0xff × 32, which is no canonical Pallas point. */
const INVALID = `dc17d8d56665a0744ee69f${"ff".repeat(32)}`;
// The byte layouts of the module: deliberate copy of rust/src/lib.rs; the known answers below read
// the module's output at these offsets, so a drift fails them.
/** The Orchard FVK item ak ‖ nk ‖ rivk, which leads an account's layout. */
export const FVK_BYTES = 96;
/** The external IVK item dk ‖ ivk, after the FVK item. */
export const IVK_BYTES = 64;
/** A raw receiver d ‖ pk_d. */
export const RECEIVER_BYTES = 43;
/** An ownership record: the status, then j in 11 little-endian bytes. */
export const OWNED_RECORD_BYTES = 12;
/** The two key items, which lead an account's receivers. */
const KEY_ITEMS_BYTES = FVK_BYTES + IVK_BYTES;
/** The receivers of the timed requests: as many as a request of the page asks for at most. */
const TIMED_RECEIVERS = 50;

const bytes = (hex) => Uint8Array.from(Buffer.from(hex, "hex"));
const hex = (value) => Buffer.from(value).toString("hex");

/** The rows of a vector file of test/fixtures/zcash-test-vectors, each by its column names. */
function vectors(file) {
  const [, header, ...rows] = JSON.parse(
    readFileSync(resolve(root, "test/fixtures/zcash-test-vectors", file), "utf8"),
  );
  const columns = header[0].split(", ");
  return rows.map((row) => Object.fromEntries(columns.map((name, index) => [name, row[index]])));
}

/**
 * The result of `call` on a copy of `seed`, which must be zero afterwards, whether the call
 * returned or threw.
 */
function withSeed(seed, call) {
  const copy = seed.slice();
  try {
    return call(copy);
  } finally {
    assert.ok(
      copy.every((byte) => byte === 0),
      "The Zcash Orchard WASM did not zero its seed buffer.",
    );
  }
}

/** Checks that `call` throws the stable code `code`, as the module throws its refusals. */
function refuses(call, code) {
  assert.throws(call, (thrown) => thrown === code, `Expected the refusal ${code}.`);
}

/** Account 17's receiver at j = 0, account 9's key items, and the Android SDK's receiver. */
function knownAnswers(wasm) {
  const receiver = vectors("unified_address.json").find(
    (row) => row.account === 17 && row.diversifier_index === 0,
  ).orchard_raw_addr;
  const layout = withSeed(vectorSeed(), (seed) => wasm.orchard_account(seed, 17, 0, 1));
  assert.equal(hex(layout.subarray(KEY_ITEMS_BYTES)), receiver);
  const nine = withSeed(vectorSeed(), (seed) => wasm.orchard_account(seed, 9, 0, 1));
  const item = (file, column) => vectors(file).find((row) => row.account === 9)[column];
  assert.equal(
    hex(nine.subarray(0, FVK_BYTES)),
    item("unified_full_viewing_keys.json", "orchard_fvk_bytes"),
  );
  assert.equal(
    hex(nine.subarray(FVK_BYTES, KEY_ITEMS_BYTES)),
    item("unified_incoming_viewing_keys.json", "orchard_ivk_bytes"),
  );
  const android = withSeed(bytes(ANDROID.seed), (seed) => wasm.orchard_account(seed, 0, 1, 1));
  assert.equal(hex(android.subarray(KEY_ITEMS_BYTES)), ANDROID.receiver);
}

/** The owner's index, a forged receiver and an invalid one; the validity of receivers. */
function ownership(wasm) {
  const receivers = bytes(ANDROID.receiver + FORGED + INVALID);
  const owned = withSeed(bytes(ANDROID.seed), (seed) =>
    wasm.orchard_owned_indexes(seed, 0, receivers),
  );
  const zeros = (count) => "00".repeat(count);
  assert.equal(hex(owned), `0101${zeros(10)}${zeros(12)}02${zeros(11)}`);
  assert.deepEqual([...wasm.orchard_receiver_checks(bytes(ANDROID.receiver + INVALID))], [1, 0]);
}

/**
 * Each refusal by its code, with the seed buffer zero after it. The bounds of a request are those
 * of the page; verify-zcash-orchard-wasm.test.mjs checks them there.
 */
function refusals(wasm) {
  const account =
    (seed, ...request) =>
    () =>
      withSeed(seed, (copy) => wasm.orchard_account(copy, ...request));
  refuses(account(new Uint8Array(31).fill(0x42), 0, 0, 1), "zcash.orchard.seed");
  refuses(account(new Uint8Array(253).fill(0x42), 0, 0, 1), "zcash.orchard.seed");
  refuses(account(vectorSeed(), 2 ** 31, 0, 1), "zcash.orchard.account");
  refuses(account(vectorSeed(), 0, 0, 0), "zcash.orchard.count");
  refuses(account(vectorSeed(), 0, 2 ** 32 - 1, 2), "zcash.orchard.range");
  const owned = (receivers) => () =>
    withSeed(vectorSeed(), (seed) => wasm.orchard_owned_indexes(seed, 0, receivers));
  refuses(owned(new Uint8Array(RECEIVER_BYTES - 1)), "zcash.orchard.receivers");
  refuses(owned(new Uint8Array(0)), "zcash.orchard.receivers");
  for (const length of [0, RECEIVER_BYTES - 1, RECEIVER_BYTES + 1])
    refuses(() => wasm.orchard_receiver_checks(new Uint8Array(length)), "zcash.orchard.receivers");
  // The identity, pk_d = 0 × 32, is no receiver either.
  assert.deepEqual([...wasm.orchard_receiver_checks(new Uint8Array(2 * RECEIVER_BYTES))], [0, 0]);
}

/** The time of an account with a request's most receivers, and of their ownership, informational. */
function timings(wasm) {
  const started = performance.now();
  const layout = withSeed(vectorSeed(), (seed) =>
    wasm.orchard_account(seed, 0, 0, TIMED_RECEIVERS),
  );
  const derived = performance.now();
  const owned = withSeed(vectorSeed(), (seed) =>
    wasm.orchard_owned_indexes(seed, 0, layout.subarray(KEY_ITEMS_BYTES)),
  );
  const checked = performance.now();
  const statuses = Array.from(
    { length: TIMED_RECEIVERS },
    (_, row) => owned[row * OWNED_RECORD_BYTES],
  );
  assert.ok(
    statuses.every((status) => status === 1),
    "An account's own receivers are its own.",
  );
  return { derivation: derived - started, ownership: checked - derived };
}

if (isMainScript(import.meta.url)) {
  assertZcashOrchardLock();
  const generated = resolve(root, MODULE.generatedDirectory);
  const declarations = readFileSync(resolve(generated, `${MODULE.stem}.d.ts`), "utf8");
  const gluePath = resolve(generated, `${MODULE.stem}.js`);
  assertOfflineWasmDeclarations(readFileSync(gluePath, "utf8"), declarations, MODULE.label);
  assert.deepEqual(
    [...declarations.matchAll(/^export function (\w+)/gmu)].map(([, name]) => name).sort(),
    ["initSync", "orchard_account", "orchard_owned_indexes", "orchard_receiver_checks"],
  );
  assert.doesNotMatch(declarations, /\bfetch\b/u);
  const wasmBytes = readFileSync(resolve(root, MODULE.wasmPath));
  assertNoBuilderPaths(wasmBytes, MODULE.wasmPath);
  if (wasmBytes.length > MAX_ZCASH_ORCHARD_WASM_BYTES)
    throw new Error(
      `${MODULE.wasmPath} has ${wasmBytes.length} bytes, over its budget of ${MAX_ZCASH_ORCHARD_WASM_BYTES}.`,
    );
  const wasm = await import(pathToFileURL(gluePath).href);
  const started = performance.now();
  wasm.initSync({ module: wasmBytes });
  const instantiation = performance.now() - started;
  knownAnswers(wasm);
  ownership(wasm);
  refusals(wasm);
  const { derivation, ownership: owned } = timings(wasm);
  const ms = (value) => `${value.toFixed(1)} ms`;
  console.log(
    `Verified the Zcash Orchard WASM (${wasmBytes.length} of ${MAX_ZCASH_ORCHARD_WASM_BYTES} bytes): lock, offline declarations, published receivers and key items, ownership, refusals and seed wiping. Instantiation ${ms(instantiation)}; an account with ${TIMED_RECEIVERS} receivers ${ms(derivation)}; the ownership of ${TIMED_RECEIVERS} receivers ${ms(owned)}.`,
  );
}
