import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { DASH_PLATFORM_LICENSE, packageFolder, suppliedText } from "./javascript-licenses.mjs";
import { licensesOf, licenseTexts } from "./linked-licenses.mjs";
import { isMainScript } from "./run-script.mjs";

/**
 * The license texts of the Rust crates linked into the Dash WASM SDK's WebAssembly, which the
 * connected pages embed (@dashevo/wasm-sdk's dist/sdk.compressed.js: base64, then gzip), by
 * linked-licenses.mjs's rules (R68 build-text M-2). The npm package carries no Cargo.lock, so the
 * crates are those whose source paths the WebAssembly's panic messages name: crates.io packages,
 * the packages of the dashpay/platform release and git checkouts. A crate that never panics names
 * no path and is missed; the complete set is in the Cargo.lock of dashpay/platform v5.1.1, which
 * was not read here. The WebAssembly links the standard library of another Rust than this
 * project's, whose notice ships beside it.
 *
 *   node tooling/dash-wasm-sdk-licenses.mjs --registry <folder>
 *       writes notices/dash-wasm-sdk-LINKED_LICENSES.txt from the crates in <folder>/<name>-<version>/,
 *       the layout of a Cargo registry's src folder (each crate's Cargo.toml, .cargo_vcs_info.json
 *       and license files are enough)
 *
 * verify-project-facts.mjs, and so `pnpm check`, runs the check offline: the file must be written
 * from the installed WebAssembly and hold every crate path it names.
 */

const defaultRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

/** The written file, released as dash-wasm-sdk-LINKED_LICENSES.txt. */
export const DASH_WASM_SDK_LICENSES = "notices/dash-wasm-sdk-LINKED_LICENSES.txt";

/** The release of dashpay/platform whose packages the texts below were looked at for. */
const PLATFORM_RELEASE = "5.1.1";

/**
 * The Rust release of each rustc commit that the WebAssembly's standard library paths name, read
 * from static.rust-lang.org/dist/channel-rust-1.98.1.toml, with its library notice.
 */
const RUST_RELEASES = Object.freeze({
  "48a229ceaefd4985c50990b14116b6d856af0985": "1.98.1",
});
export const rustLibraryNotice = (release) => `notices/rust-${release}-library-NOTICE.html`;

/**
 * The git checkouts' crate folders, by checkout, revision and folder as the paths name them: the
 * crates.io package published from the same commit and folder, whose sources stand for it, or why
 * none does. A checkout not listed here is refused until it is looked at.
 */
const GIT_CRATES = Object.freeze({
  "base-sdk-bc5b311133250857/8982803/pkgs/pkc": {
    gap: "its crate name and repository are not known here, only the checkout folder",
  },
  "base-sdk-bc5b311133250857/8982803/pkgs/types": {
    gap: "its crate name and repository are not known here, only the checkout folder",
  },
  "grovedb-56f0eb1e3c96989f/5a39eaa/grovedb": {
    gap: "the crate grovedb was not published on crates.io from this commit (its newest package is 3.1.0); the packages of its sibling crates from the same commit are MIT",
  },
  "grovedb-56f0eb1e3c96989f/5a39eaa/grovedb-bulk-append-tree": {
    crate: "grovedb-bulk-append-tree 7.0.0",
  },
  "grovedb-56f0eb1e3c96989f/5a39eaa/grovedb-element": { crate: "grovedb-element 7.0.0" },
  "grovedb-56f0eb1e3c96989f/5a39eaa/grovedb-merkle-mountain-range": {
    crate: "grovedb-merkle-mountain-range 7.0.0",
  },
  "grovedb-56f0eb1e3c96989f/5a39eaa/grovedb-query": { crate: "grovedb-query 7.0.0" },
  "grovedb-56f0eb1e3c96989f/5a39eaa/merk": { crate: "grovedb-merk 7.0.0" },
  "jsonschema-rs-952d106316a5a6f8/aacc1ab/jsonschema": {
    gap: "no jsonschema package on crates.io was published from this commit (all 152 versions checked)",
  },
  "rs-tenderdash-abci-095393027ed5b7c8/80b946e/abci": {
    gap: "not published on crates.io (no tenderdash-abci package there)",
  },
  "rust-bitcoin-6f6753463a966952/7ba35c7/base58": {
    gap: "no base58ck package on crates.io records this commit; rust-bitcoin's packages are CC0-1.0",
  },
  "rust-bitcoin-6f6753463a966952/7ba35c7/hashes": {
    gap: "no bitcoin_hashes package on crates.io records this commit; rust-bitcoin's packages are CC0-1.0",
  },
  "rust-dashcore-c6b13647c01f74b9/3905d94/crypto": {
    gap: "rust-dashcore's crates are not published on crates.io",
  },
  "rust-dashcore-c6b13647c01f74b9/3905d94/dash": {
    gap: "rust-dashcore's crates are not published on crates.io",
  },
  "rust-dashcore-c6b13647c01f74b9/3905d94/hashes": {
    gap: "rust-dashcore's crates are not published on crates.io",
  },
  "rust-dashcore-c6b13647c01f74b9/3905d94/key-wallet": {
    gap: "rust-dashcore's crates are not published on crates.io",
  },
  "rust-dashcore-c6b13647c01f74b9/3905d94/rpc-client": {
    gap: "rust-dashcore's crates are not published on crates.io",
  },
  "serde-wasm-bindgen-244abaadf2d18b53/0d3e1a8": {
    gap: "no serde-wasm-bindgen package on crates.io was published from this commit (0.6.0 to 0.6.5 checked)",
  },
});

/**
 * The crates whose packages carry no file of their license, which no other package of their
 * commit holds either: named here for the maintainer to add from their repositories.
 */
const PUBLISHED_WITHOUT_LICENSE = Object.freeze({
  "blst 0.3.17":
    "Apache-2.0; the package, the folder bindings/rust of github.com/supranational/blst at commit 54e6e55674722fc2797ebb4bbb71b26d881eb4b8, carries no license file (no version does)",
  "grovedb-bulk-append-tree 7.0.0":
    "MIT; the package, from github.com/dashpay/grovedb at commit 5a39eaafe677632273aaac930cfab1712758dd3f, carries no license file",
  "grovedb-element 7.0.0":
    "MIT; the package, from github.com/dashpay/grovedb at commit 5a39eaafe677632273aaac930cfab1712758dd3f, carries no license file",
  "grovedb-merk 7.0.0":
    "MIT; the package, from github.com/dashpay/grovedb at commit 5a39eaafe677632273aaac930cfab1712758dd3f, carries no license file",
  "grovedb-query 7.0.0":
    "MIT; the package, from github.com/dashpay/grovedb at commit 5a39eaafe677632273aaac930cfab1712758dd3f, carries no license file",
  "lhash 1.1.0":
    "BSL-1.0; the package, from github.com/DoumanAsh/lhash at commit 403834764cadd9c47928c5e70219fec1e1b10857, carries no license file (no version does)",
});

/** The installed @dashevo/wasm-sdk's folder, as the Evo SDK that the pages import finds it. */
function wasmSdkFolder(root) {
  return packageFolder("@dashevo/wasm-sdk", packageFolder("@dashevo/evo-sdk", root));
}

/** The WebAssembly that the pages embed, decoded as the SDK's loader decodes it. */
export function dashWasmSdkBytes(root = defaultRoot) {
  const loader = readFileSync(join(wasmSdkFolder(root), "dist/sdk.compressed.js"), "utf8");
  const payload = /const __WASM_COMPRESSED_BASE64 = '([A-Za-z0-9+/=]+)'/u.exec(loader)?.[1];
  if (payload === undefined) throw new Error("sdk.compressed.js holds no embedded WebAssembly.");
  return gunzipSync(Buffer.from(payload, "base64"));
}

const sortedSet = (items) => [...new Set(items)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

/**
 * The crate paths that `wasm` names: crates.io packages by name and version, the dashpay/platform
 * packages by folder, the git checkouts' crate folders, and the rustc commits of the standard
 * library.
 */
export function dashWasmSdkPaths(wasm) {
  const text = wasm.toString("latin1");
  const all = (pattern, format) => sortedSet([...text.matchAll(pattern)].map(format));
  return {
    registry: all(
      /index\.crates\.io-[0-9a-f]+\/([\w.+-]+?)-(\d+\.\d+\.\d+(?:[-+][\w.-]+)?)\//gu,
      ([, name, version]) => `${name} ${version}`,
    ),
    platform: all(/packages\/([a-z0-9-]+)\/src\//gu, ([, folder]) => folder),
    git: all(
      /checkouts\/([\w.-]+-[0-9a-f]{16})\/([0-9a-f]{7,40})\/((?:[\w.-]+\/)*?)src\//gu,
      ([, checkout, revision, folder]) =>
        [checkout, revision, folder.replace(/\/$/u, "")].filter(Boolean).join("/"),
    ),
    rustc: all(/\/rustc\/([0-9a-f]{40})\/library\//gu, ([, commit]) => commit),
  };
}

/** The line of the written file that names the WebAssembly it was written from. */
const WASM_LINE = /^WebAssembly SHA-256: ([0-9a-f]{64})$/mu;

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** The crate `key` ("name version") in the registry folder `registry`, with its license. */
function registryCrate(key, registry) {
  const [name, version] = key.split(" ");
  const folder = join(registry, `${name}-${version}`);
  const manifest = join(folder, "Cargo.toml");
  if (!existsSync(manifest)) throw new Error(`${key} is not in ${registry}.`);
  const license = /^\[package\][\s\S]*?^license = "([^"]+)"$/mu.exec(
    readFileSync(manifest, "utf8"),
  );
  if (license === null) throw new Error(`${key} names no license in its Cargo.toml.`);
  return { name, version, license: license[1], folder };
}

/** Requires the package of a git crate to come from the commit and folder the path names. */
function assertSameCommit(crate, path) {
  const vcs = JSON.parse(readFileSync(join(crate.folder, ".cargo_vcs_info.json"), "utf8"));
  const [, revision, ...folder] = path.split("/");
  if (!vcs.git?.sha1?.startsWith(revision) || (vcs.path_in_vcs ?? "") !== folder.join("/"))
    throw new Error(`${crate.name} ${crate.version} was not published from ${path}.`);
}

/** The text of notices/dash-wasm-sdk-LINKED_LICENSES.txt, from the crates in `registry`. */
export function dashWasmSdkLicensesText({ root = defaultRoot, registry }) {
  const sdk = JSON.parse(readFileSync(join(wasmSdkFolder(root), "package.json"), "utf8"));
  if (sdk.version !== PLATFORM_RELEASE)
    throw new Error(`@dashevo/wasm-sdk ${sdk.version} is not the release whose texts are kept.`);
  const wasm = dashWasmSdkBytes(root);
  const paths = dashWasmSdkPaths(wasm);
  for (const commit of paths.rustc)
    if (
      RUST_RELEASES[commit] === undefined ||
      !existsSync(resolve(root, rustLibraryNotice(RUST_RELEASES[commit])))
    )
      throw new Error(`The library notice of rustc ${commit} is not kept in notices/.`);
  const unknown = paths.git.filter((path) => GIT_CRATES[path] === undefined);
  if (unknown.length > 0) throw new Error(`Git crates not looked at: ${unknown.join(", ")}.`);
  const published = paths.git.filter((path) => GIT_CRATES[path].crate !== undefined);
  const crates = [
    ...paths.registry.map((key) => ({ ...registryCrate(key, registry), path: undefined })),
    ...published.map((path) => {
      const crate = { ...registryCrate(GIT_CRATES[path].crate, registry), path };
      assertSameCommit(crate, path);
      return crate;
    }),
  ].sort((a, b) => (`${a.name} ${a.version}` < `${b.name} ${b.version}` ? -1 : 1));
  const texts = new Map(crates.map((crate) => [crate, licenseTexts(crate, root)]));
  for (const crate of crates) {
    const key = `${crate.name} ${crate.version}`;
    const missing = texts.get(crate).length === 0 && crate.license !== "CC0-1.0";
    if (missing !== (PUBLISHED_WITHOUT_LICENSE[key] !== undefined))
      throw new Error(
        missing
          ? `${key} holds no file of its license.`
          : `${key} holds its license file now: drop it from the gaps.`,
      );
  }
  const gaps = [
    ...crates
      .filter((crate) => PUBLISHED_WITHOUT_LICENSE[`${crate.name} ${crate.version}`] !== undefined)
      .map(
        ({ name, version }) =>
          `${name} ${version}: ${PUBLISHED_WITHOUT_LICENSE[`${name} ${version}`]}`,
      ),
    ...paths.git
      .filter((path) => GIT_CRATES[path].gap !== undefined)
      .map((path) => `git checkout ${path}: ${GIT_CRATES[path].gap}`),
    `dashpay/platform ${PLATFORM_RELEASE}: ${DASH_PLATFORM_LICENSE.gap}`,
  ];
  const platform = paths.platform.map((folder) => `packages/${folder}`);
  const rule = "=".repeat(78);
  const parts = [
    `Licenses of the crates linked into the Dash WASM SDK's WebAssembly (@dashevo/wasm-sdk ${sdk.version})`,
    "",
    "Written by tooling/dash-wasm-sdk-licenses.mjs from the crates' own sources; do not edit it.",
    `WebAssembly SHA-256: ${sha256(wasm)}`,
    "The crates are those whose source paths the WebAssembly's panic messages name. A crate that",
    "never panics names none and may be missing; the complete set is in the Cargo.lock of",
    "dashpay/platform v5.1.1 (commit e7af551dec01c30683dfd231822d5c350628a95f), not read here.",
    "Of a crate offered under several licenses, MIT is taken where it is one of them.",
    "A crate under CC0-1.0 asks for no notice and is only listed.",
    ...paths.rustc.map(
      (commit) =>
        `Rust standard library: Rust ${RUST_RELEASES[commit]} (rustc ${commit}); its notices are Rust-${RUST_RELEASES[commit]}-library-NOTICE.html.`,
    ),
    "",
    "Not reproduced here, for the maintainer to add:",
    ...gaps.map((gap) => `- ${gap}.`),
    "",
    ...crates.map(
      (crate) =>
        `${crate.name} ${crate.version}: ${licensesOf(crate)}${crate.path === undefined ? "" : ` (git checkout ${crate.path})`}`,
    ),
    ...platform.map((folder) => `dashpay/platform ${folder}: ${DASH_PLATFORM_LICENSE.license}`),
    ...paths.git
      .filter((path) => GIT_CRATES[path].gap !== undefined)
      .map((path) => `git checkout ${path}: not reproduced`),
  ];
  for (const crate of crates) {
    if (texts.get(crate).length === 0) continue;
    parts.push("", rule, `${crate.name} ${crate.version}: ${licensesOf(crate)}`, rule);
    for (const { file, text } of texts.get(crate)) parts.push("", `--- ${file}`, "", text);
  }
  parts.push(
    "",
    rule,
    `dashpay/platform ${PLATFORM_RELEASE} (${platform.join(", ")}): ${DASH_PLATFORM_LICENSE.license}`,
    rule,
    "",
    `--- ${DASH_PLATFORM_LICENSE.source}`,
    "",
    suppliedText(root, DASH_PLATFORM_LICENSE),
  );
  // Some upstream texts end their lines with CRLF; the repository keeps LF (.gitattributes), so
  // the file written here equals the file checked out.
  return `${parts.join("\n")}\n`.replace(/\r\n?/gu, "\n");
}

/**
 * Refuses a written file that was not written from the installed WebAssembly, or that misses a
 * crate path or a standard library that the WebAssembly names; reads no crate.
 */
export function assertDashWasmSdkLicenses({ root = defaultRoot } = {}) {
  const output = resolve(root, DASH_WASM_SDK_LICENSES);
  const written = existsSync(output) ? readFileSync(output, "utf8") : "";
  const wasm = dashWasmSdkBytes(root);
  if (WASM_LINE.exec(written)?.[1] !== sha256(wasm))
    throw new Error(
      `${DASH_WASM_SDK_LICENSES} was not written from the installed Dash WASM SDK: run node tooling/dash-wasm-sdk-licenses.mjs --registry <folder>.`,
    );
  const paths = dashWasmSdkPaths(wasm);
  // Each path with the lines that list it: a git crate's either as a package or as a gap.
  const listed = [
    ...paths.registry.map((key) => [key, [`\n${key}: `]]),
    ...paths.platform.map((folder) => [
      `packages/${folder}`,
      [`\ndashpay/platform packages/${folder}: `],
    ]),
    ...paths.git.map((path) => [path, [`(git checkout ${path})`, `\ngit checkout ${path}: `]]),
    ...paths.rustc.map((commit) => [`rustc ${commit}`, [`(rustc ${commit})`]]),
  ];
  for (const [path, forms] of listed)
    if (!forms.some((form) => written.includes(form)))
      throw new Error(`${DASH_WASM_SDK_LICENSES} does not list ${path}.`);
  for (const commit of paths.rustc) {
    const release = RUST_RELEASES[commit];
    if (release === undefined || !existsSync(resolve(root, rustLibraryNotice(release))))
      throw new Error(`The library notice of rustc ${commit} is not kept in notices/.`);
  }
}

if (isMainScript(import.meta.url)) {
  const at = process.argv.indexOf("--registry");
  if (at < 0 || process.argv[at + 1] === undefined)
    throw new Error("Name the folder of the crates' sources: --registry <folder>.");
  writeFileSync(
    resolve(defaultRoot, DASH_WASM_SDK_LICENSES),
    dashWasmSdkLicensesText({ registry: resolve(process.argv[at + 1]) }),
  );
  console.log(`Wrote ${DASH_WASM_SDK_LICENSES}.`);
}
