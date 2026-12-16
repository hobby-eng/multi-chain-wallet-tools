// Runs cargo commands one after another with the repository's pinned toolchain.
import { spawnSync } from "node:child_process";
import { resolveRustToolchain } from "./rust-toolchain.mjs";

/**
 * Runs cargo at `root` with each of `runs`, `{ label, args }`, in turn, printing the label and the
 * command first where there is a label; the first failure ends the process with cargo's status.
 */
export function runCargoInTurn(root, runs) {
  const { cargo, environment } = resolveRustToolchain(root);
  for (const { label, args } of runs) {
    if (label !== undefined) console.log(`${label}: cargo ${args.join(" ")}`);
    const result = spawnSync(cargo, args, { cwd: root, env: environment, stdio: "inherit" });
    if (result.error !== undefined) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
}
