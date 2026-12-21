// notices/dash-wasm-sdk-LINKED_LICENSES.txt carries the licenses of the crates whose paths the Dash
// WASM SDK's WebAssembly names and of the crates.io crates they depend on (R68 build-text M-2, its
// remainder (d) in R69), with the optional ones their features turn on (R70 build-text L-1), and
// `pnpm check` (verify-project-facts.mjs) refuses it when it misses one, lacks a crate's text (R69
// build-text L-1), was changed after the writer ran (its residual in R70) or was written from
// another WebAssembly. The writer and
// the refusals run on synthetic roots: a synthetic WebAssembly packed as the SDK packs its own, and
// synthetic crates and crates.io index files in a synthetic registry folder.
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { featureClosure, matchesRequirement, readCargoManifest } from "./cargo-rules.mjs";
import {
  assertDashWasmSdkLicenses,
  DASH_WASM_SDK_LICENSES,
  dashWasmSdkBytes,
  dashWasmSdkLicensesText,
  dashWasmSdkPaths,
  wasmTargetHolds,
} from "./dash-wasm-sdk-licenses.mjs";
import { RELEASE_LEGAL_DOCUMENTS } from "./release-legal-documents.mjs";

const repository = resolve(fileURLToPath(new URL("..", import.meta.url)));
const RUSTC = "48a229ceaefd4985c50990b14116b6d856af0985";
const RULE = "=".repeat(78);

/** Panic paths as rustc writes them into a WebAssembly's data, between other data. */
const wasmOf = (...paths) => Buffer.from(`\0${paths.join("\0")}\0`, "latin1");

/** `text` with its contents line written again, as an edit that also rewrote that line would. */
function resealed(text) {
  const bare = text.replace(/^Contents SHA-256: [0-9a-f]{64}\n/mu, "");
  const digest = createHash("sha256").update(bare).digest("hex");
  return bare.replace(
    /^(WebAssembly SHA-256: [0-9a-f]{64}\n)/mu,
    `$1Contents SHA-256: ${digest}\n`,
  );
}

describe("the crate paths of a WebAssembly", () => {
  it("are read as crates.io packages, platform packages, git crates and rustc commits", () => {
    const wasm = wasmOf(
      "/home/builder/.cargo/registry/src/index.crates.io-1949cf8c6b5b557f/x25519-dalek-2.0.1/src/x25519.rs",
      "/home/builder/.cargo/registry/src/index.crates.io-1949cf8c6b5b557f/serde_json-1.0.140/src/de.rs",
      "/home/builder/.cargo/registry/src/index.crates.io-1949cf8c6b5b557f/serde_json-1.0.140/src/ser.rs",
      "/platform/packages/rs-dpp/src/lib.rs",
      "/platform/packages/wasm-sdk/src/sdk.rs",
      "/home/builder/.cargo/git/checkouts/grovedb-56f0eb1e3c96989f/5a39eaa/merk/src/tree/mod.rs",
      "/home/builder/.cargo/git/checkouts/base-sdk-bc5b311133250857/8982803/pkgs/pkc/src/lib.rs",
      "/home/builder/.cargo/git/checkouts/serde-wasm-bindgen-244abaadf2d18b53/0d3e1a8/src/de.rs",
      `/rustc/${RUSTC}/library/core/src/fmt/mod.rs`,
    );
    expect(dashWasmSdkPaths(wasm)).toEqual({
      registry: ["serde_json 1.0.140", "x25519-dalek 2.0.1"],
      platform: ["rs-dpp", "wasm-sdk"],
      git: [
        "base-sdk-bc5b311133250857/8982803/pkgs/pkc",
        "grovedb-56f0eb1e3c96989f/5a39eaa/merk",
        "serde-wasm-bindgen-244abaadf2d18b53/0d3e1a8",
      ],
      rustc: [RUSTC],
    });
  });
});

describe("the Cargo rules that the writer follows dependencies by", () => {
  it.each([
    ["1.2", "1.9.0", true],
    ["1.2", "2.0.0", false],
    ["0.2.11", "0.2.16", true],
    ["0.2.11", "0.2.10", false],
    ["0.2.11", "0.3.0", false],
    ["0.0.3", "0.0.4", false],
    ["^1", "1.0.0", true],
    ["~1.2.3", "1.2.9", true],
    ["~1.2.3", "1.3.0", false],
    ["=0.2.108", "0.2.108", true],
    ["=0.2.108", "0.2.130", false],
    [">=0.2, <0.4", "0.3.1", true],
    [">=0.2, <0.4", "0.4.0", false],
    ["<=1.2", "1.2.9", true],
    [">1.2", "1.2.9", false],
    ["0.3.*", "0.3.7", true],
    ["0.3.*", "0.4.0", false],
    ["*", "3.0.0", true],
    ["1.2.3", "1.2.4-alpha", false],
    ["^1.2.3-alpha", "1.2.3-beta", true],
    ["0.11.0", "0.11.0+wasi-snapshot-preview1", true],
  ])(
    "requirement %s matches %s: %s, as Cargo's semver crate has it",
    (requirement, version, matches) => {
      expect(matchesRequirement(requirement, version)).toBe(matches);
    },
  );

  it.each([
    ['cfg(target_arch = "wasm32")', true],
    ['cfg(all(target_family = "wasm", target_os = "unknown"))', true],
    ['cfg(not(target_family = "wasm"))', false],
    ["cfg(windows)", false],
    ["cfg(any())", false],
    ['cfg(target_feature = "atomics")', false],
    ['cfg(target_feature = "simd128")', true],
    ["cfg(loom)", undefined],
    ['cfg(not(curve25519_dalek_backend = "fiat"))', undefined],
    ["cfg(all(loom, unix))", false],
    ['cfg(any(loom, target_os = "unknown"))', true],
    ["wasm32-unknown-unknown", true],
    ["x86_64-pc-windows-gnu", false],
  ])("target %s holds for wasm32-unknown-unknown: %s", (target, holds) => {
    expect(wasmTargetHolds(target)).toBe(holds);
  });

  it("reads a Cargo.toml as cargo writes it into a package, and refuses what it does not read", () => {
    const manifest = readCargoManifest(
      [
        "# Generated by Cargo",
        "[package]",
        'name = "synthetic"',
        'description = """',
        'Says "it" with \\"quotes\\" and a \\u00e9."""',
        "keywords = [",
        '    "one", # a comment',
        "    'two',",
        "]",
        "",
        "[[bin]]",
        'name = "a"',
        "",
        "[[bin]]",
        'name = "b"',
        "",
        "[lib]",
        "proc-macro = true",
        "",
        "[dependencies]",
        'plain = "1.0"',
        'inline = { version = "0.2", optional = true, features = ["x"] }',
        "",
        "[target.'cfg(unix)'.dependencies.libc]",
        'version = "0.2"',
        "",
      ].join("\n"),
    );
    expect(manifest).toEqual({
      package: {
        name: "synthetic",
        description: 'Says "it" with "quotes" and a \u00e9.',
        keywords: ["one", "two"],
      },
      bin: [{ name: "a" }, { name: "b" }],
      lib: { "proc-macro": true },
      dependencies: {
        plain: "1.0",
        inline: { version: "0.2", optional: true, features: ["x"] },
      },
      target: { "cfg(unix)": { dependencies: { libc: { version: "0.2" } } } },
    });
    expect(() => readCargoManifest('[package]\nname = "a"\nname = "b"\n')).toThrow(
      "Cargo.toml holds the key name twice at line 3.",
    );
    expect(() => readCargoManifest("[package]\nlicense = @MIT\n")).toThrow(
      "Cargo.toml holds a value it does not read at line 2.",
    );
  });
});

describe("the features that turn on a crate's optional dependencies, as Cargo reads them", () => {
  const features = {
    default: ["std"],
    std: ["alloc", "dep:baked", "helper/std"],
    alloc: ["tracer?/alloc", "quiet?/alloc"],
    data: ["dep:data-crate"],
    tracing: ["tracer"],
  };
  const optional = new Set(["baked", "data-crate", "tracer", "quiet", "implicit", "helper"]);
  const sorted = (items) => [...items].sort((a, b) => a.localeCompare(b));
  const closure = (asked) => {
    const { dependencies, asks } = featureClosure(features, asked, optional);
    return {
      dependencies: sorted(dependencies),
      asks: Object.fromEntries([...asks].map(([name, set]) => [name, sorted(set)])),
    };
  };

  it.each([
    [[], { dependencies: [], asks: {} }],
    // default → std → alloc: dep:baked, helper/std turns helper on; tracer?/alloc waits for tracer.
    [["default"], { dependencies: ["baked", "helper"], asks: { helper: ["std"] } }],
    [
      ["default", "tracing"],
      { dependencies: ["baked", "helper", "tracer"], asks: { helper: ["std"], tracer: ["alloc"] } },
    ],
    // An optional dependency's own name is a feature unless a dep: entry names it.
    [["implicit", "data-crate"], { dependencies: ["implicit"], asks: {} }],
    [["data", "unknown"], { dependencies: ["data-crate"], asks: {} }],
  ])("features %j turn on %j", (asked, expected) => {
    expect(closure(asked)).toEqual(expected);
  });
});

describe("the committed Dash WASM SDK license texts", () => {
  const committed = readFileSync(resolve(repository, DASH_WASM_SDK_LICENSES), "utf8");

  it("list every crate path of the installed WebAssembly", () => {
    expect(() => assertDashWasmSdkLicenses()).not.toThrow();
    const wasm = dashWasmSdkBytes();
    expect(createHash("sha256").update(wasm).digest("hex")).toBe(
      "09ae20b012dc3df890a48f529aba7c6f35cb58e1b438e64e1eea39152a341f99",
    );
    expect(committed).toContain(
      "\nWebAssembly SHA-256: 09ae20b012dc3df890a48f529aba7c6f35cb58e1b438e64e1eea39152a341f99\n",
    );
    const paths = dashWasmSdkPaths(wasm);
    expect(paths.registry).toHaveLength(101);
    expect(paths.platform).toEqual([
      "dapi-grpc",
      "dash-platform-queries",
      "rs-core-proof",
      "rs-dapi-client",
      "rs-dpp",
      "rs-drive",
      "rs-drive-proof-verifier",
      "rs-platform-encryption",
      "rs-platform-value",
      "rs-sdk",
      "rs-sdk-trusted-context-provider",
      "wasm-dpp2",
      "wasm-sdk",
    ]);
    expect(paths.git).toHaveLength(18);
    expect(paths.rustc).toEqual([RUSTC]);
  });

  it("hold the texts of the git crates, from crates.io or from GitHub at the commits named (R68 build-text M-2)", () => {
    expect(committed).not.toContain("Not reproduced");
    expect(committed).not.toContain("not reproduced");
    for (const line of [
      "grovedb-merk 7.0.0: MIT (git checkout grovedb-56f0eb1e3c96989f/5a39eaa/merk)",
      "dashcore 0.46.1: CC0-1.0 (git checkout rust-dashcore-c6b13647c01f74b9/3905d94/dash)",
      "dash-pkc 0.2.0-beta: MIT (git checkout base-sdk-bc5b311133250857/8982803/pkgs/pkc)",
      "tenderdash-abci 2.0.0-dev.2: Apache-2.0 (git checkout rs-tenderdash-abci-095393027ed5b7c8/80b946e/abci)",
    ])
      expect(committed).toContain(`\n${line}\n`);
    const kept = (heading, file) =>
      expect(committed, heading).toContain(`\n${RULE}\n${heading}\n${RULE}\n\n--- ${file}\n\n`);
    kept(
      "blst 0.3.17: Apache-2.0",
      "LICENSE (github.com/supranational/blst at 54e6e55674722fc2797ebb4bbb71b26d881eb4b8)",
    );
    kept(
      "lhash 1.1.0: BSL-1.0",
      "LICENSE (github.com/DoumanAsh/lhash at 403834764cadd9c47928c5e70219fec1e1b10857)",
    );
    for (const name of [
      "grovedb",
      "grovedb-bulk-append-tree",
      "grovedb-element",
      "grovedb-merk",
      "grovedb-query",
    ])
      kept(
        `${name} 7.0.0: MIT`,
        "LICENSE.md (github.com/dashpay/grovedb at 5a39eaafe677632273aaac930cfab1712758dd3f)",
      );
    kept(
      "dash-types 0.2.0-beta: MIT",
      "pkgs/types/LICENSE (github.com/dashpay/base-sdk at 89828032b6be3341cafda0ce433c010a23217b39)",
    );
    kept(
      "jsonschema 0.18.0: MIT",
      "LICENSE (github.com/dashpay/jsonschema-rs at aacc1ab5140daac30eb65d376852f01f5381979d)",
    );
    kept(
      "serde-wasm-bindgen 0.5.0: MIT",
      "LICENSE (github.com/dashpay/serde-wasm-bindgen at 0d3e1a8ff058b400bab3a8ececd2fb9581e8c287)",
    );
    kept(
      "tenderdash-abci 2.0.0-dev.2: Apache-2.0",
      "text/Apache-2.0.txt (github.com/spdx/license-list-data at 31ba1a50e5397e00a304dbadc76531740e89ee48)",
    );
    expect(committed).toContain(
      "\n--- LICENSE.md (github.com/dashpay/platform at e3e594cec3c711c499b503353fe64d1d5d130ed6)\n\nThe MIT License (MIT)\n\nCopyright (c) 2017-2021 Dash Core Group, Inc.\n",
    );
    expect(committed).toContain(
      "\nRust standard library: Rust 1.98.1 (rustc 48a229ceaefd4985c50990b14116b6d856af0985); its notices are Rust-1.98.1-library-NOTICE.html.\n",
    );
  });

  it("list the crates.io dependencies that no path names, resolved from their requirements (R68 build-text M-2 (d))", () => {
    // The three that the R69 review found missing: icu_provider and zerovec, non-optional
    // dependencies of icu_normalizer 2.2.0, and prost, one of tonic-prost 0.14.6.
    for (const line of [
      'icu_provider 2.4.0: Unicode-3.0 (resolved from icu_normalizer 2.2.0\'s requirement "2.2.0", not read from the lock)',
      'zerovec 0.11.9: Unicode-3.0 (resolved from icu_collections 2.2.0\'s requirement "0.11.6", not read from the lock)',
      'prost 0.14.6: Apache-2.0 (resolved from tonic-prost 0.14.6\'s requirement "0.14", not read from the lock)',
      // web-sys asks for its own wasm-bindgen exactly: the version that takes the named 0.2.108.
      'web-sys 0.3.85: MIT (resolved from reqwest 0.12.28\'s requirement "0.3.28", not read from the lock)',
    ])
      expect(committed).toContain(`\n${line}\n`);
    expect(committed).toContain(
      `\n${RULE}\nprost 0.14.6: Apache-2.0\n${RULE}\n\n--- LICENSE\n\nApache License\n`,
    );
    // The five that the R70 review found missing, which features of listed crates turn on.
    for (const line of [
      'icu_normalizer_data 2.2.0: Unicode-3.0 (resolved from icu_normalizer 2.2.0\'s requirement "~2.2.0", not read from the lock)',
      'icu_properties_data 2.2.0: Unicode-3.0 (resolved from icu_properties 2.2.0\'s requirement "~2.2.0", not read from the lock)',
    ])
      expect(committed).toContain(`\n${line}\n`);
    for (const name of ["thread_local", "futures-io", "tinyvec_macros"])
      expect(committed).toMatch(new RegExp(`^${name} [^:]+: MIT \\(resolved from `, "mu"));
    expect(committed.match(/, not read from the lock\)$/gmu)).toHaveLength(65);
    expect(committed).not.toMatch(/^wasm-bindgen 0\.2\.(?!108:)/mu);
  });

  it("refuse a copy with one crate's text cut (R69 build-text L-1)", () => {
    const root = mkdtempSync(join(tmpdir(), "dash-wasm-sdk-licenses-copy-"));
    try {
      symlinkSync(resolve(repository, "node_modules"), join(root, "node_modules"));
      mkdirSync(join(root, "notices"));
      const notice = "notices/rust-1.98.1-library-NOTICE.html";
      writeFileSync(join(root, notice), readFileSync(resolve(repository, notice)));
      const copy = (text) => writeFileSync(join(root, DASH_WASM_SDK_LICENSES), text);
      copy(committed);
      expect(() => assertDashWasmSdkLicenses({ root })).not.toThrow();
      const aead = `\n${RULE}\naead 0.5.2: MIT\n${RULE}\n\n--- LICENSE-MIT\n\n`;
      const text = committed.slice(
        committed.indexOf(aead) + aead.length,
        committed.indexOf(`\n\n${RULE}\n`, committed.indexOf(aead) + aead.length),
      );
      expect(text).toMatch(/^Copyright \(c\) 2019 The RustCrypto Project Developers\n/u);
      // Each cut is refused by the contents line, and by the list's texts once that is rewritten.
      for (const cut of [
        committed.replace(`${aead}${text}`, aead),
        // The header and the list alone, as the review's probe kept them.
        committed.slice(0, committed.indexOf(`\n\n${RULE}\n`) + 1),
      ]) {
        copy(cut);
        expect(() => assertDashWasmSdkLicenses({ root })).toThrow(
          "notices/dash-wasm-sdk-LINKED_LICENSES.txt is not what the writer wrote: run node tooling/dash-wasm-sdk-licenses.mjs --registry <folder>.",
        );
        copy(resealed(cut));
        expect(() => assertDashWasmSdkLicenses({ root })).toThrow(
          "notices/dash-wasm-sdk-LINKED_LICENSES.txt holds no license text of aead 0.5.2.",
        );
      }
      // A text that only GitHub holds is required as any other (R68 build-text M-2).
      const blst = committed.indexOf(`\n${RULE}\nblst 0.3.17: Apache-2.0\n${RULE}\n`);
      copy(
        resealed(
          committed.slice(0, blst) +
            committed.slice(committed.indexOf(`\n\n${RULE}\n`, blst + 1) + 1),
        ),
      );
      expect(() => assertDashWasmSdkLicenses({ root })).toThrow(
        "notices/dash-wasm-sdk-LINKED_LICENSES.txt holds no license text of blst 0.3.17.",
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("are released with the notice of the WebAssembly's Rust standard library", () => {
    expect(RELEASE_LEGAL_DOCUMENTS).toEqual(
      expect.arrayContaining([
        {
          name: "dash-wasm-sdk-LINKED_LICENSES.txt",
          source: "notices/dash-wasm-sdk-LINKED_LICENSES.txt",
        },
        {
          name: "Rust-1.98.1-library-NOTICE.html",
          source: "notices/rust-1.98.1-library-NOTICE.html",
        },
      ]),
    );
    const notice = readFileSync(resolve(repository, "notices/rust-1.98.1-library-NOTICE.html"));
    expect(createHash("sha256").update(notice).digest("hex")).toBe(
      "68129500b616d5838629e68f55ff3aed5e096dacf60ce9eb41bbe599a563afa6",
    );
  });
});

describe("the writer and the check of the Dash WASM SDK license texts", () => {
  let root;
  const registry = () => join(root, "registry");
  const CRATE =
    "/home/builder/.cargo/registry/src/index.crates.io-1949cf8c6b5b557f/synthetic-crate-1.2.3/src/lib.rs";
  const PLATFORM = "/platform/packages/rs-dpp/src/lib.rs";
  const STD = `/rustc/${RUSTC}/library/core/src/fmt/mod.rs`;

  /** A crate in the synthetic registry folder: its Cargo.toml and its license files. */
  function crate(name, version, { license = "MIT", manifest = "", files = {} } = {}) {
    const folder = join(registry(), `${name}-${version}`);
    mkdirSync(folder, { recursive: true });
    writeFileSync(
      join(folder, "Cargo.toml"),
      `[package]\nname = "${name}"\nversion = "${version}"\nlicense = "${license}"\n${manifest}`,
    );
    for (const [file, text] of Object.entries(files)) writeFileSync(join(folder, file), text);
  }

  /** The crates.io sparse index file of `name`: its versions with their publish times and dependencies. */
  function index(name, versions) {
    mkdirSync(join(registry(), "index"), { recursive: true });
    writeFileSync(
      join(registry(), "index", name),
      versions
        .map(([vers, pubtime, deps = []]) =>
          JSON.stringify({ name, vers, deps, cksum: "0".repeat(64), yanked: false, pubtime, v: 2 }),
        )
        .join("\n"),
    );
  }

  /** A root whose installed SDK embeds a WebAssembly naming `paths`, with one synthetic crate. */
  function synthetic(paths, { licenseFiles = true, manifest = "" } = {}) {
    const sdk = join(root, "node_modules", "@dashevo");
    mkdirSync(join(sdk, "evo-sdk"), { recursive: true });
    mkdirSync(join(sdk, "wasm-sdk", "dist"), { recursive: true });
    for (const name of ["evo-sdk", "wasm-sdk"])
      writeFileSync(
        join(sdk, name, "package.json"),
        JSON.stringify({ name: `@dashevo/${name}`, version: "5.1.2" }),
      );
    const packed = gzipSync(wasmOf(...paths)).toString("base64");
    writeFileSync(
      join(sdk, "wasm-sdk", "dist", "sdk.compressed.js"),
      `const __WASM_COMPRESSED_BASE64 = '${packed}';\n`,
    );
    symlinkSync(resolve(repository, "tooling"), join(root, "tooling"));
    mkdirSync(join(root, "notices"));
    writeFileSync(
      join(root, "notices", "rust-1.98.1-library-NOTICE.html"),
      "<p>Synthetic library notice</p>\n",
    );
    crate("synthetic-crate", "1.2.3", {
      license: "MIT OR Apache-2.0",
      manifest,
      files: licenseFiles
        ? {
            "LICENSE-MIT": "Synthetic MIT license text\n",
            "LICENSE-APACHE": "Synthetic Apache license text\n",
          }
        : {},
    });
  }

  const write = () =>
    writeFileSync(
      join(root, DASH_WASM_SDK_LICENSES),
      dashWasmSdkLicensesText({ root, registry: registry() }),
    );
  const written = () => readFileSync(join(root, DASH_WASM_SDK_LICENSES), "utf8");

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "synthetic-dash-wasm-sdk-licenses-"));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("writes each crate with the text of the license taken, and the platform's MIT text", () => {
    synthetic([CRATE, PLATFORM, STD]);
    write();
    const text = written();
    const rule = "=".repeat(78);
    expect(text).toContain(
      "\nWebAssembly SHA-256: ed939e0a2f9f9ef3fc112a92f7ee4a0776a0e366b4e18c64b85d491196a34b6a\n",
    );
    expect(text).toContain(
      "\n\nsynthetic-crate 1.2.3: MIT\ndashpay/platform packages/rs-dpp: MIT\n\n",
    );
    expect(text).toContain(
      `\n${rule}\nsynthetic-crate 1.2.3: MIT\n${rule}\n\n--- LICENSE-MIT\n\nSynthetic MIT license text\n\n${rule}\n`,
    );
    expect(text).not.toContain("Synthetic Apache license text");
    expect(text).toContain(
      `\n${rule}\ndashpay/platform 5.1.2 (packages/rs-dpp): MIT\n${rule}\n\n--- LICENSE.md (github.com/dashpay/platform at e3e594cec3c711c499b503353fe64d1d5d130ed6)\n\nThe MIT License (MIT)\n\nCopyright (c) 2017-2021 Dash Core Group, Inc.\n`,
    );
    expect(() => assertDashWasmSdkLicenses({ root })).not.toThrow();
  });

  it("refuses a crate that holds no file of its license", () => {
    synthetic([CRATE, PLATFORM, STD], { licenseFiles: false });
    expect(() => dashWasmSdkLicensesText({ root, registry: registry() })).toThrow(
      "synthetic-crate 1.2.3 holds no file of its license.",
    );
  });

  it("refuses a git checkout that was not looked at", () => {
    synthetic([
      CRATE,
      "/home/builder/.cargo/git/checkouts/synthetic-repo-0123456789abcdef/abcdef0/src/lib.rs",
      STD,
    ]);
    expect(() => dashWasmSdkLicensesText({ root, registry: registry() })).toThrow(
      "Git crates not looked at: synthetic-repo-0123456789abcdef/abcdef0.",
    );
  });

  it("refuses a file that misses a crate the WebAssembly names", () => {
    synthetic([CRATE, PLATFORM, STD]);
    write();
    // Only the list counts: the section of the crate's text, which still names it after a rule,
    // does not list it.
    writeFileSync(
      join(root, DASH_WASM_SDK_LICENSES),
      resealed(written().replace("\nsynthetic-crate 1.2.3: MIT\n", "\n")),
    );
    expect(() => assertDashWasmSdkLicenses({ root })).toThrow(
      "notices/dash-wasm-sdk-LINKED_LICENSES.txt does not list synthetic-crate 1.2.3.",
    );
    writeFileSync(
      join(root, DASH_WASM_SDK_LICENSES),
      resealed(
        dashWasmSdkLicensesText({ root, registry: registry() }).replace(
          "\ndashpay/platform packages/rs-dpp: MIT\n",
          "\n",
        ),
      ),
    );
    expect(() => assertDashWasmSdkLicenses({ root })).toThrow(
      "notices/dash-wasm-sdk-LINKED_LICENSES.txt does not list packages/rs-dpp.",
    );
  });

  it("refuses a file that lacks the license text of a crate it lists (R69 build-text L-1)", () => {
    synthetic([CRATE, PLATFORM, STD]);
    write();
    const section = `\n${RULE}\nsynthetic-crate 1.2.3: MIT\n${RULE}\n\n--- LICENSE-MIT\n\nSynthetic MIT license text\n`;
    expect(written()).toContain(section);
    const refused = (text, message) => {
      writeFileSync(join(root, DASH_WASM_SDK_LICENSES), resealed(text));
      expect(() => assertDashWasmSdkLicenses({ root })).toThrow(
        `notices/dash-wasm-sdk-LINKED_LICENSES.txt holds no license text of ${message}.`,
      );
    };
    const full = written();
    refused(full.replace("Synthetic MIT license text", ""), "synthetic-crate 1.2.3");
    refused(full.replace(section, "\n"), "synthetic-crate 1.2.3");
    refused(
      full.replace(
        `${RULE}\nsynthetic-crate 1.2.3: MIT\n`,
        `${RULE}\nsynthetic-crate 1.2.3: BSD\n`,
      ),
      "synthetic-crate 1.2.3",
    );
    refused(
      full.replace(/(--- LICENSE\.md \(github\.com\/dashpay\/platform[^\n]*\n)[\s\S]*$/u, "$1\n"),
      "dashpay/platform",
    );
  });

  it("asks no text of a crate under CC0 alone", () => {
    synthetic([CRATE, PLATFORM, STD], {
      manifest: '[dependencies.dep-public]\nversion = "1"\n',
    });
    index("dep-public", [["1.0.0", "2026-01-01T00:00:00Z"]]);
    crate("dep-public", "1.0.0", { license: "CC0-1.0" });
    write();
    expect(written()).toContain(
      '\ndep-public 1.0.0: CC0-1.0 (resolved from synthetic-crate 1.2.3\'s requirement "1", not read from the lock)\n',
    );
    expect(written()).not.toContain(`${RULE}\ndep-public`);
    expect(() => assertDashWasmSdkLicenses({ root })).not.toThrow();
  });

  it("lists the crates that the crates.io crates link, resolved from their requirements (R68 build-text M-2 (d))", () => {
    const BINDGEN =
      "/home/builder/.cargo/registry/src/index.crates.io-1949cf8c6b5b557f/synthetic-bindgen-0.2.5/src/lib.rs";
    synthetic([CRATE, BINDGEN, PLATFORM, STD], {
      manifest: [
        "",
        "[[bin]]",
        'name = "tool"',
        "",
        "[dependencies.dep-plain]",
        'version = "1.0"',
        "",
        "[dependencies.dep-optional]",
        'version = "1"',
        "optional = true",
        "",
        "[dependencies.dep-macro]",
        'version = "0.1"',
        "",
        "[dependencies.renamed]",
        'version = "0.3"',
        'package = "dep-sys"',
        "",
        "[dev-dependencies.dep-dev]",
        'version = "1"',
        "",
        '[target."cfg(windows)".dependencies.dep-windows]',
        'version = "1"',
        "",
        "[target.'cfg(target_arch = \"wasm32\")'.dependencies]",
        'synthetic-bindgen = { version = "0.2", default-features = false }',
        "",
      ].join("\n"),
    });
    const mit = (text) => ({ "LICENSE-MIT": `${text}\n` });
    crate("synthetic-bindgen", "0.2.5", { files: mit("Bindgen MIT text") });
    // 1.5.0 came after the SDK's publication (2026-12-18), so the lock could not hold it.
    index("dep-plain", [
      ["1.0.0", "2025-01-01T00:00:00Z"],
      ["1.4.0", "2026-11-01T00:00:00Z"],
      ["1.5.0", "2026-12-19T00:00:00Z"],
    ]);
    crate("dep-plain", "1.4.0", {
      manifest: '[dependencies.dep-deep]\nversion = "0.2"\n',
      files: mit("Dep-plain MIT text"),
    });
    index("dep-deep", [
      ["0.2.0", "2025-01-01T00:00:00Z"],
      ["0.2.9", "2026-01-01T00:00:00Z"],
      ["0.3.0", "2026-02-01T00:00:00Z"],
    ]);
    crate("dep-deep", "0.2.9", { files: mit("Dep-deep MIT text") });
    // A proc-macro crate runs in the build: neither it nor its own dependencies are linked.
    index("dep-macro", [["0.1.0", "2025-01-01T00:00:00Z"]]);
    crate("dep-macro", "0.1.0", {
      manifest: '[lib]\nproc-macro = true\n\n[dependencies.dep-under-macro]\nversion = "1"\n',
    });
    // 0.3.2 asks for a synthetic-bindgen beside the 0.2.5 that the WebAssembly names: one lock
    // holds one version of a compatible series, so the lock held 0.3.1.
    const bindgen = (req) => [
      { name: "synthetic-bindgen", req, optional: false, target: null, kind: "normal" },
    ];
    index("dep-sys", [
      ["0.3.1", "2026-01-01T00:00:00Z", bindgen("=0.2.5")],
      ["0.3.2", "2026-02-01T00:00:00Z", bindgen("=0.2.6")],
    ]);
    crate("dep-sys", "0.3.1", {
      license: "MIT OR Apache-2.0",
      manifest: '[dependencies.synthetic-bindgen]\nversion = "=0.2.5"\n',
      files: mit("Dep-sys MIT text"),
    });
    write();
    expect(written()).toContain(
      [
        "",
        'dep-deep 0.2.9: MIT (resolved from dep-plain 1.4.0\'s requirement "0.2", not read from the lock)',
        'dep-plain 1.4.0: MIT (resolved from synthetic-crate 1.2.3\'s requirement "1.0", not read from the lock)',
        'dep-sys 0.3.1: MIT (resolved from synthetic-crate 1.2.3\'s requirement "0.3", not read from the lock)',
        "synthetic-bindgen 0.2.5: MIT",
        "synthetic-crate 1.2.3: MIT",
        "dashpay/platform packages/rs-dpp: MIT",
        "",
      ].join("\n"),
    );
    expect(written()).toContain(
      `\n${RULE}\ndep-plain 1.4.0: MIT\n${RULE}\n\n--- LICENSE-MIT\n\nDep-plain MIT text\n`,
    );
    for (const name of ["dep-optional", "dep-macro", "dep-under-macro", "dep-dev", "dep-windows"])
      expect(written()).not.toContain(name);
    expect(() => assertDashWasmSdkLicenses({ root })).not.toThrow();
    // What the registry misses is named, all of it that the walk reaches, to be fetched.
    rmSync(join(registry(), "index", "dep-sys"));
    rmSync(join(registry(), "dep-plain-1.4.0"), { recursive: true });
    expect(() => dashWasmSdkLicensesText({ root, registry: registry() })).toThrow(
      `Not in ${registry()}: dep-plain-1.4.0/, index/dep-sys.`,
    );
  });

  it("refuses a file changed after the writer ran (R70 build-text, the residual of R69 build-text L-1)", () => {
    synthetic([CRATE, PLATFORM, STD], {
      manifest: '[dependencies.dep-public]\nversion = "1"\n',
    });
    index("dep-public", [["1.0.0", "2026-01-01T00:00:00Z"]]);
    crate("dep-public", "1.0.0", { files: { LICENSE: "Dep-public MIT text\n" } });
    write();
    const full = written();
    expect(() => assertDashWasmSdkLicenses({ root })).not.toThrow();
    const changed = (text) => {
      writeFileSync(join(root, DASH_WASM_SDK_LICENSES), text);
      expect(() => assertDashWasmSdkLicenses({ root })).toThrow(
        "notices/dash-wasm-sdk-LINKED_LICENSES.txt is not what the writer wrote: run node tooling/dash-wasm-sdk-licenses.mjs --registry <folder>.",
      );
    };
    // Every text replaced, the list and the sections kept, as the R70 probe wrote it.
    changed(full.replace(/(\n--- [^\n]*\n\n)[^\n]+/gu, "$1x"));
    // A resolved crate's list line and text removed together: no path names it.
    changed(
      full
        .replace(/\ndep-public 1\.0\.0: MIT \(resolved [^\n]*\n/u, "\n")
        .replace(
          `\n${RULE}\ndep-public 1.0.0: MIT\n${RULE}\n\n--- LICENSE\n\nDep-public MIT text\n`,
          "\n",
        ),
    );
    changed(full.replace(/^Contents SHA-256: [^\n]*\n/mu, ""));
  });

  it("follows the optional dependencies that the features asked of a crate turn on (R70 build-text L-1)", () => {
    synthetic([CRATE, PLATFORM, STD], {
      manifest: [
        "",
        "[dependencies.dep-url]",
        'version = "2"',
        'features = ["compiled"]',
        "default-features = false",
        "",
        "[dependencies.dep-quiet]",
        'version = "1"',
        "default-features = false",
        "",
      ].join("\n"),
    });
    const mit = (text) => ({ "LICENSE-MIT": `${text}\n` });
    const at = "2026-01-01T00:00:00Z";
    for (const name of ["dep-url", "dep-quiet", "dep-data", "dep-default", "dep-off", "dep-weak"])
      index(name, [[name === "dep-url" ? "2.0.0" : "1.0.0", at]]);
    // dep-url's "compiled" turns on dep-data, and asks dep-quiet for its "loud" feature, which
    // turns on dep-default; its default would turn on dep-off, but dep-url is asked without it.
    crate("dep-url", "2.0.0", {
      manifest: [
        "",
        "[dependencies.dep-data]",
        'version = "1"',
        "optional = true",
        "",
        "[dependencies.dep-off]",
        'version = "1"',
        "optional = true",
        "",
        "[dependencies.dep-quiet]",
        'version = "1"',
        "default-features = false",
        "",
        "[features]",
        'compiled = ["dep:dep-data", "dep-quiet/loud"]',
        'default = ["dep-off"]',
        "",
      ].join("\n"),
      files: mit("Dep-url MIT text"),
    });
    crate("dep-quiet", "1.0.0", {
      manifest: [
        "",
        "[dependencies.dep-default]",
        'version = "1"',
        "optional = true",
        "",
        "[dependencies.dep-weak]",
        'version = "1"',
        "optional = true",
        "",
        "[features]",
        'loud = ["dep-default", "dep-weak?/x"]',
        "",
      ].join("\n"),
      files: mit("Dep-quiet MIT text"),
    });
    for (const name of ["dep-data", "dep-default", "dep-off", "dep-weak"])
      crate(name, "1.0.0", { files: mit(`${name} MIT text`) });
    write();
    const listed = written()
      .split("\n")
      .filter((line) => line.startsWith("dep-") && line.includes("(resolved"))
      .map((line) => line.slice(0, line.indexOf(" (")));
    expect(listed).toEqual([
      "dep-data 1.0.0: MIT",
      "dep-default 1.0.0: MIT",
      "dep-quiet 1.0.0: MIT",
      "dep-url 2.0.0: MIT",
    ]);
    expect(written()).toContain(
      '\ndep-default 1.0.0: MIT (resolved from dep-quiet 1.0.0\'s requirement "1", not read from the lock)\n',
    );
    expect(() => assertDashWasmSdkLicenses({ root })).not.toThrow();
  });

  it("refuses a file written from another WebAssembly", () => {
    synthetic([CRATE, PLATFORM, STD]);
    write();
    writeFileSync(
      join(root, DASH_WASM_SDK_LICENSES),
      written().replace("ed939e0a2f9f9ef3", "0000000000000000"),
    );
    expect(() => assertDashWasmSdkLicenses({ root })).toThrow(
      "notices/dash-wasm-sdk-LINKED_LICENSES.txt was not written from the installed Dash WASM SDK: run node tooling/dash-wasm-sdk-licenses.mjs --registry <folder>.",
    );
  });

  it("refuses a standard library whose notice is not kept", () => {
    synthetic([CRATE, PLATFORM, STD]);
    write();
    rmSync(join(root, "notices", "rust-1.98.1-library-NOTICE.html"));
    expect(() => assertDashWasmSdkLicenses({ root })).toThrow(
      `The library notice of rustc ${RUSTC} is not kept in notices/.`,
    );
  });
});
