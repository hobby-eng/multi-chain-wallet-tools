import { describe, expect, it } from "vitest";
import { ReleasePassport } from "../src/release-passport.js";

const FACTS = {
  version: "0.2.0",
  releaseDate: "2026-12-15",
  edition: "Multi-Chain Edition",
  profile: "multi-chain",
  fingerprint: "81d903680a0919b2".repeat(4),
  checksumFile: "SHA256SUMS",
} as const;

/** A page whose passport has a cell for each of `ids`; the cast feeds it as a Document on purpose. */
function page(ids: readonly string[]) {
  const cells = new Map(ids.map((id) => [`#${id}`, { textContent: "—" }]));
  const document = { querySelector: (selector: string) => cells.get(selector) ?? null };
  const text = (id: string) => cells.get(`#${id}`)?.textContent;
  return { document: document as unknown as Document, text };
}

const CELLS = [
  "build-version",
  "build-date",
  "build-edition",
  "build-profile",
  "build-fingerprint",
  "artifact-checksum-file",
  "build-footer",
];

describe("the release passport of a tool", () => {
  it("writes every release fact and the footer's build line into the tool's cells", () => {
    const view = page(CELLS.map((cell) => `viewer-${cell}`));
    new ReleasePassport(view.document, "viewer-").populate(FACTS);
    expect(CELLS.map((cell) => view.text(`viewer-${cell}`))).toEqual([
      "0.2.0",
      "2026-12-15",
      "Multi-Chain Edition",
      "multi-chain",
      FACTS.fingerprint,
      "SHA256SUMS",
      "Build 0.2.0 · 2026-12-15 · 81d903680a0919b2…",
    ]);
  });

  it("writes the lists a tool adds, such as its coins and features", () => {
    const view = page([...CELLS, "build-coins", "build-features"]);
    new ReleasePassport(view.document, "").populate(FACTS, {
      coins: "Bitcoin, Dash",
      features: "profile default",
    });
    expect([view.text("build-coins"), view.text("build-features")]).toEqual([
      "Bitcoin, Dash",
      "profile default",
    ]);
  });

  it("refuses a passport that lacks a cell", () => {
    const view = page(CELLS.filter((cell) => cell !== "build-edition").map((c) => `psbt-${c}`));
    expect(() => new ReleasePassport(view.document, "psbt-").populate(FACTS)).toThrow(
      "Release passport is missing #psbt-build-edition.",
    );
  });
});
