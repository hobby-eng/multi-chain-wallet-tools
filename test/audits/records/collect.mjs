// Verify an archive or recover a report pair and its scripts. See test/audits/README.md.
import { resolve } from "node:path";
import { check, recordStage, recover } from "./record.mjs";

function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (command === "check" && rest.length === 0) return check();
  if (command === "recover" && rest.length === 2) return recover(rest[0], resolve(rest[1]));
  if (command === "record" && rest.length >= 3)
    return recordStage(rest[0], resolve(rest[1]), rest.slice(2));
  console.error(
    "Usage: collect.mjs check | recover AUD-NNN <directory> | " +
      "record <stage> <before-directory> <path>...",
  );
  return 1;
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
