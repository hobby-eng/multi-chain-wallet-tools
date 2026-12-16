// The RustSec advisories that the RustSec job (.github/workflows/audit.yml) ignores, per Cargo.lock.
// Each is recorded in SECURITY_AUDIT.md, section "Accepted RustSec advisories", with its reason and
// evidence; rustsec-accepted.test.mjs keeps that table and this list equal. Every other advisory,
// and each of these in another lockfile, still reaches the job. The RustSec job runs this before
// any npm dependency is installed, so it imports nothing.

const HEAPLESS_0_7 = Object.freeze([
  "RUSTSEC-2026-0574",
  "RUSTSEC-2026-0575",
  "RUSTSEC-2026-0576",
  "RUSTSEC-2026-0577",
  "RUSTSEC-2026-0578",
  "RUSTSEC-2026-0579",
  "RUSTSEC-2026-0580",
  "RUSTSEC-2026-0581",
  "RUSTSEC-2026-0582",
]);
const ATOMIC_POLYFILL_UNMAINTAINED = "RUSTSEC-2023-0089";
const CURVE25519_AVX512 = "RUSTSEC-2026-0620";
const CHRONO_UNMAINTAINED = "RUSTSEC-2026-0543";
const PASTE_UNMAINTAINED = "RUSTSEC-2024-0436";

/** The accepted advisory IDs of each lockfile, by its path from the repository root. */
export const ACCEPTED_RUSTSEC = Object.freeze({
  // heapless 0.7.17 and atomic-polyfill 1.0.3: in the lock only, compiled by no build.
  "packages/dash-shielded-wasm/rust/Cargo.lock": Object.freeze([
    ...HEAPLESS_0_7,
    ATOMIC_POLYFILL_UNMAINTAINED,
  ]),
  // curve25519-dalek 4.1.3 (x86_64 AVX-512 only; the module is wasm32), chrono and paste.
  "packages/recovery-envelope-wasm/rust/Cargo.lock": Object.freeze([
    CURVE25519_AVX512,
    CHRONO_UNMAINTAINED,
    PASTE_UNMAINTAINED,
  ]),
  // The fuzz crates of those two modules: the same crates, for the reasons of their own section.
  "packages/dash-shielded-wasm/fuzz/Cargo.lock": Object.freeze([
    ...HEAPLESS_0_7,
    ATOMIC_POLYFILL_UNMAINTAINED,
  ]),
  "packages/recovery-envelope-wasm/fuzz/Cargo.lock": Object.freeze([
    CURVE25519_AVX512,
    CHRONO_UNMAINTAINED,
    PASTE_UNMAINTAINED,
  ]),
});

/**
 * The matrix of the RustSec job: one entry per crate with a lockfile, fuzz crates included, and the
 * accepted advisories of that lockfile as the comma-separated `ignore` input of
 * actions-rust-lang/audit. Refuses an accepted lockfile that no crate has, so that a moved lock
 * cannot keep a stale list.
 */
export function rustsecMatrix(lockedCrates) {
  const lockPaths = new Set(lockedCrates.map(({ lockPath }) => lockPath));
  for (const lockPath of Object.keys(ACCEPTED_RUSTSEC))
    if (!lockPaths.has(lockPath))
      throw new Error(`Accepted RustSec advisories name a lockfile of no crate: ${lockPath}.`);
  return {
    include: lockedCrates.map(({ label, lockPath }) => ({
      crate: label,
      lockfile: lockPath,
      ignore: (ACCEPTED_RUSTSEC[lockPath] ?? []).join(","),
    })),
  };
}
