# MHFE browser package

This directory holds the browser package of MHFE 0.8.0 from
[`hobby-eng/mhfe`](https://github.com/hobby-eng/mhfe), unchanged: suites
`MHFE-BIP39-256-EXPERIMENTAL-3` for 24-word containers and `MHFE-BIP39-LP-EXPERIMENTAL-4` for
containers as long as a 12- to 21-word phrase, and every other operation of the mhfe program. From
0.8.0, MHFE draws no new phrases: the Deriver's own generator does, with MHFE's wallet check of the
phrase drawn (`MhfeWallet.walletCheck`).

**The published release v0.8.0.** It is the browser asset of MHFE's [release
v0.8.0](https://github.com/hobby-eng/mhfe/releases/tag/v0.8.0), built from the signed tag `v0.8.0`
on commit `ab8f386d53d1a8f0a274c7e2af8050c8a449ff78` (the tag's SSH signature verifies with the key
`SHA256:lDODtP3Ip3KLwvWPChsX3XL4jKpw1sp6WhcmQuLBeko`; `git archive` of the commit has SHA-256
`a02f5ab18a78c4cae3b4726b58db8252c1035f86cbf05215bffd39a83a7b77e1`): `mhfe-v0.8.0-browser.tar.gz`,
SHA-256 `1344a670603daa21c954e8a517148048ee5e0fab7aa41cc51b0459c98ba08e7c`, as the release's
`SHA256SUMS` lists it. That file's OpenPGP signature, `SHA256SUMS.asc`, verifies with the release's
`RELEASE-SIGNING-KEY.asc`, fingerprint `28FC51B1DB80DF2101128CB30EDD4814591DD095`, and the asset's
GitHub build attestation names the release workflow of the tag. `generated/modules.json` identifies
version 0.8.0 and build ID `3325bf7b05692a50`; its SHA-256 is
`8084647fe6fe28b39e219785c92b7ee3e2c3d081c8fd398925890ec34a0b968b`. [source.json](source.json)
records the release, its tag and commit, a SHA-256 of the commit's `git archive`, the archive with
its signing key, the whole package's fingerprint and the hash of every vendored file. Every vendored
runtime file is unchanged. The Python fast-mode launcher is omitted here because the executable
Deriver replaces it.

MHFE 0.8.0 builds on mhfe-core 0.4.0 and secret-protection-core 0.3.1 from crates.io. The
WebAssembly frees its memory through secret-protection-core's allocator, which wipes every block
before it frees it, and a worker wipes the secrets it was given before it replies. The browser frees
an ended worker's memory without overwriting it, and the strings a page holds cannot be wiped.

The package is a set of independent module classes over one WebAssembly. The Key Derivation Tool
compiles the WebAssembly once, passes it with the worker script to each class, and embeds the worker
and both Argon2 builds as text. Every operation runs in a disposable Worker.

| Folder       | Files                                                      | What it is                                                                         |
| ------------ | ---------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `runtime/`   | `runtime.js`, `runtime.d.ts`, `mhfe.wasm`, `worker.js`     | The WebAssembly with every module, the worker script, errors and secret handling   |
| `core/`      | `client.js`, `client.d.ts`, `argon2-mt.js`, `argon2-st.js` | Encryption, recovery, the rehearsal check, rekey, hidden wallets and the self-test |
| `repair/`    | `repair.js`, `repair.d.ts`                                 | Repair words of a container (MHFE-REPAIR-1) and the repair of a damaged plate      |
| `passwords/` | `passwords.js`, `passwords.d.ts`                           | The check word review (MHFE-PASSWORD-CHECK-1), strength and new passwords          |
| `wallet/`    | `wallet.js`, `wallet.d.ts`                                 | The wallet check, master key fingerprints and address searches                     |

The Argon2 builds are the reference Argon2 C code compiled with Emscripten 6.0.12, threaded and
single-threaded. `modules.json` gives the package version and every file with its SHA-256; the
provenance check pins `modules.json` itself and checks each file against it. Every file carries the
package's build ID (`buildId` in `modules.json`), and the worker refuses files of different builds
(`PACKAGE_MISMATCH`), so the package is always replaced whole, both Argon2 builds included. Each
class checks itself before its first operation (`startupCheck()`), and `fullCheck()` and
`selfTest()` are the page's self-tests. The package's Python
fast-mode launcher `core/mhfe-fast-mode.py` is left out, because the executable Key Derivation Tool
(`apps/key-derivation/launcher`) replaces it.

MHFE is MIT licensed (`LICENSE-MHFE`). The Argon2 builds contain the reference C implementation of
Argon2, used under Apache-2.0 (`LICENSE-ARGON2`). The WebAssembly contains the EFF large wordlist by
the Electronic Frontier Foundation, under CC BY 4.0. The package's own notices come with it unchanged
in `notices/THIRD_PARTY_NOTICES.md`: the Argon2 code, the EFF wordlist, the Emscripten runtime, musl
and the wasm-bindgen JavaScript glue, then the licence of every Rust crate compiled into the
WebAssembly.

## Host contracts

Check preserves three outcomes: `matches`, `not verified` and `does not match`. Where only the
wallet without the typed BIP39 passphrase matched (`withoutPassphrase`), the page lists the match
without a passphrase and says that the passphrase is not confirmed, as `mhfe check` says it. An
address reference leaves its coin to MHFE, which reads it from the address, unless the person
chooses one; the Dash edition names Dash. The original
phrase's own checks that passed (`builtInCheck`, every other length in `otherLengths`, and
`walletCheck`) remain visible; a wallet check alone is not proof of recovery. When detection finds
no length, the page answers `onNoLength` with an address or a fingerprint, or with none; MHFE fails
an answer that holds the wallet check with `CALLBACK_FAILED`. A long operation that Cancel stopped
resolves to `CANCELLED`, which the page takes from `runtime/runtime.js` and treats as a stop, not
an error. The owner's confirmation of a rekey answers yes or no; the page derives the rehearsal of
the new container from the fingerprint the owner confirmed. Before its worker gets them, every
class of MHFE's browser package refuses a secret of more than 8,192 UTF-8 bytes (the longest line
its command-line tool reads) with `SECRET_TOO_LONG`, to which the page adds "Please type it
again.", and `MhfeRepair` (`repairWords`, `repairContainer`, `inspectContainer`) a container phrase
or card of more than 8,192 UTF-16 units with `INVALID_CONTAINER` or `INVALID_REPAIR_WORDS`. The
core's classes only check that a container is text, so the page's admission is what bounds a
container phrase there. The package exports neither limit, so the page keeps the value
(`MHFE_INPUT_TEXT_BYTES`, held to the package's own by a test): it admits a phrase, container or
repair-word field to 8,192 UTF-8 bytes before it keeps a copy, never more than `MhfeRepair` takes.
Where MHFE would refuse a secret only after work, the page refuses it first, a BIP39 passphrase of
more than 8,192 UTF-8 bytes or with an unpaired surrogate: before the wallet-check generation
draws, and in the second confirmation of a password change, whose answer MHFE measures inside its
own callback, where a refusal would end the change; the question then stays open. Repair words and
word-count notes stay apart from the container where the package's keep list says so. The host
never appends arbitrary RNG or Argon2 startup exception text.
