import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { takenLicense, takenLicenseFiles } from "./linked-licenses.mjs";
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
 * The MIT text of the dashpay/platform release whose npm packages ship none: the LICENSE that
 * @dashevo/wasm-dpp 5.1.1, published from the same release beside them, carries. It was taken
 * from registry.npmjs.org/@dashevo/wasm-dpp/-/wasm-dpp-5.1.1.tgz (integrity
 * sha512-mQ67E7CfkL8NK21SX3QOAt3gtMFWxJY8OwsNr0uMR5F6SA4k4vaUIJEv8ftcB9j8X+lxkYS+1qX+N6Wr8L0w5A==),
 * package/LICENSE. The Rust packages of the same release in the Dash WASM SDK's WebAssembly take it
 * too (dash-wasm-sdk-licenses.mjs).
 */
export const DASH_PLATFORM_LICENSE = Object.freeze({
  license: "MIT",
  folder: "dashevo-wasm-dpp-5.1.1",
  file: "LICENSE",
  source:
    "LICENSE of @dashevo/wasm-dpp 5.1.1, published from the same dashpay/platform release (registry.npmjs.org/@dashevo/wasm-dpp/-/wasm-dpp-5.1.1.tgz)",
  gap: "the root LICENSE.md of github.com/dashpay/platform at commit e7af551dec01c30683dfd231822d5c350628a95f (v5.1.1), which THIRD_PARTY_NOTICES.md names as the reference of its license and which could not be read here; the LICENSE of the sibling package @dashevo/wasm-dpp 5.1.1 stands for it",
});

/**
 * The packages published without a license file, by name and version: a text kept in
 * tooling/linked-license-texts/ with where it came from, and the license of a manifest that names
 * none; or the copyright notice that the package's own file carries. `gap` names the upstream text
 * that is not reproduced, for the maintainer to add. A new version is refused until it is looked
 * at again.
 */
const PUBLISHED_WITHOUT_LICENSE = Object.freeze({
  "@bitcoinerlab/miniscript 2.0.1": {
    notice: { file: "dist/index.js", lines: [2, 3] },
    gap: "the LICENSE of github.com/bitcoinerlab/miniscript at commit 3dcc489f730d77b7b18e778cfac6a99036ee345d, from which npm records 2.0.1 was published; no version of the npm package carries it",
  },
  "@dashevo/evo-sdk 5.1.1": { supplied: DASH_PLATFORM_LICENSE },
  "@dashevo/wasm-sdk 5.1.1": { supplied: DASH_PLATFORM_LICENSE },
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
          PUBLISHED_WITHOUT_LICENSE[`${dependency.name} ${dependency.version}`]?.supplied
            ?.license ??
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

/** The text of the license file `file` that `supplied` keeps in tooling/linked-license-texts/. */
export function suppliedText(root, supplied) {
  return readFileSync(
    resolve(root, "tooling/linked-license-texts", supplied.folder, `${supplied.file}.txt`),
    "utf8",
  ).trim();
}

/** The license texts of `item`, each with its file, and the upstream text missing, if any. */
function licenseTexts(item, root) {
  const own = takenLicenseFiles(readdirSync(item.folder), item.license).map((file) => ({
    file,
    text: readFileSync(join(item.folder, file), "utf8").trim(),
  }));
  const without = PUBLISHED_WITHOUT_LICENSE[`${item.name} ${item.version}`];
  if (own.length > 0) {
    if (without !== undefined)
      throw new Error(`${item.name} ${item.version} has a license file now: drop its kept text.`);
    return { texts: own };
  }
  if (without === undefined)
    throw new Error(`${item.name} ${item.version} holds no file of its license.`);
  if (without.supplied !== undefined)
    return {
      texts: [{ file: without.supplied.source, text: suppliedText(root, without.supplied) }],
      gap: without.supplied.gap,
    };
  const { file, lines } = without.notice;
  const notice = readFileSync(join(item.folder, file), "utf8")
    .split("\n")
    .slice(lines[0] - 1, lines[1])
    .join("\n");
  if (!/Copyright/u.test(notice))
    throw new Error(`${item.name} ${item.version}: ${file} no longer holds its copyright notice.`);
  return {
    texts: [
      {
        file: `${file}, lines ${lines[0]}-${lines[1]} (the package has no license file)`,
        text: notice,
      },
    ],
    gap: without.gap,
  };
}

/** The text of notices/JavaScript-LICENSES.txt, from the installed packages as they are now. */
export function javascriptLicensesText({ root = defaultRoot } = {}) {
  const packages = productionPackages(root).map((item) => ({
    ...item,
    ...licenseTexts(item, root),
  }));
  const gaps = packages.filter(({ gap }) => gap !== undefined);
  const rule = "=".repeat(78);
  const parts = [
    "Licenses of the npm packages bundled into the standalone pages",
    "",
    "Written by tooling/javascript-licenses.mjs from the packages as pnpm installs them; do not edit it.",
    "Packages: the production dependencies of package.json and of the workspace packages, and every",
    "package that they depend on in turn.",
    "Of a package offered under several licenses, MIT is taken where it is one of them.",
    "",
    "Not reproduced here, for the maintainer to add:",
    ...gaps.map(({ name, version, gap }) => `- ${name} ${version}: ${gap}.`),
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
  const table = readFileSync(resolve(root, "THIRD_PARTY_NOTICES.md"), "utf8")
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
  if (process.argv.includes("--check")) {
    assertJavaScriptLicenses();
    console.log(`${JAVASCRIPT_LICENSES} holds the license of every bundled npm package.`);
  } else {
    writeFileSync(resolve(defaultRoot, JAVASCRIPT_LICENSES), javascriptLicensesText());
    console.log(`Wrote ${JAVASCRIPT_LICENSES}.`);
  }
}
