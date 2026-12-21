import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";
import { BROWSER_BUNDLE, bundleText } from "./html-artifact.mjs";
import { WORKBOOK_ZIP_MODULE, workbookZipPlugin } from "./workbook-zip.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
/** What a page's bundle of write-excel-file's workbook export holds, with `plugins`. */
async function workbookBundle(plugins) {
  const bundled = await build({
    ...BROWSER_BUNDLE,
    absWorkingDir: root,
    stdin: {
      contents:
        'import writeExcelFile from "write-excel-file/universal";\nglobalThis.toBlob = () => writeExcelFile([[{ value: "x" }]]).toBlob();',
      resolveDir: resolve(root, "apps/activity-viewer/src"),
      loader: "js",
    },
    plugins,
    metafile: true,
  });
  return { text: bundleText(bundled, "workbook"), inputs: Object.keys(bundled.metafile.inputs) };
}

describe("the workbook export's zip in a page bundle", () => {
  it("is fflate's synchronous zip, so that the bundle starts no worker", async () => {
    // Without the plugin, write-excel-file's async zip brings fflate's worker.
    const asynchronous = await workbookBundle([]);
    expect(asynchronous.text).toContain("Worker(");
    const synchronous = await workbookBundle([workbookZipPlugin(root)]);
    expect(synchronous.text).not.toContain("Worker(");
    expect(synchronous.text).not.toContain('addEventListener("error"');
    expect(synchronous.inputs).toContain(WORKBOOK_ZIP_MODULE);
  });

  it("takes fflate and its sub-paths from write-excel-file's own modules only", () => {
    let resolver;
    workbookZipPlugin(root).setup({
      onResolve: (options, callback) => (resolver = { options, callback }),
    });
    const { filter } = resolver.options;
    for (const specifier of ["fflate", "fflate/browser"]) expect(filter.test(specifier)).toBe(true);
    expect(filter.test("fflate-like")).toBe(false);
    const own =
      "/x/node_modules/.pnpm/write-excel-file@4.1.21_bare-buffer@3.7.4/node_modules/write-excel-file/modules/zip/zipToArrayBuffer.js";
    expect(resolver.callback({ importer: own })).toEqual({
      path: resolve(root, WORKBOOK_ZIP_MODULE),
    });
    // A checkout under a folder named write-excel-file keeps its own imports of fflate.
    const project = "/home/u/write-excel-file/repo/packages/export-core/src/zip-archive.ts";
    expect(resolver.callback({ importer: project })).toBeUndefined();
  });
});
