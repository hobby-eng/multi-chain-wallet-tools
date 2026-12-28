import { replaceFile } from "./replace-file.mjs";
import { admitBuildArguments } from "./build-arguments.mjs";
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { keptLicenseTexts, takenLicense, takenLicenseFiles } from "./linked-licenses.mjs";
import { isMainScript } from "./run-script.mjs";

/**
 * The license texts of every npm package that the standalone pages bundle, read from the packages
 * as pnpm installed them: MIT and ISC ask for the copyright and permission notice to travel with
 * every copy, which a flat release carries beside its pages (release-legal-documents.mjs) (R68
 * build-text M-1). The packages are the production dependencies of package.json and of the
 * workspace packages, and every package that they depend on in turn: THIRD_PARTY_NOTICES.md's
 * JavaScript production table lists each of them. The files that hold a license and the choice
 * of MIT where it is offered are linked-licenses.mjs's, as for the crates.
 *
 *   node tooling/javascript-licenses.mjs           writes notices/JavaScript-LICENSES.txt
 *   node tooling/javascript-licenses.mjs --check   fails when the file is not what the packages give
 *
 * verify-project-facts.mjs, and so `pnpm check`, runs the check offline.
 */

const defaultRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

/** The written file, released as JavaScript-LICENSES.txt. */
export const JAVASCRIPT_LICENSES = "notices/JavaScript-LICENSES.txt";

/**
 * The MIT text of the dashpay/platform release whose npm packages ship none: the root LICENSE.md
 * of the repository at the release's commit, which the npm manifests and tarballs omit. The Rust
 * packages of the same release in the Dash WASM SDK's WebAssembly take it too
 * (dash-wasm-sdk-licenses.mjs).
 */
export const DASH_PLATFORM_LICENSE = Object.freeze({
  license: "MIT",
  repository: "github.com/dashpay/platform",
  commit: "e3e594cec3c711c499b503353fe64d1d5d130ed6",
  folder: "dashpay-platform-e3e594c",
  files: ["LICENSE.md"],
});

/**
 * The packages published without a license file, by name and version: the copyright notice that
 * the package's own file carries, and the texts kept in tooling/linked-license-texts/ with where
 * they came from (keptLicenseTexts). A new version is refused until it is looked at again.
 */
const PUBLISHED_WITHOUT_LICENSE = Object.freeze({
  // The repository holds no license file either, at commit 3dcc489f730d77b7b18e778cfac6a99036ee345d,
  // from which npm records 2.0.1 was published, or since; its package.json and README name MIT.
  // The text is the MIT License of the SPDX License List.
  "@bitcoinerlab/miniscript 2.0.1": {
    notice: { file: "dist/index.js", lines: [2, 3] },
    kept: {
      license: "MIT",
      repository: "github.com/spdx/license-list-data",
      commit: "31ba1a50e5397e00a304dbadc76531740e89ee48",
      folder: "spdx-license-list-data-31ba1a5",
      files: ["text/MIT.txt"],
    },
  },
  "@dashevo/evo-sdk 5.1.2": { kept: DASH_PLATFORM_LICENSE },
  "@dashevo/wasm-sdk 5.1.2": { kept: DASH_PLATFORM_LICENSE },
});

/** The folder of the package `name` that code in `from` imports, as Node and esbuild find it. */
export function packageFolder(name, from) {
  for (let folder = from; ; folder = dirname(folder)) {
    const candidate = join(folder, "node_modules", name);
    if (existsSync(join(candidate, "package.json"))) return realpathSync(candidate);
    if (dirname(folder) === folder) throw new Error(`${name} is not installed for ${from}.`);
  }
}

/** The importers whose production dependencies the pages bundle: the root and each workspace. */
function importers(root) {
  const workspaces = ["apps", "packages"].flatMap((parent) =>
    readdirSync(resolve(root, parent))
      .map((name) => resolve(root, parent, name))
      .filter((folder) => existsSync(join(folder, "package.json"))),
  );
  return [root, ...workspaces];
}

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

/** The installed packages that the importers' production dependencies reach, by name and version. */
export function productionPackages(root = defaultRoot) {
  const workspace = new Set(importers(root).map((folder) => realpathSync(folder)));
  const packages = new Map();
  const waiting = importers(root).map((folder) => ({
    folder,
    manifest: readJson(join(folder, "package.json")),
  }));
  while (waiting.length > 0) {
    const { folder, manifest } = waiting.pop();
    for (const name of Object.keys(manifest.dependencies ?? {})) {
      const found = packageFolder(name, folder);
      if (workspace.has(found) || [...packages.values()].some((item) => item.folder === found))
        continue;
      const dependency = readJson(join(found, "package.json"));
      packages.set(`${dependency.name} ${dependency.version}`, {
        name: dependency.name,
        version: dependency.version,
        license:
          dependency.license ??
          PUBLISHED_WITHOUT_LICENSE[`${dependency.name} ${dependency.version}`]?.kept?.license ??
          "",
        folder: found,
      });
      waiting.push({ folder: found, manifest: dependency });
    }
  }
  // Plain code-unit order, the same on every system, as the file is compared byte for byte.
  return [...packages.values()].sort((a, b) =>
    `${a.name} ${a.version}` < `${b.name} ${b.version}` ? -1 : 1,
  );
}

/** The license texts of `item`, each with its file. */
function licenseTexts(item, root) {
  const own = takenLicenseFiles(readdirSync(item.folder), item.license).map((file) => ({
    file,
    text: readFileSync(join(item.folder, file), "utf8").trim(),
  }));
  const without = PUBLISHED_WITHOUT_LICENSE[`${item.name} ${item.version}`];
  if (own.length > 0) {
    if (without !== undefined)
      throw new Error(`${item.name} ${item.version} has a license file now: drop its kept text.`);
    return own;
  }
  if (without === undefined)
    throw new Error(`${item.name} ${item.version} holds no file of its license.`);
  if (without.notice === undefined) return keptLicenseTexts(without.kept, root);
  const { file, lines } = without.notice;
  const notice = readFileSync(join(item.folder, file), "utf8")
    .split("\n")
    .slice(lines[0] - 1, lines[1])
    .join("\n");
  if (!/Copyright/u.test(notice))
    throw new Error(`${item.name} ${item.version}: ${file} no longer holds its copyright notice.`);
  return [
    {
      file: `${file}, lines ${lines[0]}-${lines[1]} (the package has no license file)`,
      text: notice,
    },
    ...keptLicenseTexts(without.kept, root),
  ];
}

/** The text of notices/JavaScript-LICENSES.txt, from the installed packages as they are now. */
export function javascriptLicensesText({ root = defaultRoot } = {}) {
  const packages = productionPackages(root).map((item) => ({
    ...item,
    texts: licenseTexts(item, root),
  }));
  const rule = "=".repeat(78);
  const parts = [
    "Licenses of the npm packages bundled into the standalone pages",
    "",
    "Written by tooling/javascript-licenses.mjs from the packages as pnpm installs them; do not edit it.",
    "Packages: the production dependencies of package.json and of the workspace packages, and every",
    "package that they depend on in turn.",
    "Of a package offered under several licenses, MIT is taken where it is one of them.",
    "A license file that a package lacks is taken from its repository at the commit named beside",
    "it, or from the SPDX License List where the repository holds none.",
    "",
    ...packages.map(({ name, version, license }) => `${name} ${version}: ${takenLicense(license)}`),
  ];
  for (const { name, version, license, texts } of packages) {
    parts.push("", rule, `${name} ${version}: ${takenLicense(license)}`, rule);
    for (const { file, text } of texts) parts.push("", `--- ${file}`, "", text);
  }
  // Some upstream texts end their lines with CRLF; the repository keeps LF (.gitattributes), so
  // the file written here equals the file checked out.
  return `${parts.join("\n")}\n`.replace(/\r\n?/gu, "\n");
}

/**
 * Refuses a written file that is not what the installed packages give, and a package of the
 * notices' JavaScript production table that the file does not hold with its text, or the reverse.
 */
export function assertJavaScriptLicenses({ root = defaultRoot } = {}) {
  const output = resolve(root, JAVASCRIPT_LICENSES);
  if (!existsSync(output) || readFileSync(output, "utf8") !== javascriptLicensesText({ root }))
    throw new Error(
      `${JAVASCRIPT_LICENSES} is not what the installed packages give: run node tooling/javascript-licenses.mjs.`,
    );
  const table = readFileSync(resolve(root, "docs/THIRD_PARTY_NOTICES.md"), "utf8")
    .split("\n## JavaScript production dependencies\n")[1]
    ?.split("\n## ")[0];
  if (table === undefined)
    throw new Error("THIRD_PARTY_NOTICES.md has no JavaScript production dependency table.");
  const listed = [...table.matchAll(/^\| `([^`]+)`\s*\| ([^|]+?)\s*\|/gmu)].map(
    ([, name, version]) => `${name} ${version}`,
  );
  const held = productionPackages(root).map(({ name, version }) => `${name} ${version}`);
  for (const item of listed)
    if (!held.includes(item))
      throw new Error(
        `${JAVASCRIPT_LICENSES} holds no license text of ${item}, which the notices list.`,
      );
  for (const item of held)
    if (!listed.includes(item))
      throw new Error(`THIRD_PARTY_NOTICES.md's JavaScript table does not list ${item}.`);
}

if (isMainScript(import.meta.url)) {
  // Every option is known and given once: a typo fails before any work (AUD-036-BLD002).
  admitBuildArguments(process.argv.slice(2), { flags: ["--check"] });
  if (process.argv.includes("--check")) {
    assertJavaScriptLicenses();
    console.log(`${JAVASCRIPT_LICENSES} holds the license of every bundled npm package.`);
  } else {
    replaceFile(resolve(defaultRoot, JAVASCRIPT_LICENSES), javascriptLicensesText());
    console.log(`Wrote ${JAVASCRIPT_LICENSES}.`);
  }
}
