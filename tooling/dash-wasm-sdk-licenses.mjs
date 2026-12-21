import { replaceFile } from "./replace-file.mjs";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import {
  compareVersions,
  compatibleSeries,
  featureClosure,
  matchesRequirement,
  parseVersion,
  readCargoManifest,
  requirementSeries,
  targetHolds,
} from "./cargo-rules.mjs";
import { DASH_PLATFORM_LICENSE, packageFolder } from "./javascript-licenses.mjs";
import { keptLicenseTexts, licensesOf, licenseTexts } from "./linked-licenses.mjs";
import { isMainScript } from "./run-script.mjs";

/**
 * The license texts of the Rust crates linked into the Dash WASM SDK's WebAssembly, which the
 * connected pages embed (@dashevo/wasm-sdk's dist/sdk.compressed.js: base64, then gzip), by
 * linked-licenses.mjs's rules (R68 build-text M-2). The npm package carries no Cargo.lock, so the
 * crates are those whose source paths the WebAssembly's panic messages name (crates.io packages,
 * the packages of the dashpay/platform release and git checkouts) and, as a crate that never
 * panics names none, the dependencies that the crates.io crates' Cargo.toml files name, followed
 * to the end with the features they ask of each other (R70 build-text L-1), with versions resolved
 * from their requirements where no path names one (R68 build-text M-2 (d)). The crates of the git
 * checkouts and the license files that their repositories hold are named here (GIT_CRATES), from
 * the Cargo.lock of dashpay/platform v5.1.2; the exact versions it gives the resolved crates, and
 * the dependencies of the platform's packages and git checkouts, are not read from it. The
 * WebAssembly links the standard library of another Rust than this project's, whose notice ships
 * beside it.
 *
 *   node tooling/dash-wasm-sdk-licenses.mjs --registry <folder>
 *       writes notices/dash-wasm-sdk-LINKED_LICENSES.txt from the crates in <folder>/<name>-<version>/,
 *       the layout of a Cargo registry's src folder (each crate's Cargo.toml, .cargo_vcs_info.json
 *       and license files are enough), and from <folder>/index/<name>, the crates.io sparse index
 *       file (index.crates.io) of each dependency whose version is resolved; it names what is missing
 *
 * verify-project-facts.mjs, and so `pnpm check`, runs the check offline: the file must be written
 * from the installed WebAssembly and unchanged since, hold every crate path it names, and hold the
 * license text of each crate it lists.
 */

const defaultRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

/** The written file, released as dash-wasm-sdk-LINKED_LICENSES.txt. */
export const DASH_WASM_SDK_LICENSES = "notices/dash-wasm-sdk-LINKED_LICENSES.txt";

/** The release of dashpay/platform whose packages the texts below were looked at for. */
const PLATFORM_RELEASE = "5.1.2";

/**
 * When @dashevo/wasm-sdk 5.1.2 was published (registry.npmjs.org/@dashevo/wasm-sdk, its `time`):
 * a dependency whose version no path names takes the newest version that crates.io had by then.
 */
const SDK_PUBLISHED = "2026-12-18T14:24:55.696Z";

/**
 * The configuration of the WebAssembly's target, wasm32-unknown-unknown, that a dependency's
 * `cfg(...)` can ask for. Its target features are those of the WebAssembly's own target_features
 * section. Any other name or key, such as a cfg that only RUSTFLAGS set, is not known here, and a
 * dependency under it is taken, so that none is passed over.
 */
const WASM_TARGET = Object.freeze({
  triple: "wasm32-unknown-unknown",
  values: {
    panic: ["abort"],
    target_abi: [""],
    target_arch: ["wasm32"],
    target_endian: ["little"],
    target_env: [""],
    target_family: ["wasm"],
    target_feature:
      "bulk-memory bulk-memory-opt multivalue mutable-globals nontrapping-fptoint reference-types sign-ext simd128".split(
        " ",
      ),
    target_has_atomic: ["8", "16", "32", "64", "ptr"],
    target_os: ["unknown"],
    target_pointer_width: ["32"],
    target_vendor: ["unknown"],
  },
  names: { test: false, unix: false, windows: false },
});

/** Whether `target` of a Cargo.toml's [target.<target>] tables is the WebAssembly's (targetHolds). */
export const wasmTargetHolds = (target) => targetHolds(target, WASM_TARGET);

/**
 * The Rust release of each rustc commit that the WebAssembly's standard library paths name, read
 * from static.rust-lang.org/dist/channel-rust-1.98.1.toml, with its library notice.
 */
const RUST_RELEASES = Object.freeze({
  "48a229ceaefd4985c50990b14116b6d856af0985": "1.98.1",
});
export const rustLibraryNotice = (release) => `notices/rust-${release}-library-NOTICE.html`;

/** A git crate that no crates.io package stands for, with the license its Cargo.toml names. */
const gitCrate = (crate, license, repository, commit, files) =>
  Object.freeze({
    crate,
    license,
    kept: {
      repository,
      commit,
      folder: `${repository.split("/").slice(1).join("-")}-${commit.slice(0, 7)}`,
      files,
    },
  });
const BASE_SDK = ["github.com/dashpay/base-sdk", "89828032b6be3341cafda0ce433c010a23217b39"];
const GROVEDB = ["github.com/dashpay/grovedb", "5a39eaafe677632273aaac930cfab1712758dd3f"];
const RUST_BITCOIN = [
  "github.com/rust-bitcoin/rust-bitcoin",
  "7ba35c7c1dd63892bfb9c9395bbd80e2ab5df516",
];
const RUST_DASHCORE = [
  "github.com/dashpay/rust-dashcore",
  "3905d948198365bf2a2316e24ad26488a3fd9487",
];

/**
 * The git checkouts' crate folders, by checkout, revision and folder as the paths name them: the
 * crates.io package published from the same commit and folder, whose sources stand for it, or the
 * crate the folder holds at the commit that the Cargo.lock of dashpay/platform v5.1.2 pins
 * (github.com/dashpay/platform at e3e594cec3c711c499b503353fe64d1d5d130ed6), with its license and
 * the license files of its repository at that commit, kept in tooling/linked-license-texts/. A
 * crate under CC0-1.0 needs none. A checkout not listed here is refused until it is looked at.
 */
const GIT_CRATES = Object.freeze({
  "base-sdk-bc5b311133250857/8982803/pkgs/pkc": gitCrate(
    "dash-pkc 0.2.0-beta",
    "MIT",
    ...BASE_SDK,
    ["pkgs/pkc/LICENSE"],
  ),
  "base-sdk-bc5b311133250857/8982803/pkgs/types": gitCrate(
    "dash-types 0.2.0-beta",
    "MIT",
    ...BASE_SDK,
    ["pkgs/types/LICENSE"],
  ),
  "grovedb-56f0eb1e3c96989f/5a39eaa/grovedb": gitCrate("grovedb 7.0.0", "MIT", ...GROVEDB, [
    "LICENSE.md",
  ]),
  "grovedb-56f0eb1e3c96989f/5a39eaa/grovedb-bulk-append-tree": {
    crate: "grovedb-bulk-append-tree 7.0.0",
  },
  "grovedb-56f0eb1e3c96989f/5a39eaa/grovedb-element": { crate: "grovedb-element 7.0.0" },
  "grovedb-56f0eb1e3c96989f/5a39eaa/grovedb-merkle-mountain-range": {
    crate: "grovedb-merkle-mountain-range 7.0.0",
  },
  "grovedb-56f0eb1e3c96989f/5a39eaa/grovedb-query": { crate: "grovedb-query 7.0.0" },
  "grovedb-56f0eb1e3c96989f/5a39eaa/merk": { crate: "grovedb-merk 7.0.0" },
  "jsonschema-rs-952d106316a5a6f8/aacc1ab/jsonschema": gitCrate(
    "jsonschema 0.18.0",
    "MIT",
    "github.com/dashpay/jsonschema-rs",
    "aacc1ab5140daac30eb65d376852f01f5381979d",
    ["LICENSE"],
  ),
  // The repository holds no license file at this commit: abci/Cargo.toml names Apache-2.0 (its
  // README names MIT and links a LICENSE.md that is not there), whose text is the SPDX License
  // List's.
  "rs-tenderdash-abci-095393027ed5b7c8/80b946e/abci": gitCrate(
    "tenderdash-abci 2.0.0-dev.2",
    "Apache-2.0",
    "github.com/spdx/license-list-data",
    "31ba1a50e5397e00a304dbadc76531740e89ee48",
    ["text/Apache-2.0.txt"],
  ),
  "rust-bitcoin-6f6753463a966952/7ba35c7/base58": gitCrate(
    "base58ck 0.5.0",
    "CC0-1.0",
    ...RUST_BITCOIN,
    [],
  ),
  "rust-bitcoin-6f6753463a966952/7ba35c7/hashes": gitCrate(
    "bitcoin_hashes 1.2.0",
    "CC0-1.0",
    ...RUST_BITCOIN,
    [],
  ),
  "rust-dashcore-c6b13647c01f74b9/3905d94/crypto": gitCrate(
    "dashcore-crypto 0.46.1",
    "CC0-1.0",
    ...RUST_DASHCORE,
    [],
  ),
  "rust-dashcore-c6b13647c01f74b9/3905d94/dash": gitCrate(
    "dashcore 0.46.1",
    "CC0-1.0",
    ...RUST_DASHCORE,
    [],
  ),
  "rust-dashcore-c6b13647c01f74b9/3905d94/hashes": gitCrate(
    "dashcore_hashes 0.46.1",
    "CC0-1.0",
    ...RUST_DASHCORE,
    [],
  ),
  "rust-dashcore-c6b13647c01f74b9/3905d94/key-wallet": gitCrate(
    "key-wallet 0.46.1",
    "CC0-1.0",
    ...RUST_DASHCORE,
    [],
  ),
  "rust-dashcore-c6b13647c01f74b9/3905d94/rpc-client": gitCrate(
    "dashcore-rpc 0.46.1",
    "CC0-1.0",
    ...RUST_DASHCORE,
    [],
  ),
  "serde-wasm-bindgen-244abaadf2d18b53/0d3e1a8": gitCrate(
    "serde-wasm-bindgen 0.5.0",
    "MIT",
    "github.com/dashpay/serde-wasm-bindgen",
    "0d3e1a8ff058b400bab3a8ececd2fb9581e8c287",
    ["LICENSE"],
  ),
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
  const file = join(folder, "Cargo.toml");
  if (!existsSync(file)) throw new Error(`${key} is not in ${registry}.`);
  const manifest = readCargoManifest(readFileSync(file, "utf8"));
  if (typeof manifest.package?.license !== "string")
    throw new Error(`${key} names no license in its Cargo.toml.`);
  return { name, version, license: manifest.package.license, folder, manifest };
}

/**
 * The crates.io crates that `manifest` makes a crate link into the WebAssembly when the features
 * `asked` of it are on, each with its requirement and the features asked of it: its normal
 * dependencies, of every target, of the WebAssembly's and of a cfg not known here
 * (wasmTargetHolds), the optional ones only where those features turn them on (featureClosure).
 * A dependency is asked for its default features unless its entry turns them off.
 */
function linkedDependencies(manifest, asked) {
  const tables = [
    manifest.dependencies,
    ...Object.entries(manifest.target ?? {})
      .filter(([target]) => wasmTargetHolds(target) !== false)
      .map(([, tables]) => tables.dependencies),
  ];
  const entries = tables
    .flatMap((table) => Object.entries(table ?? {}))
    .map(([key, entry]) => [key, typeof entry === "string" ? { version: entry } : entry]);
  const optional = new Set(
    entries.filter(([, entry]) => entry.optional === true).map(([key]) => key),
  );
  const { dependencies, asks } = featureClosure(manifest.features ?? {}, asked, optional);
  return entries
    .filter(([key, entry]) => entry.optional !== true || dependencies.has(key))
    .map(([key, entry]) => {
      if (typeof entry.version !== "string" || entry.registry !== undefined)
        throw new Error(`The dependency ${key} names no crates.io version.`);
      const defaults = entry["default-features"] !== false && entry.default_features !== false;
      return {
        name: entry.package ?? key,
        requirement: entry.version,
        features: [
          ...(entry.features ?? []),
          ...(defaults ? ["default"] : []),
          ...(asks.get(key) ?? []),
        ],
      };
    });
}

/**
 * The newest version of `name` that matches `requirement`, that crates.io had published when the
 * SDK was published, and whose own dependencies admit the version of each crate that a path names
 * in their series, as the lock holds that one (web-sys asks for its own wasm-bindgen exactly): its
 * sparse index file in `registry`/index lists the versions with their dependencies. A yanked
 * version counts too, as the index does not say when it was yanked: crates yank whole series long
 * after Cargo locked them (pin-project-lite 0.2.12 to 0.2.18). Undefined while the file is missing.
 */
function resolvedVersion(name, requirement, registry, named) {
  const file = join(registry, "index", name);
  if (!existsSync(file)) return undefined;
  const linked = (dependency) =>
    (dependency.kind ?? "normal") === "normal" &&
    dependency.optional !== true &&
    ((dependency.target ?? null) === null || wasmTargetHolds(dependency.target) !== false);
  const admits = (entry) =>
    entry.deps.filter(linked).every((dependency) => {
      const series = requirementSeries(dependency.req);
      return named.every(
        (crate) =>
          crate.name !== (dependency.package ?? dependency.name) ||
          compatibleSeries(parseVersion(crate.version).numbers) !== series ||
          matchesRequirement(dependency.req, crate.version),
      );
    });
  const version = readFileSync(file, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
    .filter(
      (entry) =>
        Date.parse(entry.pubtime) <= Date.parse(SDK_PUBLISHED) &&
        matchesRequirement(requirement, entry.vers) &&
        admits(entry),
    )
    .map((entry) => entry.vers)
    .sort(compareVersions)
    .at(-1);
  if (version === undefined) throw new Error(`No ${name} by ${SDK_PUBLISHED} fits ${requirement}.`);
  return version;
}

/**
 * The crates.io crates that the crates.io crates `named` depend on (linkedDependencies), and those
 * in turn, which no path names: each with the requirement it was resolved from and the crate that
 * asked for it. A crate's features are those that the crates.io crates here ask of it, as Cargo
 * unifies them, and a crate is read again when they grow; the features that the git checkouts and
 * the dashpay/platform packages ask for are their lock's to tell. A proc-macro crate runs in the
 * build and is not linked, so it is left out with its own dependencies. Refuses, naming each,
 * crates and index files that `registry` misses.
 */
function dependencyCrates(named, registry) {
  const known = [...named];
  const features = new Map(known.map((crate) => [crate, new Set()]));
  // The git crates' own dependencies are the platform's lock's to tell, as the platform's are.
  const waiting = named.filter((crate) => crate.path === undefined);
  const missing = new Set();
  while (waiting.length > 0) {
    const crate = waiting.shift();
    for (const dependency of linkedDependencies(crate.manifest, features.get(crate))) {
      const { name, requirement } = dependency;
      let found = known.find(
        (other) => other.name === name && matchesRequirement(requirement, other.version),
      );
      if (found === undefined) {
        const version = resolvedVersion(name, requirement, registry, named);
        if (version === undefined || !existsSync(join(registry, `${name}-${version}`))) {
          missing.add(version === undefined ? `index/${name}` : `${name}-${version}/`);
          continue;
        }
        found = {
          ...registryCrate(`${name} ${version}`, registry),
          path: undefined,
          resolved: { requirement, by: `${crate.name} ${crate.version}` },
        };
        const library = found.manifest.lib ?? {};
        found.procedural = library["proc-macro"] === true || library.proc_macro === true;
        known.push(found);
        features.set(found, new Set());
        if (!found.procedural) waiting.push(found);
      }
      const on = features.get(found);
      const before = on.size;
      for (const feature of dependency.features) on.add(feature);
      const follows = found.path === undefined && found.procedural !== true;
      if (on.size > before && follows && !waiting.includes(found)) waiting.push(found);
    }
  }
  if (missing.size > 0) throw new Error(`Not in ${registry}: ${sortedSet(missing).join(", ")}.`);
  return known.filter((crate) => crate.resolved !== undefined && !crate.procedural);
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
  const fromRegistry = paths.git.filter((path) => GIT_CRATES[path].kept === undefined);
  const named = [
    ...paths.registry.map((key) => ({ ...registryCrate(key, registry), path: undefined })),
    ...fromRegistry.map((path) => {
      const crate = { ...registryCrate(GIT_CRATES[path].crate, registry), path };
      assertSameCommit(crate, path);
      return crate;
    }),
  ];
  const keptGit = paths.git
    .filter((path) => GIT_CRATES[path].kept !== undefined)
    .map((path) => {
      const { crate, license, kept } = GIT_CRATES[path];
      const [name, version] = crate.split(" ");
      return { name, version, license, path, texts: keptLicenseTexts(kept, root) };
    });
  const crates = [...named, ...dependencyCrates(named, registry), ...keptGit].sort((a, b) =>
    `${a.name} ${a.version}` < `${b.name} ${b.version}` ? -1 : 1,
  );
  const texts = new Map(crates.map((crate) => [crate, crate.texts ?? licenseTexts(crate, root)]));
  for (const crate of crates)
    if (texts.get(crate).length === 0 && crate.license !== "CC0-1.0")
      throw new Error(`${crate.name} ${crate.version} holds no file of its license.`);
  const platform = paths.platform.map((folder) => `packages/${folder}`);
  const rule = "=".repeat(78);
  const parts = [
    `Licenses of the crates linked into the Dash WASM SDK's WebAssembly (@dashevo/wasm-sdk ${sdk.version})`,
    "",
    "Written by tooling/dash-wasm-sdk-licenses.mjs from the crates' own sources; do not edit it.",
    `WebAssembly SHA-256: ${sha256(wasm)}`,
    "The crates are those whose source paths the WebAssembly's panic messages name, and the",
    "dependencies that the Cargo.toml of each crates.io crate here names, followed to the end:",
    "the normal ones of every target, of wasm32-unknown-unknown and of a cfg that only the",
    "build's flags could set, the optional ones where the features that the crates.io crates here",
    "ask of each other turn them on; a proc-macro crate runs in the build and is not linked.",
    "Where no path names the version of such a dependency, it is the newest that matches",
    `the requirement, of those that crates.io had published when @dashevo/wasm-sdk ${sdk.version} was`,
    `(${SDK_PUBLISHED}), yanked since or not, whose own dependencies take the versions that`,
    "the paths name; the list marks it as resolved, not read from the lock.",
    "Not followed here are the dependencies of the git checkouts and of the dashpay/platform",
    `packages, and the features they ask for. The Cargo.lock of dashpay/platform v${PLATFORM_RELEASE} (commit`,
    `${DASH_PLATFORM_LICENSE.commit}) holds those and the exact versions of the resolved`,
    "ones; it was read only for the crates and commits of the git checkouts.",
    "A license file that a package or git checkout lacks is taken from its repository at the",
    "commit named beside it, or from the SPDX License List where the repository holds none.",
    "Of a crate offered under several licenses, MIT is taken where it is one of them.",
    "A crate under CC0-1.0 asks for no notice and is only listed.",
    ...paths.rustc.map(
      (commit) =>
        `Rust standard library: Rust ${RUST_RELEASES[commit]} (rustc ${commit}); its notices are Rust-${RUST_RELEASES[commit]}-library-NOTICE.html.`,
    ),
    "",
    ...crates.map((crate) => {
      const from =
        crate.path !== undefined
          ? ` (git checkout ${crate.path})`
          : crate.resolved !== undefined
            ? ` (resolved from ${crate.resolved.by}'s requirement "${crate.resolved.requirement}", not read from the lock)`
            : "";
      return `${crate.name} ${crate.version}: ${licensesOf(crate)}${from}`;
    }),
    ...platform.map((folder) => `dashpay/platform ${folder}: ${DASH_PLATFORM_LICENSE.license}`),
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
  );
  for (const { file, text } of keptLicenseTexts(DASH_PLATFORM_LICENSE, root))
    parts.push("", `--- ${file}`, "", text);
  // Some upstream texts end their lines with CRLF; the repository keeps LF (.gitattributes), so
  // the file written here equals the file checked out.
  return withContentsLine(`${parts.join("\n")}\n`.replace(/\r\n?/gu, "\n"));
}

/**
 * The line that pins what the writer wrote, after the WebAssembly line: the SHA-256 of the file
 * without it. A text replaced, or a crate's list line and text removed together, by hand after the
 * writer ran no longer matches it (R70 build-text, the residual of R69 build-text L-1).
 */
const CONTENTS_LINE = /^Contents SHA-256: ([0-9a-f]{64})\n/mu;

function withContentsLine(text) {
  return text.replace(
    /^(WebAssembly SHA-256: [0-9a-f]{64}\n)/mu,
    `$1Contents SHA-256: ${sha256(text)}\n`,
  );
}

/** A line of the written file's list that names a crate, with its name and version. */
const CRATE_LINE = /^([\w.+-]+ \d+\.\d+\.\d+(?:[-+][\w.+-]*)?): (.*)$/u;

/**
 * Refuses a written file that was not written from the installed WebAssembly, that was changed
 * after the writer ran (its contents line), that misses in its list a crate path or a standard
 * library that the WebAssembly names, or that lacks the license text of a crate it lists, unless
 * the crate is under CC0 alone (R69 build-text L-1); reads no crate. A file written again by hand
 * with a new contents line passes what its list and texts still hold: only the writer, with the
 * crates, can tell a crate that no path names is missing.
 */
export function assertDashWasmSdkLicenses({ root = defaultRoot } = {}) {
  const output = resolve(root, DASH_WASM_SDK_LICENSES);
  const written = existsSync(output) ? readFileSync(output, "utf8") : "";
  const wasm = dashWasmSdkBytes(root);
  if (WASM_LINE.exec(written)?.[1] !== sha256(wasm))
    throw new Error(
      `${DASH_WASM_SDK_LICENSES} was not written from the installed Dash WASM SDK: run node tooling/dash-wasm-sdk-licenses.mjs --registry <folder>.`,
    );
  if (CONTENTS_LINE.exec(written)?.[1] !== sha256(written.replace(CONTENTS_LINE, "")))
    throw new Error(
      `${DASH_WASM_SDK_LICENSES} is not what the writer wrote: run node tooling/dash-wasm-sdk-licenses.mjs --registry <folder>.`,
    );
  // The header and the list come before the first text, each text after a line that names it
  // between two rules, as dashWasmSdkLicensesText writes them.
  const rule = "=".repeat(78);
  const [head, ...sections] = written.split(`\n\n${rule}\n`);
  const list = head.split("\n\n").at(-1).split("\n");
  const texts = sections.map((section) => {
    const [heading, below, ...body] = section.split("\n");
    // Each file's text follows its "--- <file>" line, and none may be empty.
    const files = `\n${body.join("\n")}`.split(/\n--- [^\n]*\n/u);
    const filled =
      below === rule &&
      files.length > 1 &&
      files[0].trim() === "" &&
      files.slice(1).every((text) => text.trim() !== "");
    return { heading, filled };
  });
  const paths = dashWasmSdkPaths(wasm);
  // Each path with the list's lines that may name it: a git crate's after its crate.
  const listed = [
    ...paths.registry.map((key) => [key, [`${key}: `]]),
    ...paths.platform.map((folder) => [
      `packages/${folder}`,
      [`dashpay/platform packages/${folder}: `],
    ]),
    ...paths.git.map((path) => [path, [undefined, ` (git checkout ${path})`]]),
  ];
  for (const [path, [start, end]] of listed)
    if (
      !list.some(
        (line) =>
          (start !== undefined && line.startsWith(start)) ||
          (end !== undefined && line.endsWith(end)),
      )
    )
      throw new Error(`${DASH_WASM_SDK_LICENSES} does not list ${path}.`);
  for (const line of list) {
    const [, key, licenses] = CRATE_LINE.exec(line) ?? [];
    if (key === undefined) continue;
    if (/^CC0-1\.0(?: \(|$)/u.test(licenses)) continue;
    if (
      !texts.some(
        ({ heading, filled }) =>
          filled &&
          heading.startsWith(`${key}: `) &&
          (line === heading || line.startsWith(`${heading} (`)),
      )
    )
      throw new Error(`${DASH_WASM_SDK_LICENSES} holds no license text of ${key}.`);
  }
  if (
    !texts.some(
      ({ heading, filled }) =>
        heading.startsWith(`dashpay/platform ${PLATFORM_RELEASE} (`) && filled,
    )
  )
    throw new Error(`${DASH_WASM_SDK_LICENSES} holds no license text of dashpay/platform.`);
  for (const commit of paths.rustc) {
    const release = RUST_RELEASES[commit];
    if (!head.includes(`(rustc ${commit})`))
      throw new Error(`${DASH_WASM_SDK_LICENSES} does not list rustc ${commit}.`);
    if (release === undefined || !existsSync(resolve(root, rustLibraryNotice(release))))
      throw new Error(`The library notice of rustc ${commit} is not kept in notices/.`);
  }
}

if (isMainScript(import.meta.url)) {
  const at = process.argv.indexOf("--registry");
  if (at < 0 || process.argv[at + 1] === undefined)
    throw new Error("Name the folder of the crates' sources: --registry <folder>.");
  replaceFile(
    resolve(defaultRoot, DASH_WASM_SDK_LICENSES),
    dashWasmSdkLicensesText({ registry: resolve(process.argv[at + 1]) }),
  );
  console.log(`Wrote ${DASH_WASM_SDK_LICENSES}.`);
}
