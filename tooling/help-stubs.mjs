// Appends to docs/HELP.md a stub section (anchor, heading, stub marker) for every tag in the code
// that has no section yet, so that a new feature, coin or field comes with the skeleton of its
// help. The check of the help document (help-document.test.mjs) fails until each stub is written
// out and moved to its place. Usage: pnpm help:stubs
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { HELP_DOCUMENT_PATH, appendHelpStubs } from "./help-document.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const missing = appendHelpStubs(root);
console.log(
  missing.length === 0
    ? `Every tag has a section in ${HELP_DOCUMENT_PATH}.`
    : `Appended ${missing.length} stub section(s) to ${HELP_DOCUMENT_PATH}: ${missing.join(", ")}`,
);
