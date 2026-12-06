import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runNodeScript } from "./run-script.mjs";

/**
 * Calls `check` with a function that writes a script of its own into a temporary folder and gives
 * its absolute path, which runNodeScript keeps as it is where it resolves a script against the
 * repository; the folder is removed afterwards.
 */
function withScripts(check) {
  const folder = mkdtempSync(join(tmpdir(), "run-script-"));
  try {
    check((name, body) => {
      const script = join(folder, name);
      writeFileSync(script, body);
      return script;
    });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

describe("runNodeScript", () => {
  it("returns for a script that succeeds, and names the status of one that fails", () => {
    withScripts((script) => {
      const passing = script("passing.mjs", "process.exitCode = 0;\n");
      const failing = script("failing.mjs", "process.exitCode = 5;\n");
      expect(() => runNodeScript(passing, [], { throwOnFailure: true })).not.toThrow();
      expect(() => runNodeScript(failing, [], { throwOnFailure: true })).toThrow(
        `${failing} failed with status 5.`,
      );
    });
  });

  it("names the signal that ended a script, which has no status", () => {
    withScripts((script) => {
      const killed = script("killed.mjs", 'process.kill(process.pid, "SIGTERM");\n');
      expect(() => runNodeScript(killed, [], { throwOnFailure: true })).toThrow(
        `${killed} failed with signal SIGTERM.`,
      );
    });
  });
});
