import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

// The Markdown documents of the repository and the check of their relative links, which `pnpm check`
// runs (tooling/verify-project-facts.mjs) on the host and in the reproducible container.

/**
 * The Markdown files under `root`, without Git's folder, dependencies, build output and the ignored
 * evidence folders of audits. That evidence holds machine-local links from its own historical run;
 * each audit checks those bindings itself, and they are not current project documents.
 */
export function markdownFiles(root, directory = root, output = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if ([".git", ".pnpm-store", "dist", "node_modules", "target"].includes(entry.name)) continue;
    if (directory === resolve(root, "docs/audits") && /^AUD-\d+-evidence$/u.test(entry.name))
      continue;
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) markdownFiles(root, path, output);
    else if (entry.name.endsWith(".md")) output.push(path);
  }
  return output;
}

/** Upstream files vendored byte for byte keep their links, which are relative to their own repository. */
const VENDORED_UPSTREAM_MARKDOWN = Object.freeze([
  "packages/recovery-mnemocode-wasm/THIRD_PARTY_NOTICES.md",
]);

/**
 * Links of hash-bound audit records whose targets are gone, or exist only after a build, each named
 * here and kept as it was: the reports collected in the 0.1.5 record link source files that later
 * changes removed, the draft notes of v0.1.5, renamed when that version became v0.2.0, and the
 * pages whose hashes the record lists, in dist/; the AUD-030 parity matrix, whose
 * bytes AUD-030 and AUD-034 record, links a sibling repository's file that the sibling's current
 * history no longer holds (MnemoCode's AUD-021 harness notes; MnemoCode's audits now run from
 * AUD-001 again). Every other link is checked, the version records' included.
 */
const FROZEN_LINKS = new Map([
  [
    "docs/audits/0.1.5.md",
    new Set([
      "../../apps/discovery-scanner/src/coins/ethereum/shared.ts",
      "../../packages/coin-protocols/src/coins/bitcoin/legacy.ts",
      // The SSKR module's build script, gone with the module when MnemoCode took SSKR over.
      "../../tooling/build-recovery-sskr-wasm.mjs",
      // The footers' protocol lists, gone when the footers stopped listing protocols.
      "../../tooling/tool-protocol-footer.mjs",
      // The draft notes of v0.1.5, now docs/releases/v0.2.0.md.
      "../../docs/releases/v0.1.5.md",
      // The eight pages whose hashes the record lists, in the dist/ build output, which a fresh
      // checkout and the reproducible container (.dockerignore) lack (AUD-038-BLD001).
      "../../dist/dash-community-edition/activity-viewer/Dash_Community_Activity_Viewer.html",
      "../../dist/dash-community-edition/discovery-scanner/Dash_Community_Discovery_Scanner.html",
      "../../dist/dash-community-edition/key-derivation/Dash_Community_Key_Derivation_Tool.html",
      "../../dist/dash-community-edition/psbt-inspector/Dash_Community_PSBT_Multisig_Inspector.html",
      "../../dist/multi-chain-edition/activity-viewer/Wallet_Activity_Viewer.html",
      "../../dist/multi-chain-edition/discovery-scanner/Wallet_Discovery_Scanner.html",
      "../../dist/multi-chain-edition/key-derivation/Wallet_Key_Derivation_Tool.html",
      "../../dist/multi-chain-edition/psbt-inspector/PSBT_Multisig_Inspector.html",
    ]),
  ],
  [
    "docs/audits/harnesses/0.1.5/AUD-030/parity-matrix.md",
    new Set(["../../../../../../mnemocode/docs/audits/AUD-021-harnesses/parity-notes.md"]),
  ],
]);

/**
 * The file part of a link destination: without its fragment, and without the angle brackets of
 * CommonMark's `<…>` form, which lets a destination hold parentheses. The link pattern stops at the
 * first `)`, so a bracketed destination may arrive cut short; its scheme or path is still whole.
 */
function linkTarget(destination) {
  const bare = destination.startsWith("<") ? destination.slice(1).split(">")[0] : destination;
  return bare.split("#")[0];
}

/**
 * Throws on the first relative Markdown link under `root` whose target `exists` does not find,
 * except the links named in FROZEN_LINKS and those of vendored upstream files. `exists` is
 * existsSync; a test passes one that sees a tree without some folder.
 */
export function assertMarkdownLinks(root, exists = existsSync) {
  const frozen = new Map([...FROZEN_LINKS].map(([path, links]) => [resolve(root, path), links]));
  const vendored = new Set(VENDORED_UPSTREAM_MARKDOWN.map((path) => resolve(root, path)));
  for (const path of markdownFiles(root)) {
    if (vendored.has(path)) continue;
    const text = readFileSync(path, "utf8");
    for (const match of text.matchAll(/\[[^\]]+\]\(([^)]+)\)/gu)) {
      const target = linkTarget(match[1]);
      if (target === "" || /^[a-z]+:/iu.test(target)) continue;
      if (frozen.get(path)?.has(target)) continue;
      if (!exists(resolve(dirname(path), target)))
        throw new Error(`Broken relative Markdown link in ${path}: ${target}`);
    }
  }
}
