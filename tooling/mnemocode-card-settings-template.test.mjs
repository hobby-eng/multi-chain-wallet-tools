import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CARD_SETTINGS_PREFIXES,
  MnemoCodeCardSettingsTemplate,
} from "./mnemocode-card-settings-template.mjs";

const marker = (prefix) => `<!-- MNEMOCODE_CARD_SETTINGS: ${prefix} -->`;
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const ids = (html) => [...html.matchAll(/\bid="([^"]+)"/gu)].map((match) => match[1]);

describe("shared MnemoCode card settings", () => {
  const settings = new MnemoCodeCardSettingsTemplate();

  it("expands every place's settings with ids of their own", () => {
    const rendered = settings.expand(CARD_SETTINGS_PREFIXES.map(marker).join("\n"));
    const renderedIds = ids(rendered);
    expect(new Set(renderedIds).size).toBe(renderedIds.length);
    expect(rendered).not.toMatch(/__MNEMOCODE_[A-Z_]+__|MNEMOCODE_CARD_SETTINGS/u);
    for (const prefix of CARD_SETTINGS_PREFIXES) {
      const own = renderedIds.filter((id) => id.startsWith(`${prefix}-`));
      expect(own.length).toBeGreaterThan(10);
      for (const name of ["page-size", "orientation", "template", "title", "own-details"])
        expect(own, name).toContain(`${prefix}-${name}`);
    }
    // Encode's cards print the QR code of Encode's own QR choice; a preview chooses its own.
    expect(renderedIds).not.toContain("mnemocode-card-qr");
    expect(renderedIds).not.toContain("mnemocode-repair-card-qr");
    expect(renderedIds).toContain("mnemocode-preview-qr");
    // Every label names a field of its own settings.
    for (const [, reference] of rendered.matchAll(/\bfor="([^"]+)"/gu))
      expect(renderedIds, reference).toContain(reference);
  });

  it("holds every field that the page's CardOutput reads by its prefix", () => {
    const runtime = read("apps/key-derivation/src/ui/recovery-mnemocode-card-settings.ts");
    const names = [...runtime.matchAll(/\bid\("([a-z-]+)"\)/gu)].map((match) => match[1]);
    expect(names.length).toBeGreaterThan(5);
    const rendered = ids(settings.render("mnemocode-preview"));
    // The file format and its note belong to each host: "Print as cards" or "File format".
    for (const name of names.filter((name) => !["file-format", "output-note"].includes(name)))
      expect(rendered, name).toContain(`mnemocode-preview-${name}`);
    // Encode's lack only the QR choice, which CardOutput looks for, not requires.
    const encode = ids(settings.render("mnemocode-card"));
    for (const name of names.filter((name) => !["file-format", "output-note"].includes(name)))
      expect(encode.includes(`mnemocode-card-${name}`), name).toBe(!name.startsWith("qr"));
  });

  it("is used once by each host of the Deriver template", () => {
    const template = read("apps/key-derivation/src/index.html");
    for (const prefix of CARD_SETTINGS_PREFIXES)
      expect(template.split(marker(prefix)).length - 1, prefix).toBe(1);
    // Sample cards are a tab of their own, not a part of Encode's cards.
    expect(template).not.toContain("mnemocode-card-sample");
  });

  it("refuses unknown prefixes, malformed and duplicate markers", () => {
    for (const prefix of ["", "mnemocode-cards", "mnemocode-card extra", 'mnemocode-card"'])
      expect(() => settings.render(prefix)).toThrow(/Invalid MnemoCode card settings prefix/u);
    expect(() => settings.expand("<!-- MNEMOCODE_CARD_SETTINGS -->")).toThrow(
      /Malformed MnemoCode card settings marker/u,
    );
    expect(() => settings.expand(`${marker("mnemocode-card")}${marker("mnemocode-card")}`)).toThrow(
      /Duplicate MnemoCode card settings prefix/u,
    );
    expect(settings.expand("<main>Unrelated tool</main>")).toBe("<main>Unrelated tool</main>");
  });
});
