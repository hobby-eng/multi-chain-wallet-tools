import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, openSync, readFileSync, readdirSync, writeFileSync, writeSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [label, command, ...args] = process.argv.slice(2);
if (!label || !/^[a-z0-9-]+$/u.test(label) || !command) {
  throw new Error("Expected label and command.");
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const output = resolve(root, "docs/audits/AUD-035-evidence");
const logPath = resolve(output, `${label}.log`);
const harnessDirectory = resolve(root, "docs/audits/harnesses/0.2.0/AUD-035");
const harnessInputs = readdirSync(harnessDirectory)
  .sort()
  .filter((path) => /\.(?:mjs|md)$/u.test(path))
  .map((path) => ({
    path: `docs/audits/harnesses/0.2.0/AUD-035/${path}`,
    sha256: createHash("sha256").update(readFileSync(resolve(harnessDirectory, path))).digest("hex"),
  }));
const started = new Date().toISOString();
const log = openSync(logPath, "w");
const child = spawn(command, args, {
  cwd: root,
  env: process.env,
  stdio: ["ignore", log, log],
  detached: process.platform !== "win32",
});
let spawnError;
let resourceStop = null;
let minimumAvailableKb = Number.POSITIVE_INFINITY;
let samples = 0;
const sampleResources = () => {
  try {
    const memory = readFileSync("/proc/meminfo", "utf8");
    const total = Number(memory.match(/^MemTotal:\s+(\d+) kB$/mu)?.[1]);
    const available = Number(memory.match(/^MemAvailable:\s+(\d+) kB$/mu)?.[1]);
    samples += 1;
    minimumAvailableKb = Math.min(minimumAvailableKb, available);
    if (available < total * 0.05) resourceStop ??= "memory-reserve";
    if (resourceStop && child.exitCode === null && child.signalCode === null) {
      writeSync(log, `\nAUDIT RESOURCE STOP: ${resourceStop}\n`);
      if (process.platform === "win32") child.kill("SIGTERM");
      else process.kill(-child.pid, "SIGTERM");
    }
  } catch (error) {
    writeSync(log, `\nAUDIT RESOURCE SAMPLE ERROR: ${error.message}\n`);
  }
};
sampleResources();
const monitor = setInterval(sampleResources, 5000);
child.on("error", (cause) => {
  spawnError = cause.message;
  writeSync(log, `${cause.message}\n`);
});
const { code, signal } = await new Promise((done) =>
  child.on("close", (code, signal) => done({ code, signal })),
);
clearInterval(monitor);
closeSync(log);
const record = {
  label,
  command: [command, ...args],
  startedUtc: started,
  endedUtc: new Date().toISOString(),
  exitCode: code,
  signal,
  ...(spawnError ? { spawnError } : {}),
  resourceStop,
  resources: {
    samples,
    minimumAvailableKb: Number.isFinite(minimumAvailableKb) ? minimumAvailableKb : null,
  },
  nodeOptions: process.env.NODE_OPTIONS ?? null,
  harnessInputs,
  log: `docs/audits/AUD-035-evidence/${label}.log`,
  logSha256: createHash("sha256").update(readFileSync(logPath)).digest("hex"),
};
writeFileSync(resolve(output, `${label}.command.json`), `${JSON.stringify(record, null, 2)}\n`);
console.log(JSON.stringify({ label, exitCode: code, signal, resourceStop, logSha256: record.logSha256 }));
process.exitCode = code ?? 1;
