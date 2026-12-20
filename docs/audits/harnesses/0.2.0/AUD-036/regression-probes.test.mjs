import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@ckd/recovery-envelope-wasm/recovery_envelope_wasm_bg.wasm", async () => ({
  default: readFileSync(
    new URL(
      "../../../../../packages/recovery-envelope-wasm/generated/recovery_envelope_wasm_bg.wasm",
      import.meta.url,
    ),
  ),
}));
import { readTransaction } from "../../../../../apps/psbt-inspector/src/transaction.ts";
import { calculatePhrasePreimage } from "../../../../../apps/psbt-inspector/src/preimage.ts";
import {
  createProtectedGordianSeedEnvelope,
  recoverProtectedGordianSeedEnvelopeBundle,
} from "../../../../../packages/recovery-backup/src/gordian-envelope.ts";
import { requestedArtifact } from "../../../../../tooling/tool-feature-options.mjs";
import { writeToolArtifact } from "../../../../../tooling/html-artifact.mjs";

const sandbox = resolve("docs/audits/AUD-036-evidence/regression-sandbox");

describe("AUD-035 remediation contracts", () => {
  it("keeps the serialized version unsigned and displays the signed node version", () => {
    const parsed = readTransaction(
      Buffer.from(
        "ffff00000100000000000000000000000000000000000000000000000000000000000000000000000000ffffffff010000000000000000015100000000",
        "hex",
      ),
      "dash",
    );
    expect(parsed.version).toBe(65_535);
    expect(parsed.displayVersion).toBe(-1);
  });

  it("wipes temporary phrase bytes before returning exact public strings", () => {
    const original = TextEncoder.prototype.encode;
    let captured;
    try {
      TextEncoder.prototype.encode = function (...args) {
        captured = original.apply(this, args);
        return captured;
      };
      const result = calculatePhrasePreimage("synthetic audit phrase");
      expect(result.rawUtf8Hex).toBe("73796e74686574696320617564697420706872617365");
      expect(captured).toEqual(new Uint8Array(22));
    } finally {
      TextEncoder.prototype.encode = original;
    }
  });

  it("wipes the parsed entropy array while returning an independent owner", () => {
    const entropy = Uint8Array.from({ length: 16 }, (_, index) => index);
    const records = createProtectedGordianSeedEnvelope(entropy, "", "", {});
    const originalParse = JSON.parse;
    let captured;
    try {
      JSON.parse = (...args) => {
        const value = originalParse(...args);
        if (Array.isArray(value?.entropy)) captured = value.entropy;
        return value;
      };
      const bundle = recoverProtectedGordianSeedEnvelopeBundle(records);
      expect(Array.from(bundle.entropy)).toEqual(Array.from(entropy));
      expect(captured).toEqual(new Array(16).fill(0));
    } finally {
      JSON.parse = originalParse;
    }
  });

  it("refuses a custom output symlink and preserves canonical bytes", () => {
    rmSync(sandbox, { recursive: true, force: true });
    const canonical = resolve(
      sandbox,
      "dist/multi-chain-edition/activity-viewer/Wallet_Activity_Viewer.html",
    );
    mkdirSync(dirname(canonical), { recursive: true });
    writeFileSync(canonical, "original canonical bytes");
    const custom = resolve(sandbox, "dist/custom-builds/viewer.html");
    mkdirSync(dirname(custom), { recursive: true });
    symlinkSync(relative(dirname(custom), canonical), custom);
    try {
      const output = requestedArtifact(sandbox, custom);
      expect(() =>
        writeToolArtifact(
          sandbox,
          {
            artifactDirectory: "unused",
            artifactName: "unused.html",
            artifactRelativePath: "unused.html",
          },
          output,
          "replacement bytes",
          (path) => path.split("/").at(-1),
        ),
      ).toThrow(/symbolic link/u);
      expect(readFileSync(canonical, "utf8")).toBe("original canonical bytes");
    } finally {
      rmSync(sandbox, { recursive: true, force: true });
    }
  });
});
