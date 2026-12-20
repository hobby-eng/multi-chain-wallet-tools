import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import {
  assertNoUnsafeInline,
  assertSingleDocument,
  styleHashOf,
} from "../../../tooling/artifact-checks.mjs";
const d = "docs/audits/AUD-039-evidence/";
const read = (p) => readFileSync(p, "utf8");
const json = (p) => JSON.parse(read(d + p + ".json"));
const operations = json("operations");
const extra = {};
for (const [path, list] of Object.entries(operations))
  if (!list.length) {
    const kind = path.includes("fuzz_targets/")
      ? "fuzz target"
      : path.includes(".test.") || path.includes("/tests/")
        ? "tests"
        : path.startsWith("docs/")
          ? "archive"
          : path.includes("/scripts/")
            ? "script"
            : path.endsWith("d.ts")
              ? "types"
              : "module";
    extra[path] = {
      kind,
      entries: read(path)
        .split("\n")
        .flatMap((line, i) =>
          /^(?:[ \t]*(?:it\(|test\(|describe\(|(?:export )?(?:async )?function |import |new |await |if \(|postMessage\(|self\.|fuzz_target!|#\[test\]|declare |(?:pub )?fn ))/.test(
            line,
          )
            ? [i + 1]
            : [],
        ),
    };
  }
writeFileSync(d + "entries.json", JSON.stringify(extra, null, 2) + "\n");
console.log(
  Object.fromEntries(
    Object.entries(Object.groupBy(Object.values(extra), (x) => x.kind)).map(([k, v]) => [
      k,
      v.length,
    ]),
  ),
);
for (const profile of ["multi-chain", "dash-community"])
  for (const tool of Object.keys(json("surface").tools)) {
    const name = profile + "/" + tool,
      bytes = readFileSync("dist/custom-builds/aud039-a3aafcc2/" + name + ".html");
    const html = bytes.toString("utf8"),
      sha = createHash("sha256").update(bytes).digest("hex");
    const csp = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i)[1];
    const script = html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>"));
    const expected = "'sha256-" + createHash("sha256").update(script).digest("base64") + "'";
    const connect = csp.match(/connect-src ([^;]+)/)[1];
    console.log(
      JSON.stringify({
        name,
        sha,
        bytes: bytes.length,
        connect,
        script: csp.includes(expected),
        style: csp.includes(styleHashOf(html)),
      }),
    );
    if (tool === "discovery-scanner") {
      for (const [key, own] of [
        ["script-src", expected],
        ["style-src", styleHashOf(html)],
      ]) {
        const hashes = csp
          .split(key + " ")[1]
          .split(";")[0]
          .split(" ")
          .filter((x) => x.startsWith("'sha256-"));
        assert.equal(new Set(hashes).size, 2);
        assert(hashes.includes(own));
        assert(html.split(hashes.find((h) => h !== own)).length >= 3);
      }
    } else assertSingleDocument(html, name);
    assertNoUnsafeInline(csp, name);
    assert(csp.includes(expected) && csp.includes(styleHashOf(html)));
    if (tool === "psbt-inspector" || tool === "key-derivation") assert.equal(connect, "'none'");
    assert(
      read(d + "html.log").includes(sha + "  dist/custom-builds/aud039-a3aafcc2/" + name + ".html"),
    );
  }
