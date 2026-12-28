// notices/JavaScript-LICENSES.txt carries the license text of every npm package the pages bundle,
// and `pnpm check` (verify-project-facts.mjs) refuses it when a package lacks its text
// (R68 build-text M-1). The refusals run on synthetic roots: a package.json, a notices table and
// node_modules that hold either the installed packages or a synthetic package without a license.
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  assertJavaScriptLicenses,
  JAVASCRIPT_LICENSES,
  javascriptLicensesText,
  productionPackages,
} from "./javascript-licenses.mjs";
import { RELEASE_LEGAL_DOCUMENTS } from "./release-legal-documents.mjs";

const repository = resolve(fileURLToPath(new URL("..", import.meta.url)));
const committed = readFileSync(resolve(repository, JAVASCRIPT_LICENSES), "utf8");

describe("the committed JavaScript license texts", () => {
  it("are what the installed packages give, for every package of the notices' table", () => {
    expect(() => assertJavaScriptLicenses()).not.toThrow();
    expect(committed).toBe(javascriptLicensesText());
  });

  it("list each bundled package with the license taken", () => {
    const list = committed.split("\n\n")[2].split("\n");
    expect(list).toEqual([
      "@bitcoinerlab/miniscript 2.0.1: MIT",
      "@dashevo/evo-sdk 5.1.2: MIT",
      "@dashevo/wasm-sdk 5.1.2: MIT",
      "@isaacs/nonrecursive-glob-match 1.1.9: BlueOak-1.0.0",
      "@noble/ciphers 2.5.0: MIT",
      "@noble/curves 2.5.0: MIT",
      "@noble/hashes 2.5.0: MIT",
      "@scure/base 2.5.1: MIT",
      "@scure/bip32 2.5.0: MIT",
      "@scure/bip39 2.5.0: MIT",
      "@scure/btc-signer 2.5.0: MIT",
      "abort-controller 3.0.0: MIT",
      "archiver-node 9.0.1: MIT",
      "async 3.2.6: MIT",
      "b4a 1.9.1: Apache-2.0",
      "balanced-match 4.0.4: MIT",
      "bare-buffer 3.7.4: Apache-2.0",
      "bare-events 2.10.3: Apache-2.0",
      "bare-fs 4.10.0: Apache-2.0",
      "bare-path 3.1.3: Apache-2.0",
      "bare-stream 2.13.4: Apache-2.0",
      "bare-url 2.7.0: Apache-2.0",
      "base64-js 1.5.1: MIT",
      "bip68 1.0.4: ISC",
      "brace-expansion 5.1.6: MIT",
      "btcutil-js 0.5.0: MIT",
      "buffer 6.0.3: MIT",
      "buffer-crc32 1.0.0: MIT",
      "compress-commons 7.0.1: MIT",
      "crc-32 1.2.2: Apache-2.0",
      "crc32-stream 7.0.1: MIT",
      "event-target-shim 5.0.1: MIT",
      "events 3.3.0: MIT",
      "events-universal 1.0.1: Apache-2.0",
      "fast-fifo 1.3.2: MIT",
      "fflate 0.8.4: MIT",
      "ieee754 1.2.1: BSD-3-Clause",
      "is-stream 4.0.1: MIT",
      "micro-packed 0.12.0: MIT",
      "minimatch 11.0.19: BlueOak-1.0.0",
      "normalize-path 3.0.0: MIT",
      "process 0.11.10: MIT",
      "qr 0.7.2: MIT",
      "readable-stream 4.8.0: MIT",
      "readdir-glob 4.0.0: Apache-2.0",
      "safe-buffer 5.2.1: MIT",
      "streamx 2.28.1: MIT",
      "string_decoder 1.4.0: MIT",
      "tar-stream 3.3.0: MIT",
      "teex 1.0.1: MIT",
      "text-decoder 1.2.7: Apache-2.0",
      "uqr 0.1.3: MIT",
      "write-excel-file 4.1.21: MIT",
      "zip-stream 7.0.5: MIT",
    ]);
  });

  it("hold the copyright of each package, the kept and quoted ones too", () => {
    for (const holder of [
      "Copyright (c) 2026 Jose-Luis Landabaso - https://bitcoinerlab.com",
      "Copyright (c) 2017-2021 Dash Core Group, Inc.",
      "Copyright (c) 2022 Paul Miller (https://paulmillr.com)",
      "Daniel Cousens",
      "Arjun Barrett",
      "Patricio Palladino",
      "Project Nayuki",
    ])
      expect(committed, holder).toContain(holder);
    expect(committed).toContain(
      "--- dist/index.js, lines 2-3 (the package has no license file)\n\n// Copyright (c) 2026 Jose-Luis Landabaso - https://bitcoinerlab.com\n// Distributed under the MIT software license\n",
    );
  });

  it("hold the texts that the packages lack, from GitHub at the commits named (R68 build-text M-1)", () => {
    expect(committed).not.toContain("Not reproduced");
    const platform =
      "--- LICENSE.md (github.com/dashpay/platform at e3e594cec3c711c499b503353fe64d1d5d130ed6)\n\nThe MIT License (MIT)\n\nCopyright (c) 2017-2021 Dash Core Group, Inc.\n";
    for (const name of ["@dashevo/evo-sdk", "@dashevo/wasm-sdk"])
      expect(committed).toContain(`${name} 5.1.2: MIT\n${"=".repeat(78)}\n\n${platform}`);
    // bitcoinerlab/miniscript holds no license file: the MIT License of the SPDX list follows the
    // package's own notice.
    expect(committed).toContain(
      "// Distributed under the MIT software license\n\n--- text/MIT.txt (github.com/spdx/license-list-data at 31ba1a50e5397e00a304dbadc76531740e89ee48)\n\nMIT License\n\nCopyright (c) <year> <copyright holders>\n\nPermission is hereby granted",
    );
  });

  it("are released beside the pages as JavaScript-LICENSES.txt", () => {
    expect(RELEASE_LEGAL_DOCUMENTS).toContainEqual({
      name: "JavaScript-LICENSES.txt",
      source: "notices/JavaScript-LICENSES.txt",
    });
  });
});

describe("the check of the JavaScript license texts", () => {
  let root;

  /**
   * A root with `dependencies`, the notices' table listing `listed`, and the file it writes. Its
   * node_modules links the installed packages; with `{ installed: false }` it is an empty folder
   * under the root instead, so that a synthetic package made there never lands among the installed
   * ones (AUD-039-ARC003).
   */
  function synthetic(dependencies, listed, { installed = true } = {}) {
    mkdirSync(join(root, "apps"));
    mkdirSync(join(root, "packages"));
    mkdirSync(join(root, "notices"));
    mkdirSync(join(root, "docs"));
    if (installed) symlinkSync(resolve(repository, "node_modules"), join(root, "node_modules"));
    else mkdirSync(join(root, "node_modules"));
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "synthetic", dependencies }));
    const rows = listed.map(([name, version]) => `| \`${name}\` | ${version} | MIT |`);
    writeFileSync(
      join(root, "docs/THIRD_PARTY_NOTICES.md"),
      [
        "# Notices",
        "",
        "## JavaScript production dependencies",
        "",
        "| Package | Version | License |",
        "| --- | --- | --- |",
        ...rows,
        "",
        "## Next",
        "",
      ].join("\n"),
    );
  }

  const write = () =>
    writeFileSync(join(root, JAVASCRIPT_LICENSES), javascriptLicensesText({ root }));

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "synthetic-javascript-licenses-"));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("passes a root whose table lists exactly the packages it bundles", () => {
    synthetic({ fflate: "0.8.4" }, [["fflate", "0.8.4"]]);
    write();
    expect(productionPackages(root).map(({ name, version }) => `${name} ${version}`)).toEqual([
      "fflate 0.8.4",
    ]);
    expect(() => assertJavaScriptLicenses({ root })).not.toThrow();
  });

  it("refuses a package of the table that the file holds no text of", () => {
    synthetic({ fflate: "0.8.4" }, [
      ["fflate", "0.8.4"],
      ["uqr", "0.1.3"],
    ]);
    write();
    expect(() => assertJavaScriptLicenses({ root })).toThrow(
      "notices/JavaScript-LICENSES.txt holds no license text of uqr 0.1.3, which the notices list.",
    );
  });

  it("refuses a bundled package that the table does not list", () => {
    synthetic({ fflate: "0.8.4", uqr: "0.1.3" }, [["fflate", "0.8.4"]]);
    write();
    expect(() => assertJavaScriptLicenses({ root })).toThrow(
      "THIRD_PARTY_NOTICES.md's JavaScript table does not list uqr 0.1.3.",
    );
  });

  it("refuses a file that is not what the packages give", () => {
    synthetic({ fflate: "0.8.4" }, [["fflate", "0.8.4"]]);
    writeFileSync(
      join(root, JAVASCRIPT_LICENSES),
      javascriptLicensesText({ root }).replace("Arjun Barrett", "Someone Else"),
    );
    expect(() => assertJavaScriptLicenses({ root })).toThrow(
      "notices/JavaScript-LICENSES.txt is not what the installed packages give: run node tooling/javascript-licenses.mjs.",
    );
  });

  it("refuses a bundled package that holds no file of its license", () => {
    synthetic({ "synthetic-unlicensed": "1.0.0" }, [["synthetic-unlicensed", "1.0.0"]], {
      installed: false,
    });
    expect(lstatSync(join(root, "node_modules")).isSymbolicLink()).toBe(false);
    const folder = join(root, "node_modules", "synthetic-unlicensed");
    mkdirSync(folder, { recursive: true });
    writeFileSync(
      join(folder, "package.json"),
      JSON.stringify({ name: "synthetic-unlicensed", version: "1.0.0", license: "MIT" }),
    );
    writeFileSync(join(folder, "index.js"), "export default 1;\n");
    expect(() => javascriptLicensesText({ root })).toThrow(
      "synthetic-unlicensed 1.0.0 holds no file of its license.",
    );
    // The package was made in the test's own folder, never among the installed ones
    // (AUD-039-ARC003).
    expect(existsSync(resolve(repository, "node_modules", "synthetic-unlicensed"))).toBe(false);
  });
});
