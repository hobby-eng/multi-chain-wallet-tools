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
 * crates are those whose source paths the WebAssembly's panic messages name (crates.io packages,
 * the packages of the dashpay/platform release and git checkouts) and, as a crate that never
 * panics names none, the dependencies that the crates.io crates' Cargo.toml files name, followed
 * to the end, with versions resolved from their requirements where no path names one (R68
 * build-text M-2 (d)). The Cargo.lock of dashpay/platform v5.1.1, not read here, would give those versions and
 * the dependencies of the platform's packages and git checkouts. The WebAssembly links the
 * standard library of another Rust than this project's, whose notice ships beside it.
 *
 *   node tooling/dash-wasm-sdk-licenses.mjs --registry <folder>
 *       writes notices/dash-wasm-sdk-LINKED_LICENSES.txt from the crates in <folder>/<name>-<version>/,
 *       the layout of a Cargo registry's src folder (each crate's Cargo.toml, .cargo_vcs_info.json
 *       and license files are enough), and from <folder>/index/<name>, the crates.io sparse index
 *       file (index.crates.io) of each dependency whose version is resolved; it names what is missing
 *
 * verify-project-facts.mjs, and so `pnpm check`, runs the check offline: the file must be written
 * from the installed WebAssembly, hold every crate path it names, and hold the license text of each
 * crate it lists.
 */

const defaultRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

/** The written file, released as dash-wasm-sdk-LINKED_LICENSES.txt. */
export const DASH_WASM_SDK_LICENSES = "notices/dash-wasm-sdk-LINKED_LICENSES.txt";

/** The release of dashpay/platform whose packages the texts below were looked at for. */
const PLATFORM_RELEASE = "5.1.1";

/**
 * When @dashevo/wasm-sdk 5.1.1 was published (registry.npmjs.org/@dashevo/wasm-sdk, its `time`):
 * a dependency whose version no path names takes the newest version that crates.io had by then.
 */
const SDK_PUBLISHED = "2026-11-27T15:37:38.308Z";

/**
 * The configuration of the WebAssembly's target, wasm32-unknown-unknown, that a dependency's
 * `cfg(...)` can ask for. Its target features are those of the WebAssembly's own target_features
 * section. Any other name or key, such as a cfg that only RUSTFLAGS set, is not known here, and a
 * dependency under it is taken, so that none is passed over.
 */
const WASM_TARGET = Object.freeze({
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

/**
 * The Rust release of each rustc commit that the WebAssembly's standard library paths name, read
 * from static.rust-lang.org/dist/channel-rust-1.98.1.toml, with its library notice.
 */
const RUST_RELEASES = Object.freeze({
  "48a229ceaefd4985c50990b14116b6d856af0985": "1.98.1",
});
export const rustLibraryNotice = (release) => `notices/rust-${release}-library-NOTICE.html`;

const RUST_DASHCORE = { gap: "rust-dashcore's crates are not published on crates.io" };
const BASE_SDK = {
  gap: "its crate name and repository are not known here, only the checkout folder",
};

/**
 * The git checkouts' crate folders, by checkout, revision and folder as the paths name them: the
 * crates.io package published from the same commit and folder, whose sources stand for it, or why
 * none does. A checkout not listed here is refused until it is looked at.
 */
const GIT_CRATES = Object.freeze({
  "base-sdk-bc5b311133250857/8982803/pkgs/pkc": BASE_SDK,
  "base-sdk-bc5b311133250857/8982803/pkgs/types": BASE_SDK,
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
  "rust-dashcore-c6b13647c01f74b9/3905d94/crypto": RUST_DASHCORE,
  "rust-dashcore-c6b13647c01f74b9/3905d94/dash": RUST_DASHCORE,
  "rust-dashcore-c6b13647c01f74b9/3905d94/hashes": RUST_DASHCORE,
  "rust-dashcore-c6b13647c01f74b9/3905d94/key-wallet": RUST_DASHCORE,
  "rust-dashcore-c6b13647c01f74b9/3905d94/rpc-client": RUST_DASHCORE,
  "serde-wasm-bindgen-244abaadf2d18b53/0d3e1a8": {
    gap: "no serde-wasm-bindgen package on crates.io was published from this commit (0.6.0 to 0.6.5 checked)",
  },
});

const GROVEDB_PACKAGE =
  "MIT; the package, from github.com/dashpay/grovedb at commit 5a39eaafe677632273aaac930cfab1712758dd3f, carries no license file";

/**
 * The crates whose packages carry no file of their license, which no other package of their
 * commit holds either: named here for the maintainer to add from their repositories.
 */
const PUBLISHED_WITHOUT_LICENSE = Object.freeze({
  "blst 0.3.17":
    "Apache-2.0; the package, the folder bindings/rust of github.com/supranational/blst at commit 54e6e55674722fc2797ebb4bbb71b26d881eb4b8, carries no license file (no version does)",
  "grovedb-bulk-append-tree 7.0.0": GROVEDB_PACKAGE,
  "grovedb-element 7.0.0": GROVEDB_PACKAGE,
  "grovedb-merk 7.0.0": GROVEDB_PACKAGE,
  "grovedb-query 7.0.0": GROVEDB_PACKAGE,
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

/**
 * The tables of a Cargo.toml as cargo writes it into a package: tables and arrays of tables, dotted
 * and quoted keys, strings, booleans, numbers, arrays and inline tables. Anything else is refused,
 * so that no dependency is passed over unread.
 */
export function readCargoManifest(text) {
  let at = 0;
  const fail = (what) => {
    throw new Error(`Cargo.toml holds ${what} at line ${text.slice(0, at).split("\n").length}.`);
  };
  const space = (lines) => {
    for (;;) {
      if (text[at] === "#") while (at < text.length && text[at] !== "\n") at += 1;
      else if (" \t\r".includes(text[at] ?? "x") || (lines && text[at] === "\n")) at += 1;
      else return;
    }
  };
  const token = (pattern) => {
    pattern.lastIndex = at;
    const found = pattern.exec(text)?.[0];
    if (found !== undefined) at += found.length;
    return found;
  };
  const string = () => {
    const quote = text[at];
    const close = text.startsWith(quote.repeat(3), at) ? quote.repeat(3) : quote;
    at += close.length;
    if (close.length === 3) token(/\r?\n/y);
    let value = "";
    for (;;) {
      // A multi-line string may end in up to two quotes of its own before its closing three.
      if (text.startsWith(close, at) && !(close.length === 3 && text.startsWith(close + quote, at)))
        break;
      if (at >= text.length || (close.length === 1 && text[at] === "\n")) fail("an open string");
      const char = text[at++];
      if (char !== "\\" || quote === "'") value += char;
      else if (text[at] === "u" || text[at] === "U") {
        const digits = text[at] === "u" ? 4 : 8;
        value += String.fromCodePoint(Number.parseInt(text.slice(at + 1, at + 1 + digits), 16));
        at += 1 + digits;
      } else if (close.length === 3 && /\s/u.test(text[at])) token(/\s+/y);
      else if ('btnfr"\\'.includes(text[at])) value += JSON.parse(`"\\${text[at++]}"`);
      else fail("an unknown escape");
    }
    at += close.length;
    return value;
  };
  const keys = () => {
    const path = [];
    for (;;) {
      space(false);
      const key = text[at] === '"' || text[at] === "'" ? string() : token(/[\w-]+/y);
      if (key === undefined) fail("a key it does not read");
      path.push(key);
      space(false);
      if (text[at] !== ".") return path;
      at += 1;
    }
  };
  /** The table at `path` below `table`, made where missing; the last of an array of tables. */
  const tableAt = (table, path, append = false) =>
    path.reduce((parent, key, index) => {
      const last = index === path.length - 1;
      if (last && append) return (parent[key] ??= []).push({}) && parent[key].at(-1);
      parent[key] ??= {};
      if (typeof parent[key] !== "object") fail(`the value ${key} as a table`);
      return Array.isArray(parent[key]) ? parent[key].at(-1) : parent[key];
    }, table);
  const assign = (table, path) => {
    space(false);
    if (text[at] !== "=") fail("a key without a value");
    at += 1;
    const parent = tableAt(table, path.slice(0, -1));
    if (Object.hasOwn(parent, path.at(-1))) fail(`the key ${path.at(-1)} twice`);
    parent[path.at(-1)] = value();
  };
  const value = () => {
    space(false);
    if (text[at] === '"' || text[at] === "'") return string();
    if (text[at] === "[" || text[at] === "{") {
      const [array, end] = text[at] === "[" ? [[], "]"] : [{}, "}"];
      at += 1;
      for (;;) {
        space(true);
        if (text[at] === end) break;
        if (Array.isArray(array)) array.push(value());
        else assign(array, keys());
        space(true);
        if (text[at] === ",") at += 1;
        else if (text[at] !== end) fail(`an open ${end === "]" ? "array" : "inline table"}`);
      }
      at += 1;
      return array;
    }
    const scalar = token(/[\w.:+-]+/y);
    if (scalar === undefined) fail("a value it does not read");
    return scalar === "true" ? true : scalar === "false" ? false : scalar;
  };
  const manifest = {};
  let table = manifest;
  for (;;) {
    space(true);
    if (at >= text.length) return manifest;
    if (text[at] === "[") {
      const append = text[at + 1] === "[";
      at += append ? 2 : 1;
      const path = keys();
      if (!text.startsWith(append ? "]]" : "]", at)) fail("an open table header");
      at += append ? 2 : 1;
      table = tableAt(manifest, path, append);
    } else assign(table, keys());
    space(false);
    if (at < text.length && text[at] !== "\n") fail("text after a value");
  }
}

/**
 * Whether the target `target` of a Cargo.toml's [target.<target>] tables is the WebAssembly's:
 * true, false, or undefined where a cfg it asks for is not known (WASM_TARGET).
 */
export function wasmTargetHolds(target) {
  if (!target.startsWith("cfg(")) return target === "wasm32-unknown-unknown";
  let at = 0;
  const fail = () => {
    throw new Error(`The target ${target} is not a cfg expression.`);
  };
  const token = (pattern) => {
    pattern.lastIndex = at;
    const found = pattern.exec(target);
    if (found === null) fail();
    at += found[0].length;
    return found;
  };
  const predicate = () => {
    const [, name] = token(/\s*([A-Za-z_]\w*)\s*/y);
    if (target[at] === "(") {
      at += 1;
      const operands = [];
      while (token(/\s*/y) && target[at] !== ")") {
        operands.push(predicate());
        token(/\s*,?/y);
      }
      at += 1;
      if (name === "not" && operands.length === 1)
        return operands[0] === undefined ? undefined : !operands[0];
      if (name === "cfg" && operands.length === 1) return operands[0];
      const [decided, otherwise] = { all: [false, true], any: [true, false] }[name] ?? fail();
      if (operands.includes(decided)) return decided;
      return operands.includes(undefined) ? undefined : otherwise;
    }
    if (target[at] === "=") {
      const [, value] = token(/=\s*"([^"]*)"\s*/y);
      return Object.hasOwn(WASM_TARGET.values, name)
        ? WASM_TARGET.values[name].includes(value)
        : undefined;
    }
    return Object.hasOwn(WASM_TARGET.names, name) ? WASM_TARGET.names[name] : undefined;
  };
  const holds = predicate();
  if (at !== target.length) fail();
  return holds;
}

/** A version's numbers and its pre-release identifiers, without its build metadata. */
function parseVersion(version) {
  const parts = /^(\d+)\.(\d+)\.(\d+)(?:-([\w.-]+))?(?:\+[\w.-]+)?$/u.exec(version);
  if (parts === null) throw new Error(`${version} is not a version.`);
  return { numbers: parts.slice(1, 4).map(Number), pre: parts[4]?.split(".") ?? [] };
}

/** Semver's order of pre-releases: none is above any, then identifier by identifier. */
function comparePre(a, b) {
  if (a.length === 0 || b.length === 0) return b.length - a.length;
  for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
    const [x, y] = [a[index], b[index]];
    if (x === y) continue;
    const [numericX, numericY] = [/^\d+$/u.test(x), /^\d+$/u.test(y)];
    if (numericX && numericY) return Number(x) - Number(y);
    if (numericX !== numericY) return numericX ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return a.length - b.length;
}

function compareVersions(a, b) {
  const [x, y] = [parseVersion(a), parseVersion(b)];
  const differs = [0, 1, 2].find((index) => x.numbers[index] !== y.numbers[index]);
  return differs === undefined ? comparePre(x.pre, y.pre) : x.numbers[differs] - y.numbers[differs];
}

/** The comparators of the Cargo requirement `requirement`; a bare version is a caret one. */
function parseRequirement(requirement) {
  return requirement
    .split(",")
    .map((text) => text.trim())
    .filter((text) => text !== "*")
    .map((text) => {
      const parts =
        /^(=|>=|<=|>|<|~|\^)?\s*(\d+)(?:\.(\d+|\*|x|X))?(?:\.(\d+|\*|x|X))?(?:-([\w.-]+))?(?:\+[\w.-]+)?$/u.exec(
          text,
        );
      if (parts === null) throw new Error(`${requirement} is not a Cargo requirement.`);
      const numbers = [parts[2], parts[3], parts[4]].map((part) =>
        part === undefined || /^[*xX]$/u.test(part) ? undefined : Number(part),
      );
      const wildcard = [parts[3], parts[4]].some((part) => /^[*xX]$/u.test(part ?? ""));
      return { op: parts[1] ?? (wildcard ? "=" : "^"), numbers, pre: parts[5]?.split(".") ?? [] };
    });
}

/**
 * The series of versions that Cargo takes as compatible, of which one lock holds one version: by
 * the leftmost number that is not zero. Undefined where the numbers do not fix it.
 */
function compatibleSeries([major, minor, patch]) {
  if (major > 0) return `${major}`;
  if (minor === undefined) return undefined;
  if (minor > 0) return `0.${minor}`;
  return patch === undefined ? undefined : `0.0.${patch}`;
}

/** The compatible series that `requirement` keeps to, if a caret, tilde or exact comparator fixes one. */
function requirementSeries(requirement) {
  return parseRequirement(requirement)
    .filter(({ op }) => ["^", "~", "="].includes(op))
    .map(({ numbers }) => compatibleSeries(numbers))
    .find((series) => series !== undefined);
}

/**
 * Whether `version` matches the Cargo requirement `requirement`, by the rules of the semver crate
 * that Cargo resolves with: a pre-release matches only a comparator of the same numbers that names
 * a pre-release.
 */
export function matchesRequirement(requirement, version) {
  const target = parseVersion(version);
  const comparators = parseRequirement(requirement);
  const matches = ({ op, numbers, pre }) => {
    // The first number that differs decides; a number that the comparator leaves out matches all.
    const order = (() => {
      for (let index = 0; index < 3; index += 1) {
        if (numbers[index] === undefined) return { partial: true, sign: 0 };
        const sign = Math.sign(target.numbers[index] - numbers[index]);
        if (sign !== 0) return { index, sign };
      }
      return { sign: Math.sign(comparePre(target.pre, pre)) };
    })();
    const exact = order.sign === 0;
    const [major, minor, patch] = numbers;
    const strict = order.partial ? 0 : order.sign;
    if (op === "=") return exact;
    if (op.startsWith(">")) return strict > 0 || (op === ">=" && exact);
    if (op.startsWith("<")) return strict < 0 || (op === "<=" && exact);
    if (op === "~")
      return order.index === undefined ? order.sign >= 0 : order.index === 2 && order.sign > 0;
    // Caret: the leftmost non-zero number that the comparator gives must stay.
    if (target.numbers[0] !== major) return false;
    if (minor === undefined) return true;
    if (patch === undefined)
      return major > 0 ? target.numbers[1] >= minor : target.numbers[1] === minor;
    if (major > 0) return order.sign >= 0;
    if (minor > 0) return target.numbers[1] === minor && order.sign >= 0;
    return target.numbers[1] === minor && target.numbers[2] === patch && order.sign >= 0;
  };
  if (!comparators.every(matches)) return false;
  return (
    target.pre.length === 0 ||
    comparators.some(
      ({ numbers, pre }) =>
        pre.length > 0 && numbers.every((number, index) => number === target.numbers[index]),
    )
  );
}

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
 * The crates.io crates that `manifest` makes a crate link into the WebAssembly, as name and
 * requirement: its normal dependencies, of every target, of the WebAssembly's and of a cfg not
 * known here (wasmTargetHolds), without the optional ones, which a feature turns on.
 */
function linkedDependencies(manifest) {
  const tables = [
    manifest.dependencies,
    ...Object.entries(manifest.target ?? {})
      .filter(([target]) => wasmTargetHolds(target) !== false)
      .map(([, tables]) => tables.dependencies),
  ];
  return tables
    .flatMap((table) => Object.entries(table ?? {}))
    .map(([name, entry]) =>
      typeof entry === "string" ? [name, { version: entry }] : [name, entry],
    )
    .filter(([, entry]) => entry.optional !== true)
    .map(([name, entry]) => {
      if (typeof entry.version !== "string" || entry.registry !== undefined)
        throw new Error(`The dependency ${name} names no crates.io version.`);
      return { name: entry.package ?? name, requirement: entry.version };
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
 * asked for it. A proc-macro crate runs in the build and is not linked, so it is left out with its
 * own dependencies. Refuses, naming each, crates and index files that `registry` misses.
 */
function dependencyCrates(named, registry) {
  const known = [...named];
  // The git crates' own dependencies are the platform's lock's to tell, as the platform's are.
  const waiting = named.filter((crate) => crate.path === undefined);
  const missing = new Set();
  while (waiting.length > 0) {
    const crate = waiting.shift();
    for (const { name, requirement } of linkedDependencies(crate.manifest)) {
      const same = known.filter((other) => other.name === name);
      if (same.some((other) => matchesRequirement(requirement, other.version))) continue;
      const version = resolvedVersion(name, requirement, registry, named);
      if (version === undefined || !existsSync(join(registry, `${name}-${version}`))) {
        missing.add(version === undefined ? `index/${name}` : `${name}-${version}/`);
        continue;
      }
      const found = {
        ...registryCrate(`${name} ${version}`, registry),
        path: undefined,
        resolved: { requirement, by: `${crate.name} ${crate.version}` },
      };
      const library = found.manifest.lib ?? {};
      found.procedural = library["proc-macro"] === true || library.proc_macro === true;
      known.push(found);
      if (!found.procedural) waiting.push(found);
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
  const published = paths.git.filter((path) => GIT_CRATES[path].crate !== undefined);
  const named = [
    ...paths.registry.map((key) => ({ ...registryCrate(key, registry), path: undefined })),
    ...published.map((path) => {
      const crate = { ...registryCrate(GIT_CRATES[path].crate, registry), path };
      assertSameCommit(crate, path);
      return crate;
    }),
  ];
  const crates = [...named, ...dependencyCrates(named, registry)].sort((a, b) =>
    `${a.name} ${a.version}` < `${b.name} ${b.version}` ? -1 : 1,
  );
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
    "The crates are those whose source paths the WebAssembly's panic messages name, and the",
    "dependencies that the Cargo.toml of each crates.io crate here names, followed to the end:",
    "the normal ones that are not optional, of every target, of wasm32-unknown-unknown and of a",
    "cfg that only the build's flags could set; a proc-macro crate runs in the build and is not",
    "linked. Where no path names the version of such a dependency, it is the newest that matches",
    `the requirement, of those that crates.io had published when @dashevo/wasm-sdk ${sdk.version} was`,
    `(${SDK_PUBLISHED}), yanked since or not, whose own dependencies take the versions that`,
    "the paths name; the list marks it as resolved, not read from the lock.",
    "Not followed here are the optional dependencies that features turn on, unless they panic,",
    "and the dependencies of the git checkouts and of the dashpay/platform packages. The",
    "Cargo.lock of dashpay/platform v5.1.1 (commit e7af551dec01c30683dfd231822d5c350628a95f)",
    "holds those and the exact versions of the resolved ones; it was not read here.",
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

/** A line of the written file's list that names a crate, with its name and version. */
const CRATE_LINE = /^([\w.+-]+ \d+\.\d+\.\d+(?:[-+][\w.+-]*)?): (.*)$/u;

/**
 * Refuses a written file that was not written from the installed WebAssembly, that misses in its
 * list a crate path or a standard library that the WebAssembly names, or that lacks the license
 * text of a crate it lists, unless the crate is under CC0 alone or a named gap (R69 build-text
 * L-1); reads no crate.
 */
export function assertDashWasmSdkLicenses({ root = defaultRoot } = {}) {
  const output = resolve(root, DASH_WASM_SDK_LICENSES);
  const written = existsSync(output) ? readFileSync(output, "utf8") : "";
  const wasm = dashWasmSdkBytes(root);
  if (WASM_LINE.exec(written)?.[1] !== sha256(wasm))
    throw new Error(
      `${DASH_WASM_SDK_LICENSES} was not written from the installed Dash WASM SDK: run node tooling/dash-wasm-sdk-licenses.mjs --registry <folder>.`,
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
  // Each path with the list's lines that may name it: a git crate's as a package or as a gap.
  const listed = [
    ...paths.registry.map((key) => [key, [`${key}: `]]),
    ...paths.platform.map((folder) => [
      `packages/${folder}`,
      [`dashpay/platform packages/${folder}: `],
    ]),
    ...paths.git.map((path) => [path, [`git checkout ${path}: `, ` (git checkout ${path})`]]),
  ];
  for (const [path, [start, end]] of listed)
    if (!list.some((line) => line.startsWith(start) || (end !== undefined && line.endsWith(end))))
      throw new Error(`${DASH_WASM_SDK_LICENSES} does not list ${path}.`);
  for (const line of list) {
    const [, key, licenses] = CRATE_LINE.exec(line) ?? [];
    if (key === undefined || PUBLISHED_WITHOUT_LICENSE[key] !== undefined) continue;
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
  writeFileSync(
    resolve(defaultRoot, DASH_WASM_SDK_LICENSES),
    dashWasmSdkLicensesText({ registry: resolve(process.argv[at + 1]) }),
  );
  console.log(`Wrote ${DASH_WASM_SDK_LICENSES}.`);
}
