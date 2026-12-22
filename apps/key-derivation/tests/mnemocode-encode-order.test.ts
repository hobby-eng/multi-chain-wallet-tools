// Encode's fields in MnemoCode's order: the Seedshift dates are asked last, after the mode, the
// representation, the repair words and the masked words, just before the record is made, as
// MnemoCode 0.3.0 asks them in Encode, Embroidery, Split into shares and Re-encode's new backup.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const template = readFileSync(new URL("../src/index.html", import.meta.url), "utf8").replace(
  /<!--[\s\S]*?-->/gu,
  "",
);

/** Where the element of `id` opens in the template; one element only. */
function at(id: string): number {
  const found = [...template.matchAll(new RegExp(`\\sid=["']${id}["']`, "gu"))];
  expect(found, id).toHaveLength(1);
  return found[0]!.index;
}

it("asks Encode's Seedshift dates after every other choice and before the Encode button", () => {
  const dates = at("mnemocode-encode-dates-field");
  for (const before of [
    "mnemocode-encode-mode",
    "mnemocode-encode-format",
    "mnemocode-encode-repair-field",
    "mnemocode-show-masked-words-field",
  ])
    expect(at(before), before).toBeLessThan(dates);
  expect(dates).toBeLessThan(at("mnemocode-create-backup"));
});
