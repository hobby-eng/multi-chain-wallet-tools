import { replaceFile } from "./replace-file.mjs";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { RUST_LIBRARY_NOTICE } from "./linked-licenses.mjs";
import { JAVASCRIPT_LICENSES } from "./javascript-licenses.mjs";
import { DASH_WASM_SDK_LICENSES } from "./dash-wasm-sdk-licenses.mjs";

/**
 * The licence and notice files every flat release carries: `name` in the release, `source` in the
 * repository. The root notices refer to the MHFE and MnemoCode package files instead of repeating
 * them, so those ship byte for byte too. A flat release has no folders (a SHA256SUMS name is a
 * plain file name), so each package file is released under a name prefixed with its project.
 * LICENSE-MHFE stays out: the root MIT block already carries MHFE's copyright and does not cite it.
 */
export const RELEASE_LEGAL_DOCUMENTS = Object.freeze(
  [
    { name: "LICENSE", source: "LICENSE" },
    { name: "ATTRIBUTION.md", source: "docs/ATTRIBUTION.md" },
    { name: "THIRD_PARTY_NOTICES.md", source: "docs/THIRD_PARTY_NOTICES.md" },
    {
      name: "MHFE-THIRD_PARTY_NOTICES.md",
      source: "packages/recovery-mhfe-wasm/notices/THIRD_PARTY_NOTICES.md",
    },
    { name: "MHFE-LICENSE-ARGON2", source: "packages/recovery-mhfe-wasm/LICENSE-ARGON2" },
    // MnemoCode is under MIT OR Apache-2.0, at the recipient's option: both texts ship. Its
    // third-party notices cover the font, map and card artwork its WebAssembly embeds, and the
    // licence texts of the crates it links.
    { name: "MnemoCode-LICENSE-MIT", source: "packages/recovery-mnemocode-wasm/LICENSE-MIT" },
    {
      name: "MnemoCode-LICENSE-APACHE",
      source: "packages/recovery-mnemocode-wasm/LICENSE-APACHE",
    },
    { name: "MnemoCode-NOTICE", source: "packages/recovery-mnemocode-wasm/NOTICE" },
    {
      name: "MnemoCode-THIRD_PARTY_NOTICES.md",
      source: "packages/recovery-mnemocode-wasm/THIRD_PARTY_NOTICES.md",
    },
    // The license texts of the crates in this project's own Rust products (linked-licenses.mjs).
    {
      name: "recovery-envelope-wasm-LINKED_LICENSES.txt",
      source: "packages/recovery-envelope-wasm/LINKED_LICENSES.txt",
    },
    {
      name: "recovery-codex32-wasm-LINKED_LICENSES.txt",
      source: "packages/recovery-codex32-wasm/LINKED_LICENSES.txt",
    },
    {
      name: "dash-shielded-wasm-LINKED_LICENSES.txt",
      source: "packages/dash-shielded-wasm/LINKED_LICENSES.txt",
    },
    // Both editions carry it, as they carry the root notices, which name Zcash too.
    {
      name: "zcash-orchard-wasm-LINKED_LICENSES.txt",
      source: "packages/zcash-orchard-wasm/LINKED_LICENSES.txt",
    },
    {
      name: "key-derivation-launcher-LINKED_LICENSES.txt",
      source: "apps/key-derivation/launcher/LINKED_LICENSES.txt",
    },
    // The Rust standard library, which each of them and MnemoCode's WebAssembly link, by the notice
    // of the pinned toolchain.
    { name: "Rust-library-NOTICE.html", source: RUST_LIBRARY_NOTICE },
    // The MHFE WebAssembly, built in its own project, links the library of Rust 1.99.1: its notice
    // ships too, until MHFE is built with the pinned Rust.
    { name: "Rust-1.99.1-library-NOTICE.html", source: "notices/rust-1.99.1-library-NOTICE.html" },
    // The license texts of the npm packages the pages bundle (javascript-licenses.mjs), and of the
    // crates and the Rust 1.98.1 standard library in the Dash WASM SDK's WebAssembly, which the
    // connected pages embed (dash-wasm-sdk-licenses.mjs) (R68 build-text M-1, M-2).
    { name: "JavaScript-LICENSES.txt", source: JAVASCRIPT_LICENSES },
    { name: "dash-wasm-sdk-LINKED_LICENSES.txt", source: DASH_WASM_SDK_LICENSES },
    { name: "Rust-1.98.1-library-NOTICE.html", source: "notices/rust-1.98.1-library-NOTICE.html" },
  ].map((document) => Object.freeze(document)),
);

export const RELEASE_LEGAL_NAMES = Object.freeze(RELEASE_LEGAL_DOCUMENTS.map(({ name }) => name));

function readSource(root, source) {
  const path = resolve(root, source);
  if (!existsSync(path)) throw new Error(`Legal document ${source} is missing.`);
  return readFileSync(path);
}

/** Copies every legal document into the release and returns its SHA256SUMS lines. */
export function copyReleaseLegalDocuments(root, release) {
  return RELEASE_LEGAL_DOCUMENTS.map(({ name, source }) => {
    // The copy and its checksum come from the same bytes.
    const bytes = readSource(root, source);
    replaceFile(resolve(release, name), bytes);
    return `${createHash("sha256").update(bytes).digest("hex")}  ${name}`;
  });
}

/** Requires every released legal document to equal its repository source byte for byte. */
export function assertReleaseLegalDocuments(root, release) {
  for (const { name, source } of RELEASE_LEGAL_DOCUMENTS) {
    const released = resolve(release, name);
    if (!existsSync(released)) throw new Error(`Flat release lacks ${name}.`);
    if (!readFileSync(released).equals(readSource(root, source))) {
      throw new Error(`Flat release ${name} differs from ${source}.`);
    }
  }
}
