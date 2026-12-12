#!/usr/bin/env bash
# Prepares a Claude Code cloud session (Ubuntu 24.04, root) for this repository with the same
# pinned toolchains as the main machine (AGENTS.md, Toolchains): Node.js from .node-version,
# pnpm from package.json through Corepack, Rust and wasm-bindgen from tooling/toolchain-pins.json,
# the Playwright browsers of the pinned Playwright, Docker, and the sibling repositories that
# tooling and audits read next to this one. Each step is skipped when its result is already there,
# so the script can run again. It installs into ../workingspace, as on the main machine, where
# tooling/rust-toolchain.mjs looks for Cargo first.
#
# Usage: bash tooling/cloud-setup.sh
# Sibling branches: CLOUD_BRANCHES="mhfe=aud023-remediation mnemocode=main" (default: main).
# A step that the network or the sandbox refuses is reported at the end, and the exit status is 1;
# each installer download has a deadline, and Git gives up on a transfer that stays slower than
# 1000 bytes a second for a minute, so a stalled one is refused too. A refused Corepack stops the
# setup before anything runs pnpm.
#
# Each installer it downloads (Node.js, rustup-init, Corepack) is checked against a pinned hash
# before it runs: Node.js and rustup-init against the SHA-256 pins of Dockerfile.reproducible, which
# the canonical build checks too, and Corepack against the SHA-512 integrity pinned below. Corepack
# in turn checks pnpm's npm package against the SHA-512 that package.json's packageManager pins.
# That package fetches pnpm's program (@pnpm/exe.linux-x64) on first use and checks it only against
# the npm registry's signature, with the npm key it carries, from whichever registry, and only while
# COREPACK_INTEGRITY_KEYS, which can replace that key or turn the check off, is unset: the setup
# unsets it, and COREPACK_NPM_REGISTRY with it, before pnpm first runs, and
# tooling/cloud-session-start.sh unsets both for the session's own commands. package.json's
# pnpmExecutableSha512 pins the program for the canonical container, not here. Playwright downloads
# its browser archives over HTTPS without a hash check, and rustup checks each toolchain against its
# channel manifest.
#
# TOOL-02 exception: no `set -e`, since the script runs every step and reports the refused ones at
# the end.
set -uo pipefail

repository="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
parent="$(dirname -- "$repository")"
tools="$parent/workingspace"
node_version="$(tr -d '[:space:]' < "$repository/.node-version")"
rust_version="$(sed -n 's/.*"rust": *"\([^"]*\)".*/\1/p' "$repository/tooling/toolchain-pins.json")"
bindgen_version="$(sed -n 's/.*"wasmBindgen": *"\([^"]*\)".*/\1/p' "$repository/tooling/toolchain-pins.json")"
dockerfile_arg() { sed -n "s/^ARG $1=//p" "$repository/Dockerfile.reproducible"; }
node_archive_sha256="$(dockerfile_arg NODE_ARCHIVE_SHA256)"
rustup_version="$(dockerfile_arg RUSTUP_VERSION)"
rustup_init_sha256="$(dockerfile_arg RUSTUP_INIT_SHA256)"
# The SHA-256 of bin/node in the archive above (node-v<version>-linux-x64.tar.xz), which the npm
# registry's node-linux-x64 package repackages; tooling/verify-reproducible-container.mjs keeps
# its version equal to .node-version.
node_binary="26.15.0 8d6c23efd53826dd23137d83c44b504c0909357067947bfc3245513ad42027c6"
# Corepack from the npm registry: this version's tarball, kept only with this SHA-512 integrity (the
# registry's dist.integrity, as `npm view corepack@<version> dist.integrity` prints it).
corepack_version="0.37.0"
corepack_integrity="sha512-UUwGVbTx7z3torUdJiXulXyhbU5T1KCpXamE5ol0COoO17+brpf26jy5ehZvG0Lo4tj2KRI1/c7oQkhYGWrTiw=="
corepack_tarball_url="https://registry.npmjs.org/corepack/-/corepack-$corepack_version.tgz"
# The deadlines of a download: to connect, and in all. The largest, Node.js, is about 30 MB.
connect_seconds=30
download_seconds=900
# Git's network commands give up on a transfer slower than 1000 bytes a second for 60 seconds.
git_deadline=(-c http.lowSpeedLimit=1000 -c http.lowSpeedTime=60)
failed=()

step() { printf '\n=== %s (%s)\n' "$1" "$(date -u +%H:%M:%SZ)"; }
fail() { echo "FAILED: $1"; failed+=("$1"); }

# Downloads the URL $1 to the file $3 and keeps it only if its SHA-256 is $2 (hex); with $4=512,
# only if its SHA-512 is $2. A download that fails, stalls past its deadline or is cut off leaves no
# file behind.
verified_download() {
  local bits="${4:-256}"
  case "$bits" in 256 | 512) ;; *) return 1 ;; esac
  if ! curl --fail --silent --show-error --location --connect-timeout "$connect_seconds" \
    --max-time "$download_seconds" "$1" -o "$3"; then
    rm -f -- "$3"
    return 1
  fi
  if ! echo "$2  $3" | "sha${bits}sum" --check --strict --status; then
    echo "The download of $1 does not have its pinned SHA-$bits." >&2
    rm -f -- "$3"
    return 1
  fi
}

# The hex digest of the npm integrity $1 ("sha512-<base64>"); fails for any other form.
integrity_hex() {
  local hex
  [[ $1 =~ ^sha512-[A-Za-z0-9+/]{86}==$ ]] || return 1
  hex="$(printf '%s' "${1#sha512-}" | base64 --decode | od -An -v -tx1 | tr -d ' \n')"
  [ "${#hex}" = 128 ] && echo "$hex"
}

# The pinned Corepack: its npm tarball, checked against the pinned SHA-512 integrity before npm
# installs it, without running package scripts.
install_corepack() {
  local hex work status
  if ! hex="$(integrity_hex "$corepack_integrity")"; then
    echo "The pinned Corepack integrity is not a SHA-512 integrity." >&2
    return 1
  fi
  work="$(mktemp -d)"
  verified_download "$corepack_tarball_url" "$hex" "$work/corepack-$corepack_version.tgz" 512 \
    && npm install --global --prefix "$tools/node" --ignore-scripts --no-audit --no-fund --silent \
      "$work/corepack-$corepack_version.tgz"
  status=$?
  rm -rf -- "$work"
  return "$status"
}

# Installs bin/node, and nothing else, of the npm package $1, only if it is byte for byte the
# official binary of the pinned version.
install_npm_node() {
  local unpacked binary_version binary_sha256
  read -r binary_version binary_sha256 <<< "$node_binary"
  if [ "$binary_version" != "$node_version" ]; then
    echo "The pinned Node.js binary is version $binary_version, not $node_version." >&2
    return 1
  fi
  unpacked="$(mktemp -d)"
  tar -xzf "$1" -C "$unpacked" --strip-components=1 \
    && [ -f "$unpacked/bin/node" ] && [ ! -L "$unpacked/bin/node" ] \
    && echo "$binary_sha256  $unpacked/bin/node" | sha256sum --check --strict --status
  local verified=$?
  if [ "$verified" = 0 ]; then
    rm -rf "$tools/node" && mkdir -p "$tools/node/bin"
    cp "$unpacked/bin/node" "$tools/node/bin/node"
  else
    echo "The npm package's bin/node is not the official Node.js $node_version binary." >&2
  fi
  rm -rf "$unpacked"
  return "$verified"
}

# nodejs.org's archive, checked against the pinned SHA-256; the npm registry's node-linux-x64
# package otherwise, checked against the pinned SHA-256 of the binary inside that archive.
install_node() {
  local archive="node-v$node_version-linux-x64.tar.xz" work
  work="$(mktemp -d)"
  if verified_download "https://nodejs.org/dist/v$node_version/$archive" "$node_archive_sha256" \
    "$work/$archive"; then
    rm -rf "$tools/node" && mkdir -p "$tools/node"
    tar -xJf "$work/$archive" -C "$tools/node" --strip-components=1
  elif (cd "$work" && npm pack --silent "node-linux-x64@$node_version" >/dev/null); then
    install_npm_node "$work"/node-linux-x64-*.tgz
  fi
  rm -rf "$work"
}

# The pinned rustup-init, checked against its pinned SHA-256 before it runs.
install_rustup() {
  local init="$tools/rustup-init" status
  if [ "$(uname -m)" != x86_64 ]; then
    echo "rustup-init is pinned for x86_64 Linux only." >&2
    return 1
  fi
  verified_download \
    "https://static.rust-lang.org/rustup/archive/$rustup_version/x86_64-unknown-linux-gnu/rustup-init" \
    "$rustup_init_sha256" "$init" || return 1
  chmod 0755 "$init"
  "$init" -y --no-modify-path --profile minimal --default-toolchain "$rust_version"
  status=$?
  rm -f -- "$init"
  return "$status"
}

# pnpm through the pinned Corepack, and the locked dependencies. A Node.js without Corepack, or with
# another version of it, gets the pinned one. Without it the setup stops here: another Corepack, such
# as one an earlier setup installed unchecked, would run pnpm for every later step.
install_pnpm() {
  # For every later pnpm call too: the first one fetches pnpm's program and checks its signature.
  unset COREPACK_INTEGRITY_KEYS COREPACK_NPM_REGISTRY
  if [ "$("$tools/node/bin/corepack" --version 2>/dev/null)" != "$corepack_version" ]; then
    install_corepack || fail "Corepack $corepack_version"
  fi
  if [ "$("$tools/node/bin/corepack" --version 2>/dev/null)" != "$corepack_version" ]; then
    fail "pnpm, which runs only through Corepack $corepack_version"
    finish
  fi
  if "$tools/node/bin/corepack" enable --install-directory "$tools/node/bin" \
    && (cd "$repository" && pnpm --version && pnpm install --frozen-lockfile); then
    :
  else
    fail "pnpm install"
  fi
}

# Docker's daemon, unless one answers already. It runs without descriptor 9, the lock that
# tooling/cloud-session-start.sh hands this setup, which it would otherwise hold for as long as it
# runs, so that no later setup could start.
start_docker() {
  if ! docker info >/dev/null 2>&1; then
    (setsid dockerd >"$tools/dockerd.log" 2>&1 9>&- &)
    for _ in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 1; done
  fi
  docker info >/dev/null 2>&1
}

main() {
  mkdir -p "$tools"
  export CARGO_HOME="$tools/cargo" RUSTUP_HOME="$tools/rustup"
  export PATH="$tools/node/bin:$CARGO_HOME/bin:$PATH"

  step "Node.js $node_version"
  if [ "$("$tools/node/bin/node" --version 2>/dev/null)" != "v$node_version" ]; then
    install_node
    [ "$("$tools/node/bin/node" --version 2>/dev/null)" = "v$node_version" ] || fail "Node.js $node_version"
  fi

  step "pnpm through Corepack $corepack_version, locked dependencies"
  install_pnpm

  step "Rust $rust_version with the wasm32 target"
  if ! "$CARGO_HOME/bin/rustup" toolchain list 2>/dev/null | grep -q "^$rust_version"; then
    install_rustup || fail "rustup $rust_version"
  fi
  "$CARGO_HOME/bin/rustup" target add --toolchain "$rust_version" wasm32-unknown-unknown >/dev/null \
    || fail "wasm32 target"
  "$CARGO_HOME/bin/rustup" component add --toolchain "$rust_version" rustfmt clippy >/dev/null \
    || fail "rustfmt and clippy"

  step "wasm-bindgen $bindgen_version"
  if [ "$("$CARGO_HOME/bin/wasm-bindgen" --version 2>/dev/null)" != "wasm-bindgen $bindgen_version" ]; then
    RUSTUP_TOOLCHAIN="$rust_version" "$CARGO_HOME/bin/cargo" install --locked --quiet \
      wasm-bindgen-cli --version "$bindgen_version" || fail "wasm-bindgen $bindgen_version"
  fi

  step "Playwright browsers (Chromium, Firefox) with their system packages"
  (cd "$repository" && pnpm exec playwright install --with-deps chromium firefox) || fail "Playwright browsers"

  step "Docker"
  start_docker || fail "Docker daemon (see $tools/dockerd.log)"

  step "Sibling repositories"
  for name in dash-wallet-tools mnemocode mhfe mhfe_spec; do
    branch="main"
    # CLOUD_BRANCHES is split into its pairs on purpose.
    for pair in ${CLOUD_BRANCHES:-}; do [ "${pair%%=*}" = "$name" ] && branch="${pair#*=}"; done
    target="$parent/$name"
    if [ ! -d "$target/.git" ]; then
      git "${git_deadline[@]}" clone --quiet "https://github.com/hobby-eng/$name.git" "$target" \
        || { fail "clone $name"; continue; }
    fi
    git -C "$target" "${git_deadline[@]}" fetch --quiet origin || fail "fetch $name"
    if [ -z "$(git -C "$target" status --porcelain)" ]; then
      git -C "$target" checkout --quiet "$branch" 2>/dev/null \
        || git -C "$target" checkout --quiet -b "$branch" "origin/$branch" || fail "$name branch $branch"
      git -C "$target" "${git_deadline[@]}" pull --quiet --ff-only || true
    fi
    echo "$name: $(git -C "$target" rev-parse --abbrev-ref HEAD) $(git -C "$target" rev-parse --short HEAD)"
  done

  step "Summary"
  node --version; "$tools/node/bin/corepack" --version 2>/dev/null; pnpm --version
  "$CARGO_HOME/bin/rustc" --version 2>/dev/null; "$CARGO_HOME/bin/wasm-bindgen" --version 2>/dev/null
  docker --version 2>/dev/null
  finish
}

# Ends the setup: exit status 1 with the refused steps, if any.
finish() {
  if [ ${#failed[@]} -gt 0 ]; then
    printf 'Not ready: %s\n' "${failed[@]}"
    exit 1
  fi
  echo "Cloud session ready."
  exit 0
}

# Run, it prepares the session; sourced, as its test does, it only defines the functions above
# (`return` succeeds only in a sourced file).
(return 0 2>/dev/null) || main "$@"
