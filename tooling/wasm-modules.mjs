const FIRST_PARTY_MODULES = [
  Object.freeze({
    label: "Dash Orchard WASM",
    archiveDirectory: "dash",
    packageDirectory: "dash-shielded-wasm",
    stem: "dash_shielded_wasm",
    buildScript: "tooling/build-shielded-wasm.mjs",
  }),
  Object.freeze({
    label: "Codex32 WASM",
    archiveDirectory: "codex32",
    packageDirectory: "recovery-codex32-wasm",
    stem: "recovery_codex32_wasm",
    buildScript: "tooling/build-recovery-codex32-wasm.mjs",
  }),
  Object.freeze({
    label: "Gordian Envelope WASM",
    archiveDirectory: "envelope",
    packageDirectory: "recovery-envelope-wasm",
    stem: "recovery_envelope_wasm",
    buildScript: "tooling/build-recovery-envelope-wasm.mjs",
  }),
  Object.freeze({
    label: "Zcash Orchard WASM",
    archiveDirectory: "zcash-orchard",
    packageDirectory: "zcash-orchard-wasm",
    stem: "zcash_orchard_wasm",
    buildScript: "tooling/build-zcash-orchard-wasm.mjs",
  }),
];

/** The fuzz crates of the repository (RUST-18), each with its own lockfile. */
const FUZZ_CRATES = Object.freeze(
  [
    {
      label: "Zcash Orchard receiver fuzz targets",
      directory: "packages/zcash-orchard-wasm/fuzz",
      targets: ["receivers"],
    },
    {
      label: "Dash Orchard page fuzz targets",
      directory: "packages/dash-shielded-wasm/fuzz",
      targets: ["scan_page"],
    },
    {
      label: "Codex32 fuzz targets",
      directory: "packages/recovery-codex32-wasm/fuzz",
      targets: ["decode", "interpolate"],
    },
    {
      label: "Gordian Envelope fuzz targets",
      directory: "packages/recovery-envelope-wasm/fuzz",
      targets: ["open"],
    },
    {
      label: "Executable request fuzz targets",
      directory: "apps/key-derivation/launcher/fuzz",
      targets: ["request_head"],
    },
  ].map(({ label, directory, targets }) =>
    Object.freeze({
      label,
      manifestPath: `${directory}/Cargo.toml`,
      lockPath: `${directory}/Cargo.lock`,
      fuzzDirectory: directory,
      targets: Object.freeze(targets),
    }),
  ),
);

/** Catalog roles distinguish locally built WASM from native crates and vendored MHFE. */
export class WasmModuleCatalog {
  #modules;
  #native;

  constructor(modules = FIRST_PARTY_MODULES) {
    this.#modules = Object.freeze(
      modules.map((module) =>
        Object.freeze({
          ...module,
          manifestPath: `packages/${module.packageDirectory}/rust/Cargo.toml`,
          lockPath: `packages/${module.packageDirectory}/rust/Cargo.lock`,
          generatedDirectory: `packages/${module.packageDirectory}/generated`,
          generatedFiles: Object.freeze([
            `${module.stem}.d.ts`,
            `${module.stem}.js`,
            `${module.stem}_bg.wasm`,
            `${module.stem}_bg.wasm.d.ts`,
          ]),
          wasmPath: `packages/${module.packageDirectory}/generated/${module.stem}_bg.wasm`,
          offlineDeclarations: module.archiveDirectory !== "dash",
        }),
      ),
    );
    this.#native = Object.freeze([
      ...this.#modules.map(({ label, manifestPath, lockPath }) =>
        Object.freeze({ label, manifestPath, lockPath }),
      ),
      Object.freeze({
        label: "Executable Key Derivation Tool",
        manifestPath: "apps/key-derivation/launcher/Cargo.toml",
        lockPath: "apps/key-derivation/launcher/Cargo.lock",
      }),
    ]);
  }

  firstParty() {
    return this.#modules;
  }
  nativeCrates() {
    return this.#native;
  }
  /** The fuzz crates: their own workspaces and lockfiles, built with the nightly cargo-fuzz needs. */
  fuzzCrates() {
    return FUZZ_CRATES;
  }
  /**
   * Every crate with a Cargo lockfile, the fuzz crates' included: what the provenance, RustSec and
   * fetch checks read, so that no lockfile escapes them (AUD-035-BLD007).
   */
  lockedCrates() {
    return [...this.#native, ...FUZZ_CRATES];
  }
}

export const WASM_CATALOG = new WasmModuleCatalog();
export const WASM_MODULES = WASM_CATALOG.firstParty();
