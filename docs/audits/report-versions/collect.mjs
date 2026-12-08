/**
 * Collects the audit reports filed as pairs AUD-NNN-<date>.md and .json into one record per
 * version, docs/audits/<version>.md and its JSON twin docs/audits/json/<version>.json, moves each
 * audit's harness folder to docs/audits/harnesses/<version>/AUD-NNN/, and keeps every former file
 * recoverable byte for byte. A documentation-only migration: no audit is replayed, and no finding,
 * verdict, count, hash or evidence changes. The modules beside this one hold the rules:
 * version-records.mjs (layout and recovery), reports.mjs (the reports, versions and verdicts),
 * register.mjs (the findings register), version-files.mjs (the two files of a version),
 * references.mjs (moved paths and links), migration.mjs (the collection) and record.mjs (its
 * record, check, recovery and later stages).
 *
 * Usage, from the repository root:
 *   node docs/audits/report-versions/collect.mjs plan <directory>  # writes what apply would write
 *   node docs/audits/report-versions/collect.mjs apply             # once, then never again
 *   node docs/audits/report-versions/collect.mjs check             # every former file comes back
 *   node docs/audits/report-versions/collect.mjs recover AUD-028 <directory>
 *   node docs/audits/report-versions/collect.mjs record <stage> <before-directory> <path>...
 * `recover` writes an audit's former pair and, if it had one, its former harness folder into
 * <directory>. `record` adds a later edit of the files to record.json under its stage, their bytes
 * before it read from <before-directory>/<path>. Exit status 1 on any error.
 */
import { resolve } from "node:path";
import { apply, plan } from "./migration.mjs";
import { check, recordStage, recover } from "./record.mjs";

function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (command === "plan" && rest.length === 1) return plan(resolve(rest[0]));
  if (command === "apply" && rest.length === 0) return apply();
  if (command === "check" && rest.length === 0) return check();
  if (command === "recover" && rest.length === 2) return recover(rest[0], resolve(rest[1]));
  if (command === "record" && rest.length >= 3)
    return recordStage(rest[0], resolve(rest[1]), rest.slice(2));
  console.error(
    "Usage: collect.mjs plan <directory> | apply | check | recover AUD-NNN <directory> | " +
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
