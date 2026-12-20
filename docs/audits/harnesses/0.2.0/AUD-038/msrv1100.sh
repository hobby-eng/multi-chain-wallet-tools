#!/usr/bin/env bash
# Scratch: AUD-038 check of each crate on its declared rust-version (cargo check, all targets).
export CARGO_HOME=/home/user/Documents/bip_tools/workingspace/cargo
export RUSTUP_HOME=/home/user/Documents/bip_tools/workingspace/rustup
export PATH=/home/user/Documents/bip_tools/workingspace/cargo/bin:/home/user/.local/bin:$PATH
cd /home/user/Documents/bip_tools/multi-chain-wallet-tools || exit 1
status=0
for manifest in packages/dash-shielded-wasm/rust/Cargo.toml packages/recovery-codex32-wasm/rust/Cargo.toml packages/recovery-envelope-wasm/rust/Cargo.toml packages/zcash-orchard-wasm/rust/Cargo.toml; do
  echo "== $manifest (rustc 1.100.0)"
  cargo +1.100.0 check --locked --all-targets --manifest-path "$manifest" || status=1
done
echo "== apps/key-derivation/launcher/Cargo.toml (rustc 1.100.1)"
cargo +1.100.1 check --locked --all-targets --manifest-path apps/key-derivation/launcher/Cargo.toml || status=1
exit $status
