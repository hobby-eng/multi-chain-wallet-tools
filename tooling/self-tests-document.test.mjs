import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  SELF_TESTS_DOCUMENT_PATH,
  SELF_TEST_TOOLS,
  describeCheck,
  documentFingerprint,
  fullOnlyChecks,
  renderSelfTestsDocument,
  selfTestSourceFingerprint,
} from "./self-tests-document.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const document = readFileSync(resolve(root, SELF_TESTS_DOCUMENT_PATH), "utf8");

describe("docs/dev/SELF_TESTS.md", () => {
  it("is written from the current self-test sources (run pnpm build:html, then pnpm self-tests:doc)", () => {
    expect(documentFingerprint(document)).toBe(selfTestSourceFingerprint(root));
  });

  it("lists the startup and the full checks of every tool in both editions", () => {
    for (const { title } of SELF_TEST_TOOLS) expect(document).toContain(`## ${title}`);
    expect(document.match(/^### Multi-Chain Edition$/gmu)).toHaveLength(4);
    expect(document.match(/^### Dash Community Edition$/gmu)).toHaveLength(4);
    expect(document.match(/^The startup self-test runs /gmu)).toHaveLength(8);
    expect(document.match(/^The full self-test runs /gmu)).toHaveLength(8);
  });
});

describe("the self-test document's writer", () => {
  it("says what a check compares by the kind its name gives", () => {
    expect(describeCheck("bitcoin-legacy mainnet path metadata")).toBe(
      "The mainnet path of bitcoin-legacy matches the coin's protocol table.",
    );
    expect(describeCheck("dash-core path boundary refusal")).toMatch(/dash-core does not allow/u);
    expect(describeCheck("Solana Ledger · m/44'/501'/i'")).toMatch(/test vector/u);
  });

  it("leaves the startup checks out of the full self-test's list, each as often as it ran", () => {
    expect(fullOnlyChecks(["a", "b", "b"], ["a", "b", "b", "b", "c"])).toEqual(["b", "c"]);
  });

  it("counts a check that runs more than once and records the fingerprint it was written from", () => {
    const tools = Object.fromEntries(
      SELF_TEST_TOOLS.map(({ id }) => [
        id,
        [{ editionName: "Edition", startup: ["x", "x", "y | z"], full: ["x", "x", "y | z", "w"] }],
      ]),
    );
    const markdown = renderSelfTestsDocument("0".repeat(64), tools);
    expect(documentFingerprint(markdown)).toBe("0".repeat(64));
    expect(markdown).toContain("| x (2 cases) |");
    expect(markdown).toContain("| y \\| z |");
    expect(markdown).toContain("the startup checks again and 1 check more.");
    expect(() => renderSelfTestsDocument("0".repeat(64), {})).toThrow(/Key Derivation tool/u);
  });

  it("says that a full self-test without slower checks runs the startup checks again", () => {
    const tools = Object.fromEntries(
      SELF_TEST_TOOLS.map(({ id }) => [
        id,
        [{ editionName: "Edition", startup: ["x", "y"], full: ["x", "y"] }],
      ]),
    );
    const markdown = renderSelfTestsDocument("0".repeat(64), tools);
    expect(markdown).toContain("The full self-test runs 2 checks: the startup checks again.\n");
    // No empty table follows it.
    expect(markdown).not.toMatch(/again\.\n\n\| Check \|/u);
  });
});
