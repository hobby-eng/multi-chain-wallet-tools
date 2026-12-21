// The fuzz catalog: no input of the canonical WASM build, so a target added here leaves
// tooling/wasm-canonical-manifest.json as it is. tooling/wasm-modules.mjs serves it with the other
// crates (WASM_CATALOG.fuzzCrates(), lockedCrates()); tooling/fuzz-rust.mjs runs every target and
// docs/audits/TARGETS.md lists them.

/** The fuzz crates of the repository (RUST-18), each a workspace with its own lockfile. */
export const FUZZ_CRATES = Object.freeze(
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
      targets: ["decode", "interpolate", "encode"],
    },
    {
      label: "Gordian Envelope fuzz targets",
      directory: "packages/recovery-envelope-wasm/fuzz",
      targets: ["open", "recipient"],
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
