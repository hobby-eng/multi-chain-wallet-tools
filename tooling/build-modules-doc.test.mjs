// docs/dev/RELEASING.md lists each tool's coins and gives example commands: the lists follow the
// tools' manifests, and each example builds what its comment says (AUD-039-DOC002). The Inspector's
// coin list is checked in documented-capabilities.test.mjs.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUILD_PROFILES } from "./build-profiles.mjs";
import { parseBuildSelection } from "./build-selection.mjs";
import { PSBT_INSPECTOR_COINS, psbtFeatureCoins } from "./psbt-inspector-coins.mjs";
import { TOOL_MANIFESTS } from "./tool-manifests.mjs";

const doc = readFileSync(new URL("../docs/dev/RELEASING.md", import.meta.url), "utf8");
/** The Deriver's backup formats, which an example "without any backup format" must leave out. */
const BACKUP_FEATURES = [
  "seedqr",
  "mnemocode",
  "mnemocode-cards",
  "mhfe",
  "slip39",
  "codex32",
  "sskr",
  "gordian-envelope",
];

/** The coin ids of the first sentence of the "Coins:" line in the section `heading`. */
function documentedCoins(heading) {
  const section = doc.split(`\n### ${heading}\n`)[1] ?? "";
  const line = section.split("\n").find((text) => text.startsWith("Coins:")) ?? "";
  return [...line.slice(0, line.indexOf(".")).matchAll(/`([a-z-]+)`/gu)].map(([, id]) => id);
}

/** Each `pnpm build:html` example that names a tool, with the comment above it. */
function examples() {
  const found = [];
  let comment = "";
  for (const block of doc.match(/```sh\n[\s\S]*?```/gu) ?? [])
    for (const line of block.replaceAll("\\\n", " ").split("\n")) {
      if (line.startsWith("#")) comment += `${line.slice(1).trim()} `;
      else if (line.startsWith("pnpm build:html -- ") && line.includes("--tool")) {
        found.push({ comment: comment.trim(), args: line.split(/\s+/u).slice(3) });
        comment = "";
      } else comment = "";
    }
  return found;
}

/** The coins and features that the build of `args` selects, as the build scripts resolve them. */
function resolved(args) {
  const value = (name) => args[args.indexOf(name) + 1];
  const profile = BUILD_PROFILES[value("--profile")];
  return parseBuildSelection(value("--tool"), profile, args.toSpliced(args.indexOf("--tool"), 2));
}

describe("the selective build guide", () => {
  it.each([
    ["Derivation Tool", "key-derivation"],
    ["Activity Viewer", "activity-viewer"],
  ])("lists every coin of the %s manifest", (heading, tool) => {
    expect(documentedCoins(heading)).toEqual([...TOOL_MANIFESTS[tool].coins]);
  });

  it("shares the Viewer coin list with the Scanner", () => {
    expect(doc.split("### Discovery Scanner")[1]?.split("\n### ")[0]).toContain(
      "](#activity-viewer)",
    );
    expect(documentedCoins("Activity Viewer")).toEqual([
      ...TOOL_MANIFESTS["discovery-scanner"].coins,
    ]);
  });

  it("names every coin whose messages the Inspector verifies", () => {
    const row = doc.split("\n").find((line) => line.startsWith("| `message-verification`")) ?? "";
    for (const id of psbtFeatureCoins("message-verification"))
      expect(row).toContain(PSBT_INSPECTOR_COINS.find((coin) => coin.id === id)?.name);
  });

  it("gives examples that build, the backup-free one without any backup format", () => {
    const all = examples();
    expect(all.length).toBeGreaterThan(5);
    for (const { args } of all) expect(() => resolved(args), args.join(" ")).not.toThrow();
    const backupFree = all.filter(({ comment }) => /without\b.*\bbackup/u.test(comment));
    expect(backupFree).toHaveLength(1);
    const { selected } = resolved(backupFree[0].args);
    expect(selected).toContain("derive");
    expect(selected.filter((feature) => BACKUP_FEATURES.includes(feature))).toEqual([]);
  });
});
