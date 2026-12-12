// notices/dash-wasm-sdk-LINKED_LICENSES.txt carries the licenses of the crates whose paths the Dash
// WASM SDK's WebAssembly names, and `pnpm check` (verify-project-facts.mjs) refuses it when it
// misses one or was written from another WebAssembly (R68 build-text M-2). The writer and the
// refusals run on synthetic roots: a synthetic WebAssembly packed as the SDK packs its own, and a
// synthetic crate in a synthetic registry folder.
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  assertDashWasmSdkLicenses,
  DASH_WASM_SDK_LICENSES,
  dashWasmSdkBytes,
  dashWasmSdkLicensesText,
  dashWasmSdkPaths,
} from "./dash-wasm-sdk-licenses.mjs";
import { RELEASE_LEGAL_DOCUMENTS } from "./release-legal-documents.mjs";

const repository = resolve(fileURLToPath(new URL("..", import.meta.url)));
const RUSTC = "48a229ceaefd4985c50990b14116b6d856af0985";

/** Panic paths as rustc writes them into a WebAssembly's data, between other data. */
const wasmOf = (...paths) => Buffer.from(`\0${paths.join("\0")}\0`, "latin1");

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

describe("the committed Dash WASM SDK license texts", () => {
  const committed = readFileSync(resolve(repository, DASH_WASM_SDK_LICENSES), "utf8");

  it("list every crate path of the installed WebAssembly", () => {
    expect(() => assertDashWasmSdkLicenses()).not.toThrow();
    const wasm = dashWasmSdkBytes();
    expect(createHash("sha256").update(wasm).digest("hex")).toBe(
      "87a3973dd04f46fe3d1f4faa7374de956c9333d21b597f469ecf410703c52348",
    );
    expect(committed).toContain(
      "\nWebAssembly SHA-256: 87a3973dd04f46fe3d1f4faa7374de956c9333d21b597f469ecf410703c52348\n",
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

  it("hold the texts taken from crates.io for the git crates published from the same commit", () => {
    expect(committed).toContain(
      "\ngrovedb-merk 7.0.0: MIT (git checkout grovedb-56f0eb1e3c96989f/5a39eaa/merk)\n",
    );
    expect(committed).toContain(
      "\ngit checkout rust-dashcore-c6b13647c01f74b9/3905d94/dash: not reproduced\n",
    );
    expect(committed).toContain(
      "\nRust standard library: Rust 1.98.1 (rustc 48a229ceaefd4985c50990b14116b6d856af0985); its notices are Rust-1.98.1-library-NOTICE.html.\n",
    );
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

  /** A root whose installed SDK embeds a WebAssembly naming `paths`, with one synthetic crate. */
  function synthetic(paths, { licenseFiles = true } = {}) {
    const sdk = join(root, "node_modules", "@dashevo");
    mkdirSync(join(sdk, "evo-sdk"), { recursive: true });
    mkdirSync(join(sdk, "wasm-sdk", "dist"), { recursive: true });
    for (const name of ["evo-sdk", "wasm-sdk"])
      writeFileSync(
        join(sdk, name, "package.json"),
        JSON.stringify({ name: `@dashevo/${name}`, version: "5.1.1" }),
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
    const crate = join(registry(), "synthetic-crate-1.2.3");
    mkdirSync(crate, { recursive: true });
    writeFileSync(
      join(crate, "Cargo.toml"),
      '[package]\nname = "synthetic-crate"\nversion = "1.2.3"\nlicense = "MIT OR Apache-2.0"\n',
    );
    if (licenseFiles) {
      writeFileSync(join(crate, "LICENSE-MIT"), "Synthetic MIT license text\n");
      writeFileSync(join(crate, "LICENSE-APACHE"), "Synthetic Apache license text\n");
    }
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
      `\n${rule}\ndashpay/platform 5.1.1 (packages/rs-dpp): MIT\n${rule}\n\n--- LICENSE of @dashevo/wasm-dpp 5.1.1, published from the same dashpay/platform release (registry.npmjs.org/@dashevo/wasm-dpp/-/wasm-dpp-5.1.1.tgz)\n\nThe MIT License (MIT)\n\nCopyright (c) 2017-2019 Dash Core Group, Inc.\n`,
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
    writeFileSync(
      join(root, DASH_WASM_SDK_LICENSES),
      written().replace("\nsynthetic-crate 1.2.3: MIT\n", "\n"),
    );
    // The section of the crate's text still names it after a rule, not in the list.
    expect(() => assertDashWasmSdkLicenses({ root })).not.toThrow();
    writeFileSync(
      join(root, DASH_WASM_SDK_LICENSES),
      written().replaceAll("\nsynthetic-crate 1.2.3: MIT\n", "\n"),
    );
    expect(() => assertDashWasmSdkLicenses({ root })).toThrow(
      "notices/dash-wasm-sdk-LINKED_LICENSES.txt does not list synthetic-crate 1.2.3.",
    );
    writeFileSync(
      join(root, DASH_WASM_SDK_LICENSES),
      dashWasmSdkLicensesText({ root, registry: registry() }).replace(
        "\ndashpay/platform packages/rs-dpp: MIT\n",
        "\n",
      ),
    );
    expect(() => assertDashWasmSdkLicenses({ root })).toThrow(
      "notices/dash-wasm-sdk-LINKED_LICENSES.txt does not list packages/rs-dpp.",
    );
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
