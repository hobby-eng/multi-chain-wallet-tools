# GitHub source and release procedure

Repository: `https://github.com/hobby-eng/multi-chain-wallet-tools`

This repository is the canonical source for both build profiles and the release surface for Multi-Chain Edition. [dash-wallet-tools](https://github.com/hobby-eng/dash-wallet-tools/releases) is the separate Dash Community release surface. Build its artifacts from an exact commit/tag here; keep application source and fixes here.

## What belongs in Git

Commit the application, package, test, tooling and documentation sources together with all lockfiles. In particular, these generated-looking files are mandatory build inputs and must remain tracked:

- `pnpm-lock.yaml`;
- `packages/dash-shielded-wasm/generated/` (the audited browser WASM and offline-only glue);
- `packages/dash-shielded-wasm/rust/Cargo.lock` (including the exact Dash Orchard revision).
- `packages/recovery-codex32-wasm/generated/` and `packages/recovery-codex32-wasm/rust/Cargo.lock`;
- `packages/recovery-sskr-wasm/generated/` and `packages/recovery-sskr-wasm/rust/Cargo.lock`;
- `packages/recovery-envelope-wasm/generated/` and `packages/recovery-envelope-wasm/rust/Cargo.lock`;
- `tooling/wasm-canonical-manifest.json`, which binds every generated WASM/glue file to its reviewed source and build inputs.

Do not commit installed packages, local toolchains, compiler targets, coverage, logs, editor state, wallet material, or `dist/`. The root `.gitignore` excludes them. GitHub automatically provides source `.zip` and `.tar.gz` archives for every tag; the release workflow independently rebuilds the downloadable HTML from that tagged source.

The reusable SSKR bridge has its own compatibility version in its package manifest. Metadata synchronization preserves it; the application release version does not downgrade it. Other release-managed packages follow the application version.

The root `.gitattributes` fixes repository text files to LF line endings and marks WASM/assets as binary. This matters because release fingerprints and HTML checksums cover exact bytes.

Original project code is released under the root [MIT License](LICENSE), copyright (c) 2026 hobby-eng. The license is intentionally permissive for inspection, reuse and forks. Third-party components retain the separate licenses and copyright notices recorded in `THIRD_PARTY_NOTICES.md` and `ATTRIBUTION.md`.

## Preparing an existing checkout

Use a clean checkout of the intended canonical source commit/tag. Confirm that lockfiles, generated WASM/glue and source changes are tracked and that `dist/`, `node_modules/`, `.tools/` and Cargo `target/` remain ignored. Record the source commit alongside verification logs before preparing release assets.

## Automated checks

The checked-in workflows pin every referenced GitHub-maintained action to a full commit SHA. Compilation itself runs through the repository's canonical Dockerfile:

- `.github/workflows/ci.yml` runs bounded metadata, type, format and tooling checks on pushes and pull requests. Its full canonical and browser jobs run only by manual dispatch for pre-release verification.
- `.github/workflows/full-wasm.yml` runs the complete pinned Rust/WASM build gate only by manual dispatch before a release. `vectors.yml` and the executable acceptance in `launchers.yml` also run only manually; dependency updates, pushes and pull requests do not start those heavy checks.
- `.github/workflows/release.yml` runs for `v*` tags. It repeats the source/artifact checks, requires the tag to equal `v` plus `package.json` version and a matching curated `docs/releases/<tag>.md`, creates GitHub provenance attestations, and publishes a Multi-Chain release containing the four standalone HTML files, the Deriver's Desktop executables for its five platforms, `verification-record.json`, the MIT `LICENSE`, `ATTRIBUTION.md`, `THIRD_PARTY_NOTICES.md`, the licence and notice files it cites (MHFE, MnemoCode and the licence texts of the linked Rust crates), and one flat `SHA256SUMS` that lists every other asset. No asset has a `.sha256` file of its own. It intentionally does not publish the Dash Community bundle. The asset scripts run in a read-only job; the publish job, the only one that may write the release, request an OIDC token and store attestations, admits exactly the files `SHA256SUMS` lists with a fixed shell check and runs no code of the checkout or of an artifact. Every job's runtime token can still write the Actions cache of its branch and replace the artifacts of its run, so no job restores a cache, and each job takes the artifacts it needs by the ID their upload gave (`artifact-ids`): a replaced artifact stops the release instead of reaching it. `tooling/verify-workflow-grants.mjs` holds these rules; it runs in `pnpm check`, in the canonical container's `pnpm verify`, whose `Dockerfile.reproducible` the container check holds to its pin on the host first, and in the Dash documentation sync, and the residual risk "The grant check reads only part of a workflow" in `SECURITY_AUDIT.md` says what its refusal stops. It reads every workflow's bytes as strict UTF-8 with a strict reader of the plain YAML subset the workflows are written in, and refuses a workflow outside it: a byte that is not UTF-8; a quoted or spaced key, or a key repeated in the same or another case; a flow collection, an anchor, an alias, a tag, a directive or a document marker; a byte order mark, a carriage return or another line break of YAML 1.1 (U+0085, U+2028, U+2029); a character other than printable ASCII outside the text of a literal block, and inside it a control character, a noncharacter (YAML refuses U+FFFE and U+FFFF, and the reader all 66) or a tab right after its first indentation; an escape in a double-quoted value; a folded, multi-line or empty block value, a block with an indentation indicator (`|2`) and an empty line deeper than a block's text; and any line it does not understand. In a job with a grant (a write scope, `id-token`, `attestations`, or a repository secret, named in any case) each `run:` script must equal, byte for byte, a reviewed script that `tooling/workflow-grant-scripts.json` names by repository, workflow, job and step and pins by its SHA-256, with the shell (its own or that of the defaults) and the working directory it was reviewed with, and hold only printable ASCII, tabs and line breaks, so that its review reads what runs; any other script is refused, whatever it holds. Such a job also runs on an `ubuntu-` runner; uses only `actions/checkout`, at most once (with `persist-credentials: false` and, where it gives them, a `ref` written out and a `path` of named folders), `actions/download-artifact` (as in a writing workflow, below, into named folders of `runner.temp`, or of the workspace when the job has no checkout) and `actions/attest`, only when the job has no checkout (with a `subject-path` of named folders and an optional final `*`), with no other input; sets only the variables `DOCUMENTS`, `GH_REPO`, `GH_TOKEN`, `PUSH_TOKEN` and `RELEASE_TAG`, in a mapping; has no `${{ }}` inside a script; and has no container, service container, called workflow or default shell other than bash. A named folder's name starts with a letter or a digit, so that no path's text leaves the workspace or names a `.git`. A link in a checked-out tree could still lead such a path into a Git folder, whose hooks and configuration Git runs, or out of the workspace; with one checkout and no attest beside it, no path that an admitted action takes meets a checked-out tree. The paths of a pinned script are its review's. In a workflow in which any job holds a write scope or a secret, every job uses only the actions that `tooling/workflow-grant-scripts.json` pins, compared without regard to case: `actions/checkout`, `actions/setup-node` (with `package-manager-cache: false`, since it restores npm's cache by itself when `package.json` names npm), `pnpm/action-setup`, `actions/upload-artifact`, `actions/download-artifact` and `actions/attest`. Their inputs are a mapping, read in lower case as the runner hands them on; no input enables a cache; and download-artifact takes only `artifact-ids`, written `${{ needs.<job>.outputs.<name> }}` for a job that its job needs and an output that the needed job defines, and a `path`, so that every artifact is one of this run. An output that comes out empty gives an empty ID, which downloads every artifact of the run: the check refuses an output of a job not needed and one that its job does not define, and does not read an output's value: one whose step did not run, or that names a step or an output that does not exist, comes out empty all the same. Each admitted action runs only at the commit of CI-01's table that `tooling/workflow-grant-scripts.json` pins for it: a branch, a tag or another commit, a fork's among them, is refused. It also refuses any checkout that keeps its credentials, and a key that differs from one it reads only by case. It does not read whether a step runs, in which order or under which condition (`if:`, `continue-on-error:`), the values of the inputs and variables it admits, the triggers, the runner beyond its `ubuntu-` label, or which jobs a workflow runs after the check; review of the workflows covers these.
- `.github/dependabot.yml` proposes pinned npm, Cargo, GitHub Actions and Docker updates weekly. `.github/workflows/upstream-versions.yml` separately compares the pinned Node.js release line, pnpm, stable Rust, rustup, Evo SDK, wasm-bindgen, Dash Orchard tag/commit and note-encryption source, the Codex32, SSKR, Gordian Envelope and Blockchain Commons components crates, the qr, uqr and Playwright packages, and the reviewed SLIP-39 and SeedQR source commits with their upstream releases; a job without the checker's code opens or refreshes one review issue from its report instead of modifying release inputs. Never merge a cryptographic/dependency update only because CI is green; inspect its changelog, lockfile diff and vectors.

A pin in `tooling/workflow-grant-scripts.json` is the SHA-256 of the script as YAML decodes it (its lines without the block's indentation, with one final line break for `run: |`); `node tooling/verify-workflow-grants.mjs` prints it when it refuses a script that no pin admits (`node tooling/verify-workflow-grants.mjs . ../dash-wallet-tools` checks the Dash distribution's checkout too). The gate admits several pins for one step, so a script changes as follows:

- In this repository, the script and its pin change in one commit, since `pnpm check` holds every commit's workflows to that commit's pins.
- A script of the Dash distribution changes in three steps, so that its hourly documentation sync, which checks its workflows with this repository's `main`, keeps passing: a commit here adds the new pin beside the old one; the Dash change lands; a commit here removes the old pin.
- An action's commit changes in CI-01's table first, then here, in its pin and this repository's workflows, in one commit, and then in the Dash distribution's workflows, whose documentation sync refuses them until that change lands.

Before every supported build, `pnpm verify:provenance` requires SHA-512 integrity entries for the complete pnpm closure, SHA-256 checksums for every crates.io package, and full commits for every Cargo git source. It records SHA-256 hashes for the local SeedQR, MnemoCode, MHFE, SLIP-39, Codex32, SSKR, Gordian Envelope, QR rendering, and QR decoding sources. When GitHub is reachable, each reviewed upstream commit must resolve exactly; a mismatch aborts the build. If an upstream repository is unavailable, the command prints an explicit warning and continues because package-manager integrity pins remain mandatory and the exact local source hashes are recorded in the verification evidence. Stable provenance pins and local source hashes are embedded in `verification-record.json`; transient network availability is kept out so identical source builds remain reproducible.

`Dockerfile.reproducible` pins the Ubuntu 24.04-based base image by immutable digest and pins Node.js 26.13.0, pnpm 12.18.0, Rust/Cargo 1.99.1 and wasm-bindgen 0.2.129. Downloaded Node/rustup installers are checksum-verified. The container check, `tooling/verify-reproducible-container.mjs`, pins the SHA-256 of the whole `Dockerfile.reproducible` in `tooling/reproducible-container.mjs`: any change of the file fails it until the reviewed commit that makes it pins its new hash there. It runs on the host before Docker reads the file: in `pnpm check`, and first in `./tooling/build-reproducible.sh`, which then builds the same tree with fixed flags and copies the image's `/dist` out itself. `ci.yml`'s `canonical` job, `full-wasm.yml` and the release job build only through that script, in one step whose text the check requires: `run: ./tooling/build-reproducible.sh` with no other key but its name, right after the checkout and the pinned Node, each with fixed inputs, in a job on `ubuntu-24.04` that sets no environment, defaults, container, matrix or grant. The check refuses every other `run:` line of these workflows that names Docker or the script, and every action that names Docker. Its run inside the image vouches for nothing once the file has changed, since the changed file chooses what runs there. The check's rules for the file's text name what that review covers; the pin is what holds the file to it. The check also refuses a `Dockerfile.reproducible.dockerignore`, which Docker would read in place of the checked `.dockerignore`. It holds the file's bytes and the text of the workflows around the build, not what runs that text: the job's `if:`, the runner's own environment, the code of the pinned actions, the steps after the build, the other jobs of the three workflows and the other workflows stay with review (the residual risk "The pin holds the Dockerfile, not the builder" in `SECURITY_AUDIT.md`). `package.json` pins pnpm's npm package by its SHA-512 (`packageManager`), which Corepack checks before it runs pnpm on a development machine or in a cloud session; that package fetches pnpm's program on first use and checks it only against the npm registry's signature, from whichever registry, and only while `COREPACK_INTEGRITY_KEYS` is unset, as the cloud setup and the session's start hook leave it. `package.json` also pins the npm package of that program for Linux x86-64 (`pnpmExecutableSha512`). The canonical container checks both pins from the next canonical WASM build on, which changes `Dockerfile.reproducible`; until then that build stops at its pnpm version check. In CI, `pnpm/action-setup` reads only pnpm's version (a residual risk in `SECURITY_AUDIT.md`). Every container build, local and in the workflows, keeps Docker's default bridge network, so that a networked build step cannot reach services bound to the host's loopback, use its abstract sockets or bind its ports; it still reaches the internet, the local network and the host's other addresses (also a residual risk there). `tooling/verify-reproducible-container.mjs` refuses host networking. Dependency fetching happens before the final `pnpm verify` layer; that complete verification/build layer runs with `--network=none`. Every generated Orchard, Codex32, SSKR, and Gordian Envelope WASM/glue file and the canonical source/output integrity manifest are compared byte for byte with their committed reviewed inputs before any release artifact can leave the image. Use `pnpm build:wasm` to regenerate those committed inputs in the canonical container. Its separate target runs no full test suite or build matrix; the release artifact target retains both and the generated-byte comparison. Set `WALLET_TOOLS_BUILD_MEMORY_MIB` and `WALLET_TOOLS_BUILD_CPUS` to positive integers for per-build resource caps without changing the Docker daemon or selected builder. The memory cap permits no swap beyond that same combined limit. `pnpm build:wasm:local` is for development experiments and cannot satisfy the canonical integrity gate.

The Release passport's `Source/build fingerprint · SHA-256 (not the HTML checksum)` value is a digest of the source tree and embedded build inputs, including the canonical Docker definition and generated WASM; it is not the byte-for-byte HTML checksum. The latter is listed in the release's flat `SHA256SUMS`, which the Release passport names. A native build on another host may be functionally correct but byte-different. `./tooling/build-reproducible.sh` is the supported Docker-only way to reproduce the official release bytes locally; `pnpm build:reproducible` is an equivalent convenience command.

## Release checklist

When a release changes the workflows of both repositories, push them in this order, so that no workflow runs against a version of the other repository that it does not expect:

1. this repository's `main` with the new `tooling/verify-workflow-grants.mjs`, which the Dash documentation sync runs on the workflows of `hobby-eng/dash-wallet-tools`;
2. the documentation sync of `hobby-eng/dash-wallet-tools`;
3. its release workflow, right after the sync, since the sync's grant check refuses the old release workflow until then;
4. this repository's release tag, which the Dash release workflow takes within 15 minutes.

Before assigning the next version, carry every applicable **Unreleased** entry from [CHANGELOG.md](CHANGELOG.md) and [the next-release draft](docs/releases/unreleased.md) into both editions' curated release notes. In particular, explicitly name every removed module and every replaced dependency, and do not present a later change as part of an already published release. Dependency replacement commits must name the old and new packages and versions in their message and explain the reason and compatibility impact. Confirm that the in-page help, release passport, attribution and third-party notices identify the library actually bundled.

1. Set the version and `releaseDate` once in the root `package.json`, create curated notes at `docs/releases/v<version>.md`, then run `pnpm metadata:sync`. That command copies the release version into workspace manifests, the local Rust crate/lock entry, and notices. Audit dates, reviewed commits, and evidence remain unchanged. `pnpm metadata:check` derives network-operation counts, batch sizes, Identity concurrency, artifact paths, and current release-note expectations from their canonical code/build definitions and fails when documentation drifts. After any `Cargo.lock` change, run `pnpm licenses:linked` to write the licence texts of the linked Rust crates again. `pnpm check`, CI and the canonical container refuse a file written from another lock; before a release, `pnpm check:licenses` writes every file again offline from the local Cargo home and compares it with the committed one. Update the remaining substantive documentation and commit the changes. Give each significant user-facing, security, dependency, or build change its own release-note bullet instead of combining distinct features. The intended tag is always `v` plus the root `package.json` version.
2. From a clean source checkout with Docker Engine/Desktop running, run `./tooling/build-reproducible.sh`. This performs the locked install, TypeScript checks, JavaScript/fixed-vector tests, native Rust tests, release WASM rebuilds and exact generated-byte comparisons, generated-browser-WASM tests, two byte-identical builds of both profiles, per-profile manifest checks, Dash graph/content isolation checks, and each application's CSP/artifact verifier.
3. Run direct-file acceptance and extended browser regressions for the eight freshly built artifacts using [the verification map](docs/VERIFICATION.md). These browser checks are separate from the current Docker/CI command. Then run the live network release observations below. They are intentionally not part of deterministic CI because changing chain state or a provider outage must not change the reproducible build result.
4. Ensure the working tree is clean. A GPG key is not required. Create and push an annotated tag:
   ```bash
   git tag -a v<version> -m "v<version>"
   git push origin v<version>
   ```
   If a maintainer later configures a trusted GPG key, `git tag -s ...` may be used instead as an additional human-approval signal. GitHub Actions provenance remains available either way.
5. Open the tag's Actions run. All checks must pass. Only after every gate succeeds does the workflow publish the release using its curated notes.
6. Rebuild locally with `./tooling/build-reproducible.sh`. Compare `dist/multi-chain-edition/release/SHA256SUMS` with the published release manifest. The local bundle has no Desktop executables (the macOS ones are built only on GitHub's macOS runners, the Linux and Windows ones only by `pnpm build:reproducible:launchers`), so its `SHA256SUMS` lacks their lines; both files are sorted by file name, so a `diff` of the two shows just those lines. If a maintainer has a GPG key and wants an additional detached approval signature, sign the published manifest without giving CI the private key:
   ```bash
   pnpm release:sign -- --tag v<version> YOUR_GPG_KEY_ID
   gh release upload v<version> dist/multi-chain-edition/signature/SHA256SUMS.asc --repo hobby-eng/multi-chain-wallet-tools
   ```
   `pnpm release:sign` downloads the release's own `SHA256SUMS` with `gh release download`, requires every file of the local bundle to have the same SHA-256 in it, and signs exactly those bytes, so that the signature verifies against the file users download. `SHA256SUMS.asc` is the release's one signature file; `SHA256SUMS` cannot list it, since a signature is made over that file and cannot be part of it. The `.asc` file can instead be uploaded through the GitHub release web form. Skip this optional signing step when no GPG key is configured.
7. Review the published notes, artifact list, provenance attestations, and checksums. If any release gate or post-publication comparison is wrong, remove the release and tag rather than replacing assets silently.
8. After the stable canonical release is published, the [Build and publish Dash Community release](https://github.com/hobby-eng/dash-wallet-tools/actions/workflows/release.yml) workflow detects it on its 15-minute schedule and publishes the same tag if it is not already present. GitHub scheduling may add delay. For immediate manual execution, set both `source_ref` and `release_tag` to that exact tag. Wait for its canonical rebuild, executable start-up checks, Dash-only asset check, checksums, attestations, and publication to succeed; then verify the Dash release separately.

A GPG key is optional for this project. GitHub's artifact attestation links CI-built bytes to the tagged repository, workflow and commit and is the normal reproducible provenance path. A checksum detects corruption but authenticates nothing by itself. If OpenPGP signing is used later, its private key must never be stored in the repository, GitHub Actions secrets, browser storage, or release bundle; the detached signature means only that its owner personally approved the exact flat manifest. Neither attestation nor signature proves cryptographic correctness.

## Live release observations

Run `pnpm test:activity-viewer:network`, both `test:activity-viewer:core-*` commands, both `test:activity-viewer:platform-*` commands, `pnpm test:discovery:mainnet`, `pnpm test:discovery:testnet`, and the bounded `pnpm test:discovery:batch-mainnet` plus `pnpm test:discovery:batch5-mainnet` checks on a network-connected test machine. The Platform Activity Viewer tests require Explorer balance/nonce to agree with proof-verified DAPI. Discovery smoke uses only documented public BIP39 vectors.

Temporarily block optional lookup providers where applicable and confirm the primary finding remains visible with a warning. A changing provider must never turn a valid primary result into a false zero. Inspect request payloads in browser developer tools: only validated public addresses, public-key hashes and Orchard pool ranges may leave the isolated Discovery Scanner vault.

Open all standalone files directly with `file://` in each supported browser. Check the release passports/self-tests and narrow/mobile layout. In the Wallet Key Derivation Tool verify auto-generation and the reveal gate; run the Recover & Back Up browser round trip for SeedQR, SLIP-39, Codex32, SSKR, and Gordian Seed Envelope in both editions; then enable change generation for every Bitcoin variant and Dash Core: confirm `/0` Receive and `/1` Change paths, independent selection/paging/export state, branch-specific descriptors, a known-address match on the change branch, and that Ethereum, Platform and Orchard do not show the two-branch checkbox. Check Activity Viewer Single/Batch, Auto/Advanced, mixed-result selection, clearing, and CSV/XLSX/JSON export; check Discovery Scanner single/batch progress, cancellation, isolation diagnostics, and secret-free CSV/JSON export; check PSBT & Multisig Inspector offline PSBT/script decoding, policy construction, and multisig wallet construction. Complete one full Orchard cold scan separately before release.

## What GitHub publishes

`pnpm release:bundle` creates exactly these local upload candidates:

```text
dist/multi-chain-edition/release/Wallet_Key_Derivation_Tool.html
dist/multi-chain-edition/release/Wallet_Activity_Viewer.html
dist/multi-chain-edition/release/Wallet_Discovery_Scanner.html
dist/multi-chain-edition/release/PSBT_Multisig_Inspector.html
dist/multi-chain-edition/release/Wallet_Key_Derivation_Tool_Desktop-<platform>  (each executable built next to the page)
dist/multi-chain-edition/release/verification-record.json
dist/multi-chain-edition/release/LICENSE
dist/multi-chain-edition/release/ATTRIBUTION.md
dist/multi-chain-edition/release/THIRD_PARTY_NOTICES.md
dist/multi-chain-edition/release/MHFE-THIRD_PARTY_NOTICES.md
dist/multi-chain-edition/release/MHFE-LICENSE-ARGON2
dist/multi-chain-edition/release/MnemoCode-LICENSE-MIT
dist/multi-chain-edition/release/MnemoCode-LICENSE-APACHE
dist/multi-chain-edition/release/MnemoCode-NOTICE
dist/multi-chain-edition/release/MnemoCode-THIRD_PARTY_NOTICES.md
dist/multi-chain-edition/release/MnemoCode-SSKR-LINKED_LICENSES.txt
dist/multi-chain-edition/release/recovery-envelope-wasm-LINKED_LICENSES.txt
dist/multi-chain-edition/release/recovery-codex32-wasm-LINKED_LICENSES.txt
dist/multi-chain-edition/release/dash-shielded-wasm-LINKED_LICENSES.txt
dist/multi-chain-edition/release/key-derivation-launcher-LINKED_LICENSES.txt
dist/multi-chain-edition/release/Rust-library-NOTICE.html
dist/multi-chain-edition/release/SHA256SUMS
```

`SHA256SUMS` lists every other file of the bundle in the format `sha256sum -c` reads, and it is the bundle's only checksum file. The HTML build also writes a `.sha256` file next to each page in `dist/<edition>/<tool>/`: the executable build, the bundle scripts, the verification record and the artifact verifiers check the page against it, so that a page changed after its build stops them. It stays in `dist/` and is not a release asset.

`<platform>` is `linux-x86_64`, `linux-aarch64`, `windows-x86_64.exe`, `macos-aarch64` or `macos-x86_64`: the Desktop versions of the Deriver, each the whole Deriver: its page inside a small program that serves it to this computer only, so that MHFE runs in fast mode. Their names differ from the page's so that a release never offers two files of one name. They are built with `node tooling/build-key-derivation-launchers.mjs` after the HTML. Each embeds the page of the same bundle, which the bundle scripts check byte for byte; one left from an older build of the page stops them. `pnpm build:reproducible:launchers` builds the Linux and Windows versions in `Dockerfile.launchers` around the pages of `pnpm build:reproducible` and makes both bundles again with them; it is separate from `Dockerfile.reproducible`, whose bytes are part of the committed WASM record. The tag workflow then builds the macOS versions from the container's page on a macOS runner, starts all five executables on their own systems (x86-64 and ARM Linux, Windows, Apple-silicon and Intel macOS runners) with `tooling/verify-key-derivation-launcher.mjs`, makes the release assets again with all five, and requires all five (`verify-github-release-assets.mjs --all-launchers`) before it attests and publishes.

It remains the only bundle published by this repository's tag workflow. `pnpm release:bundle:dash-community` prepares the following separately named bundle for the verified Dash Community distribution workflow:

```text
dist/dash-community-edition/release/Dash_Community_Key_Derivation_Tool.html
dist/dash-community-edition/release/Dash_Community_Activity_Viewer.html
dist/dash-community-edition/release/Dash_Community_Discovery_Scanner.html
dist/dash-community-edition/release/Dash_Community_PSBT_Multisig_Inspector.html
dist/dash-community-edition/release/Dash_Community_Key_Derivation_Tool_Desktop-<platform>  (each executable built next to the page)
dist/dash-community-edition/release/verification-record.json
dist/dash-community-edition/release/LICENSE
dist/dash-community-edition/release/ATTRIBUTION.md
dist/dash-community-edition/release/THIRD_PARTY_NOTICES.md
dist/dash-community-edition/release/MHFE-THIRD_PARTY_NOTICES.md
dist/dash-community-edition/release/MHFE-LICENSE-ARGON2
dist/dash-community-edition/release/MnemoCode-LICENSE-MIT
dist/dash-community-edition/release/MnemoCode-LICENSE-APACHE
dist/dash-community-edition/release/MnemoCode-NOTICE
dist/dash-community-edition/release/MnemoCode-THIRD_PARTY_NOTICES.md
dist/dash-community-edition/release/MnemoCode-SSKR-LINKED_LICENSES.txt
dist/dash-community-edition/release/recovery-envelope-wasm-LINKED_LICENSES.txt
dist/dash-community-edition/release/recovery-codex32-wasm-LINKED_LICENSES.txt
dist/dash-community-edition/release/dash-shielded-wasm-LINKED_LICENSES.txt
dist/dash-community-edition/release/key-derivation-launcher-LINKED_LICENSES.txt
dist/dash-community-edition/release/Rust-library-NOTICE.html
dist/dash-community-edition/release/SHA256SUMS
```

The separate `hobby-eng/dash-wallet-tools` repository contains the **Build and publish Dash Community release** workflow. It automatically checks for a published stable canonical release every 15 minutes, skips tags already present in the distribution repository, and supports manual execution with `source_ref` and `release_tag` both set to the same canonical tag. On that repository's `main` branch today, a read-only job finds the tag, and one job that holds the write grants checks it out, repeats the canonical pinned build with `./tooling/build-reproducible.sh`, attests and publishes; it builds no executables, although the Dash Community edition has a Desktop version too (`Dash_Community_Key_Derivation_Tool_Desktop-<platform>`). Its replacement must reach `main` before any Dash release, in the order the release checklist gives. In it, a read-only job finds the tag; a read-only release job checks out that immutable tag, requires it to match `package.json`, repeats the canonical pinned build and builds the Linux and Windows executables in `Dockerfile.launchers`; a macOS runner builds the macOS ones from the same page; all five are started with `tooling/verify-key-derivation-launcher.mjs --profile dash-community`; a read-only job makes and verifies the exact Dash-only bundle and `SHA256SUMS`; and a publish job that runs none of this source's code admits exactly the listed files, creates attestations in the Dash release repository, and publishes the bundle with the curated Dash Community notes from this source tree. No job restores an Actions cache, and each takes the artifacts it needs by their IDs. The workflow never copies application source into the distribution repository.

The manifest uses plain filenames, not subdirectories, so a reviewer can download all release assets into one directory and immediately run the commands below. A user who downloads only some files checks them with `sha256sum -c SHA256SUMS --ignore-missing` (on macOS `shasum -a 256 -c SHA256SUMS --ignore-missing`), as the README and the release notes say.

```bash
sha256sum -c SHA256SUMS
gh attestation verify Wallet_Key_Derivation_Tool.html -R hobby-eng/multi-chain-wallet-tools
gh attestation verify Wallet_Activity_Viewer.html -R hobby-eng/multi-chain-wallet-tools
gh attestation verify Wallet_Discovery_Scanner.html -R hobby-eng/multi-chain-wallet-tools
gh attestation verify PSBT_Multisig_Inspector.html -R hobby-eng/multi-chain-wallet-tools
gh attestation verify Wallet_Key_Derivation_Tool_Desktop-linux-x86_64 -R hobby-eng/multi-chain-wallet-tools
gh attestation verify verification-record.json -R hobby-eng/multi-chain-wallet-tools
```

The manifest also covers the released `LICENSE`, `ATTRIBUTION.md`, `THIRD_PARTY_NOTICES.md` and the MHFE and MnemoCode licence and notice files that `THIRD_PARTY_NOTICES.md` cites. A flat release has no folders, so those package files carry a project prefix; `tooling/release-legal-documents.mjs` lists them, and the bundle scripts check each released copy byte for byte against its package file. The attestation commands require an online GitHub CLI; checksum verification works offline. Only when a release includes the optional `SHA256SUMS.asc`, its one signature file, which `SHA256SUMS` does not list, verify it separately with `gpg --verify SHA256SUMS.asc SHA256SUMS` and a public key obtained through an independent trusted channel.

If an artifact is served as a web page instead of a downloadable `file://` tool, configure the host to send `Content-Security-Policy: frame-ancestors 'none'` and preferably `X-Frame-Options: DENY`. Browsers ignore `frame-ancestors` inside an HTML `<meta>` CSP, so the build cannot supply this hosting-only clickjacking control.

## Dash distribution documentation

The Dash distribution README and SECURITY templates live in `docs/distributions/dash-community/` in this canonical repository. `tooling/sync-dash-distribution-docs.mjs` renders them using the canonical package version and actual Dash build modules, copies LICENSE/ATTRIBUTION/THIRD_PARTY_NOTICES with canonical source links, and writes `documentation-source.json` with the source commit and document hashes.

The **Sync canonical documentation** workflow in `hobby-eng/dash-wallet-tools` runs hourly or manually. On that repository's `main` today it is one job that holds `contents: write`, with the token kept in `.git/config` by its first checkout, while it runs the generator of canonical `main`, and it checks no grants; its replacement reaches `main` in the order the release checklist gives. In the replacement, a read-only job checks out canonical `main`, checks that repository's workflows with `tooling/verify-workflow-grants.mjs`, renders the documents and hands them on as an artifact. A second job, the only one that may write, runs no code of either checkout: it takes the documents by the ID their upload gave, admits exactly the six generated files as regular files and commits the changed ones; besides the checkout, which fetches with that repository's own `GITHUB_TOKEN` and keeps no copy of it, only a step of its own receives the token and pulls and pushes, Git taking the token through that step's environment, never `.git/config`. No cross-repository write credential is needed. Update feature descriptions in the canonical templates alongside code changes. Do not edit the generated distribution copies. Documentation follows current source code and clearly distinguishes its version from the latest published HTML release. This workflow does not publish releases.

To preview locally:

```sh
node tooling/sync-dash-distribution-docs.mjs --output /tmp/dash-distribution-docs
```
