// An XLSX export as a person saves it from a real browser, read back the way a spreadsheet
// application opens it: a ZIP package with its content types, a workbook and at least one sheet.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";

/**
 * Clicks `button` of `page`, waits for the .xlsx file it downloads and returns the text of the
 * workbook's XML parts (sheets, shared strings, styles), so a caller can look for values in it.
 */
export async function downloadedWorkbook(page, button) {
  const download = page.waitForEvent("download");
  await button.click();
  const file = await download;
  assert.match(file.suggestedFilename(), /\.xlsx$/u, "The workbook download is no .xlsx file");
  const parts = unzipSync(new Uint8Array(readFileSync(await file.path())));
  await file.delete();
  for (const part of ["[Content_Types].xml", "xl/workbook.xml"])
    assert.ok(parts[part], `The downloaded workbook has no ${part}`);
  const names = Object.keys(parts);
  assert.ok(
    names.some((name) => /^xl\/worksheets\/sheet\d+\.xml$/u.test(name)),
    "The downloaded workbook has no sheet",
  );
  return names
    .filter((name) => name.startsWith("xl/") && name.endsWith(".xml"))
    .map((name) => strFromU8(parts[name]))
    .join("\n");
}
