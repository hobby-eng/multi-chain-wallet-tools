import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { sourceFiles } from "./artifact-checks.mjs";

/** The folders whose TypeScript sources the Evo SDK read-only check reads, for each tool. */
export const EVO_SDK_CHECKED_FOLDERS = new Map([
  ["activity-viewer", ["apps/activity-viewer/src", "packages/dash-network/src"]],
  ["discovery-scanner", ["apps/discovery-scanner/src", "packages/dash-network/src"]],
]);

const CODE_FILE = /\.[cm]?[jt]sx?$/u;
// A package name or a path into node_modules, as pnpm's store spells it too.
const NAMES_EVO_SDK = /@dashevo[/+]/u;

/** The code files under apps/*\/src and packages/*\/src that name an @dashevo package. */
function evoSdkNamingFiles(root) {
  return ["apps", "packages"].flatMap((group) =>
    readdirSync(join(root, group), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && existsSync(join(root, group, entry.name, "src")))
      .flatMap((entry) =>
        readdirSync(join(root, group, entry.name, "src"), { withFileTypes: true, recursive: true })
          .filter((file) => file.isFile() && CODE_FILE.test(file.name))
          .map((file) => join(file.parentPath, file.name))
          .filter((path) => NAMES_EVO_SDK.test(readFileSync(path, "utf8")))
          .map((path) => relative(root, path).split(sep).join("/")),
      ),
  );
}

/**
 * The TypeScript sources the read-only check reads for `toolId`. Throws first when a code file
 * under apps/*\/src or packages/*\/src names an @dashevo package but is not a TypeScript source
 * that a tool's check reads, so that no SDK importer escapes the check.
 */
export function evoSdkCheckedSources(root, toolId) {
  const folders = EVO_SDK_CHECKED_FOLDERS.get(toolId);
  if (folders === undefined) throw new Error(`No Evo SDK read-only check covers ${toolId}.`);
  const checked = [...EVO_SDK_CHECKED_FOLDERS.values()].flat();
  const unchecked = evoSdkNamingFiles(root).filter(
    (path) => !path.endsWith(".ts") || !checked.some((folder) => path.startsWith(`${folder}/`)),
  );
  if (unchecked.length > 0)
    throw new Error(
      `These sources name an Evo SDK package outside the read-only check: ${unchecked.join(", ")}.`,
    );
  return folders.flatMap((folder) => sourceFiles(join(root, folder)).map(({ path }) => path));
}
