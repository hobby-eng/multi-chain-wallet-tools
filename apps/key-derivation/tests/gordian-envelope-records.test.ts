// Envelope Restore with its actual installer and the Envelope WebAssembly: two unrelated envelopes
// that one password opens are refused in either order, and each restores its own phrase alone, as
// AUD-040's page check enters them (AUD-040-FUN005). Synthetic entropy and passwords only.
import { RecoveryFeatureFixture } from "@ckd/test-support/recovery-feature.js";
import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";

// The share tabs' decoy QR form needs MnemoCode's page, which this fixture does not build.
vi.mock("../src/ui/recovery-hidden-share-qr-selection.js", () => ({ hiddenShareQrs: undefined }));
vi.mock("@ckd/recovery-envelope-wasm/recovery_envelope_wasm_bg.wasm", () => ({
  default: readFileSync(
    new URL(
      "../../../packages/recovery-envelope-wasm/generated/recovery_envelope_wasm_bg.wasm",
      import.meta.url,
    ),
  ),
}));
import { createProtectedGordianSeedEnvelope } from "@ckd/recovery-backup/gordian-envelope.js";
import { recoveryFeature } from "../src/ui/recovery-gordian-envelope.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const PASSWORD = "public-example";
/** The phrases of 16 zero bytes and of 16 bytes of 0xff, from the BIP39 test vectors. */
const PHRASES = [`${"abandon ".repeat(11)}about`, `${"zoo ".repeat(11)}wrong`] as const;
const RECORDS = [0, 0xff].map((byte) =>
  createProtectedGordianSeedEnvelope(new Uint8Array(16).fill(byte), "", "", {
    password: PASSWORD,
  }).join("\n"),
);
const UNRELATED =
  "The records do not all belong to one envelope. Restore one envelope at a time: its record, or its SSKR shares.";

/** What Restore shows for `records` and the password: the phrase once shown, or its refusal. */
function restored(records: readonly string[]): string {
  const { page, context, jobs } = new RecoveryFeatureFixture();
  recoveryFeature.install(context);
  jobs.setReady(true);
  page.require("envelope-records").value = records.join("\n");
  page.require("envelope-unlock-password").value = PASSWORD;
  page.require("restore-envelope").dispatchEvent(new Event("click"));
  const result = page.require("envelope-restore-result");
  const phrase = result.querySelector("textarea");
  if (phrase === null) return result.textContent;
  result.querySelector(".secret-toggle")?.click();
  return phrase.value;
}

it.each([0, 1])("restores envelope %i alone to its own phrase", (index) => {
  expect(restored([RECORDS[index]!])).toBe(PHRASES[index]);
});

it.each([
  [0, 1],
  [1, 0],
])("refuses envelopes %i and %i together, and shows no phrase", (first, second) => {
  expect(restored([RECORDS[first]!, RECORDS[second]!])).toBe(UNRELATED);
});
