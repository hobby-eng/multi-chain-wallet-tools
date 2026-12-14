import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { MNEMOCODE_README } from "./help-links.mjs";
import { MnemoCodeHelpTemplate } from "./mnemocode-help-template.mjs";

const TEMPLATE = readFileSync(
  new URL("../apps/key-derivation/src/index.html", import.meta.url),
  "utf8",
);
const MARKERS = [...TEMPLATE.matchAll(/<!--\s*MNEMOCODE_HELP\s*:[^>]*-->/gu)].map(([m]) => m);

describe("the MnemoCode panel's shared help marks", () => {
  it("replaces every marker of the Deriver's template with a help mark", () => {
    expect(MARKERS.length).toBeGreaterThan(0);
    const expanded = new MnemoCodeHelpTemplate().expand(TEMPLATE);
    expect(expanded).not.toMatch(/MNEMOCODE_HELP/u);
    const marks = expanded.match(/<details class="recovery-help option-help"/gu) ?? [];
    const before = TEMPLATE.match(/<details class="recovery-help option-help"/gu) ?? [];
    expect(marks.length - before.length).toBe(MARKERS.length);
  });

  it("leads each mark that names MnemoCode's README to a section the README list holds", () => {
    const expanded = new MnemoCodeHelpTemplate().expand(MARKERS.join("\n"));
    const sections = [...expanded.matchAll(/data-help-more="mnemocode:([a-z0-9-]+)"/gu)].map(
      ([, section]) => section,
    );
    expect(sections.length).toBeGreaterThan(0);
    for (const section of sections) expect(MNEMOCODE_README.sections).toContain(section);
  });

  it("gives each tab's mark the paragraph the page fills, by the tab's prefix", () => {
    const template = new MnemoCodeHelpTemplate();
    expect(template.render("repair-words", "decode")).toContain(
      '<p id="mnemocode-decode-repair-note"></p>',
    );
    expect(template.render("files", "restore")).toContain(
      '<p id="mnemocode-restore-files-note"></p>',
    );
    expect(template.render("representation", "encode")).toContain("Embroidery");
    expect(template.render("representation", "decode")).not.toContain("Embroidery");
  });

  it("leads the decoy's Generate mark to its tab's decoy section in docs/HELP.md", () => {
    const template = new MnemoCodeHelpTemplate();
    const seedQr = template.render("decoy-samples", "seedqr");
    const encode = template.render("decoy-samples", "encode");
    expect(seedQr).toContain('data-help="deriver-seedqr-decoy"');
    expect(encode).toContain('data-help="deriver-mnemocode-encode-qr"');
    for (const mark of [seedQr, encode]) {
      expect(mark).not.toContain("data-help-more");
      expect(mark).toContain(".example");
    }
    expect(() => template.render("decoy-samples", "decode")).toThrow(
      "No decoy Generate help for the tab decode.",
    );
    expect(() => template.render("decoy-samples")).toThrow(
      "The MnemoCode help mark decoy-samples needs a tab.",
    );
  });

  it("refuses a mark or a tab it does not know", () => {
    const template = new MnemoCodeHelpTemplate();
    expect(() => template.render("unknown")).toThrow("No MnemoCode help mark unknown.");
    expect(() => template.render("representation", "forgotten")).toThrow(
      "No Representation help for the tab forgotten.",
    );
    expect(() => template.expand("<!-- MNEMOCODE_HELP: nothing -->")).toThrow(
      "No MnemoCode help mark nothing.",
    );
  });
});
