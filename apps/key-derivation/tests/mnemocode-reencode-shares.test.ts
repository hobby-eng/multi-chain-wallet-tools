// Re-encode from Shamir shares, the parts that need no worker: which text is shares, and the
// choice among several phrases by their original fingerprints. Public test phrases only.
import { afterEach, expect, it, vi } from "vitest";
import { RecoveryFeatureFixture } from "@ckd/test-support/recovery-feature.js";
import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import { encodeMnemoCode } from "@ckd/recovery-backup/mnemocode.js";
import { splitShares } from "@ckd/recovery-backup/mnemocode-shares.js";
import { ReEncodeShares } from "../src/ui/recovery-mnemocode-reencode-shares.js";

const PHRASE = `${"abandon ".repeat(11)}about`;
const OTHER = `${"zoo ".repeat(11)}wrong`;

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();
afterEach(() => {
  vi.unstubAllGlobals();
});

it("takes shares, one or several lines, for Restore's search, and codes or records for their own reading", () => {
  const fixture = new RecoveryFeatureFixture();
  const shareReader = new ReEncodeShares(fixture.context, {
    read: fixture.page.require("read") as unknown as HTMLButtonElement,
    cancel: fixture.page.require("stop") as unknown as HTMLButtonElement,
    status: fixture.page.require("status") as unknown as HTMLElement,
    result: fixture.page.require("result") as unknown as HTMLElement,
  });
  const { shares } = splitShares({
    phrase: PHRASE,
    mode: "direct",
    dates: undefined,
    threshold: 2,
    count: 3,
    form: "words",
  });
  expect(shareReader.holds(shares[0]!)).toBe(true);
  expect(shareReader.holds(`${shares[0]}\n${shares[2]}`)).toBe(true);
  const encoded = encodeMnemoCode(PHRASE, "seedshift", "english", "23-09-2026");
  expect(shareReader.holds(encoded.record)).toBe(false);
  expect(shareReader.holds(encoded.payload)).toBe(false);
});

it("asks which phrase to re-encode where the shares give several, each by its fingerprint", () => {
  const fixture = new RecoveryFeatureFixture();
  fixture.jobs.setReady(true);
  const { page, context } = fixture;
  const result = page.require("result");
  const shares = new ReEncodeShares(context, {
    read: page.require("read") as unknown as HTMLButtonElement,
    cancel: page.require("stop") as unknown as HTMLButtonElement,
    status: page.require("status") as unknown as HTMLElement,
    result: result as unknown as HTMLElement,
  });
  const chosen: string[] = [];
  shares.choose([PHRASE, OTHER], (phrase) => chosen.push(phrase));
  const buttons = result.querySelectorAll("button");
  expect(buttons.map((button) => button.textContent)).toEqual([
    "Phrase 1, original fingerprint 73c5da0a",
    expect.stringMatching(/^Phrase 2, original fingerprint [0-9a-f]{8}$/u),
  ]);
  // The phrases themselves are not shown: only their fingerprints.
  expect(result.textContent).not.toContain("abandon");
  buttons[1]!.click();
  expect(chosen).toEqual([OTHER]);
});
