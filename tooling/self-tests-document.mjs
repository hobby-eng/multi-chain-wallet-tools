// docs/dev/SELF_TESTS.md: every check of each tool's startup and full self-test, for each edition, with a
// line on what it checks. tooling/write-self-tests-document.mjs reads the checks from the built
// pages, as they run them, and writes the document with this module. The document records a
// fingerprint of the self-test sources; tooling/self-tests-document.test.mjs fails when the sources
// have changed since, so that a changed check is written down before it is released.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

/** The document, relative to the repository root. */
export const SELF_TESTS_DOCUMENT_PATH = "docs/dev/SELF_TESTS.md";

/** The tools in the document's order, with their titles. */
export const SELF_TEST_TOOLS = Object.freeze([
  { id: "key-derivation", title: "Key Derivation tool" },
  { id: "discovery-scanner", title: "Discovery Scanner" },
  { id: "activity-viewer", title: "Activity Viewer" },
  { id: "psbt-inspector", title: "PSBT & Multisig Inspector" },
]);

/** A file whose name says that it defines or composes self-tests. */
const SELF_TEST_SOURCE = /self-?tests?[^/\\]*\.(?:ts|mjs)$/u;
const SKIPPED_PATH = /\.test\.|[/\\](?:tests|node_modules|generated|dist|launcher)[/\\]/u;

/**
 * The SHA-256 of every self-test source of `root` (each file under apps, packages and tooling whose
 * name holds "self-test", tests left out) and of this module, whose descriptions the document holds.
 */
export function selfTestSourceFingerprint(root) {
  const files = ["tooling/self-tests-document.mjs"];
  for (const base of ["apps", "packages", "tooling"])
    for (const entry of readdirSync(resolve(root, base), { recursive: true })) {
      const path = join(base, entry).replaceAll("\\", "/");
      if (SELF_TEST_SOURCE.test(path) && !SKIPPED_PATH.test(path) && !files.includes(path))
        files.push(path);
    }
  const hash = createHash("sha256");
  for (const path of files.sort()) {
    hash.update(path);
    hash.update("\0");
    hash.update(readFileSync(resolve(root, path)));
    hash.update("\0");
  }
  return hash.digest("hex");
}

const FINGERPRINT_LINE = /^Self-test sources: SHA-256 `([0-9a-f]{64})`\.$/mu;

/** The fingerprint that `markdown` records, or undefined. */
export function documentFingerprint(markdown) {
  return FINGERPRINT_LINE.exec(markdown)?.[1];
}

/** What each kind of check compares, by its name; the first rule that matches is taken. */
const DESCRIPTIONS = Object.freeze([
  [
    /^(\S+) (mainnet|testnet) path metadata$/u,
    (type, network) => `The ${network} path of ${type} matches the coin's protocol table.`,
  ],
  [/^(\S+) path boundary refusal$/u, (type) => `A path that ${type} does not allow is refused.`],
  [
    /master\/account extended-key integrity$/u,
    () => "The master key, its fingerprint and the account's extended key match the vector.",
  ],
  [
    /message signature/u,
    () => "Signs a message with a public test key and compares the signature with a known one.",
  ],
  [/public-input guard/iu, () => "Secret material typed as public input is refused."],
  [/refus|rejects?\b|not admitted|was admitted/iu, () => "An input that must fail is refused."],
  [/^Web Crypto randomness/u, () => "Two draws of the random source differ and are not empty."],
  [/^Blob Worker execution$/u, () => "Code runs in a Blob Worker as the page's CSP allows."],
  [/encode\/decode|round trip/iu, () => "Encodes a public vector and decodes it back unchanged."],
  [
    /\bBIP38\b/u,
    () =>
      "Encrypts or decrypts a private key and compares it with a known answer: BIP38's vectors, or for another coin an answer computed independently.",
  ],
  [/^Descriptor checksum/u, () => "Computes BIP380's checksum and refuses a changed descriptor."],
  [/decoding/iu, () => "Decodes a known input and compares the fields it reads."],
  [/message verification/iu, () => "Verifies a known signed message."],
  [
    /multisig (?:policy|wallet)$/u,
    () => "Builds the sorted multisig script and address from known keys and compares them.",
  ],
]);

/** One line on what the check `name` compares. */
export function describeCheck(name) {
  for (const [pattern, describe] of DESCRIPTIONS) {
    const match = pattern.exec(name);
    if (match !== null) return describe(...match.slice(1));
  }
  return "Compares the result with a published or independently computed test vector.";
}

/** The checks of `full` that `startup` does not hold, each as often as it is left over. */
export function fullOnlyChecks(startup, full) {
  const remaining = new Map();
  for (const check of startup) remaining.set(check, (remaining.get(check) ?? 0) + 1);
  return full.filter((check) => {
    const count = remaining.get(check) ?? 0;
    if (count === 0) return true;
    remaining.set(check, count - 1);
    return false;
  });
}

const cell = (text) => text.replaceAll("|", "\\|");

/** A table of `checks`, a check that runs more than once with its count. */
function table(checks) {
  const counts = new Map();
  for (const check of checks) counts.set(check, (counts.get(check) ?? 0) + 1);
  const rows = [...counts].map(
    ([check, count]) =>
      `| ${cell(check)}${count > 1 ? ` (${count} cases)` : ""} | ${cell(describeCheck(check))} |`,
  );
  return ["| Check | What it checks |", "| --- | --- |", ...rows].join("\n");
}

const count = (checks) =>
  `${checks.length.toLocaleString("en-US")} check${checks.length === 1 ? "" : "s"}`;

/** The section of one tool's edition: its startup checks, then what its full self-test adds. */
function editionSection({ editionName, startup, full }) {
  const parts = [
    `### ${editionName}`,
    `The startup self-test runs ${count(startup)}.`,
    table(startup),
  ];
  if (full !== undefined) {
    const added = fullOnlyChecks(startup, full);
    // A tool without slower checks runs its startup checks again, which the table above lists.
    if (added.length === 0)
      parts.push(`The full self-test runs ${count(full)}: the startup checks again.`);
    else
      parts.push(
        `The full self-test runs ${count(full)}: the startup checks again and ${count(added)} more.`,
        table(added),
      );
  }
  return parts.join("\n\n");
}

/**
 * The document for `fingerprint` and `tools`: for each tool of SELF_TEST_TOOLS, its editions with
 * `editionName`, the `startup` checks and, where the tool has a full self-test, its `full` ones.
 */
export function renderSelfTestsDocument(fingerprint, tools) {
  const sections = SELF_TEST_TOOLS.map(({ id, title }) => {
    const editions = tools[id];
    if (editions === undefined) throw new Error(`The self-tests of ${title} are missing.`);
    return [`## ${title}`, ...editions.map(editionSection)].join("\n\n");
  });
  return `${[
    "# Self-tests",
    "Each tool checks itself with public test data before it opens its controls: the startup self-test runs when the page loads, and the full self-test when you press **Run the full self-test** in the Release passport. A failure keeps the tool's controls closed and names the check under the passport. This document lists every check of each tool and edition, as the built pages run them.",
    "It is generated by `pnpm self-tests:doc` from the pages in `dist/`; do not edit it by hand. A unit test compares the fingerprint below with the self-test sources and fails when they have changed since.",
    `Self-test sources: SHA-256 \`${fingerprint}\`.`,
    ...sections,
  ].join("\n\n")}\n`;
}
