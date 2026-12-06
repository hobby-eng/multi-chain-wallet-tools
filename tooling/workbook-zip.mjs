// The build's answer to write-excel-file's imports of fflate: packages/export-core/src/workbook-zip.ts,
// whose `zip` builds a workbook with fflate's synchronous zipSync. fflate's async functions, and the
// Blob worker each would start, then reach no page (CORE-55).
import { resolve } from "node:path";

/** The module that write-excel-file's imports of "fflate" resolve to, from the checkout's root. */
export const WORKBOOK_ZIP_MODULE = "packages/export-core/src/workbook-zip.ts";

/** A module of the write-excel-file package, as pnpm installs it under node_modules. */
const WRITE_EXCEL_FILE_MODULE = /[\\/]node_modules[\\/]write-excel-file[\\/]/u;

/**
 * An esbuild plugin that resolves "fflate" and its sub-paths, imported by a module of
 * write-excel-file, to WORKBOOK_ZIP_MODULE under `root`; every other import of fflate resolves as
 * before. A write-excel-file update that takes another function from fflate by name fails the build
 * there until it is reviewed; one that reaches fflate otherwise (a namespace import) fails when it
 * calls the function, and a Dash build's worker check refuses a worker it would bring.
 */
export function workbookZipPlugin(root) {
  const path = resolve(root, WORKBOOK_ZIP_MODULE);
  return {
    name: "workbook-zip",
    setup(build) {
      // esbuild reads the filter as a Go regular expression, which takes no flags.
      build.onResolve({ filter: /^fflate(?:\/.*)?$/ }, ({ importer }) =>
        WRITE_EXCEL_FILE_MODULE.test(importer) ? { path } : undefined,
      );
    },
  };
}
