import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DISABLED_INSPECTOR_MODULES } from "./psbt-inspector-composition.mjs";

const SOURCE = new URL("../apps/psbt-inspector/src/", import.meta.url);

/** The value names each Inspector source imports from `path`, such as "./descriptor.js". */
function importedNames(path) {
  const names = new Set();
  for (const file of readdirSync(SOURCE).filter((name) => name.endsWith(".ts"))) {
    const text = readFileSync(new URL(file, SOURCE), "utf8");
    const pattern = new RegExp(
      `import\\s*\\{([^}]*)\\}\\s*from\\s*"${path.replaceAll(".", "\\.")}"`,
      "gu",
    );
    for (const [, list] of text.matchAll(pattern))
      for (const entry of list.split(","))
        if (entry.trim() !== "" && !entry.trim().startsWith("type "))
          names.add(entry.trim().split(/\s+as\s+/u)[0]);
  }
  return [...names];
}

describe("every stand-in exports what the Inspector's sources import from it (AUD-035-BLD006)", () => {
  it.each(Object.entries(DISABLED_INSPECTOR_MODULES))("%s", async (path, source) => {
    const stub = await import(`data:text/javascript,${encodeURIComponent(source)}`);
    for (const name of importedNames(path)) expect(stub, `${path} ${name}`).toHaveProperty(name);
  });
});
