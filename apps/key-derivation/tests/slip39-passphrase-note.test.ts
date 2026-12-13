// What the "?" of the SLIP-39 restore passphrase says, and what SLIP-39 does with a wrong one: every
// passphrase decrypts the master secret, so a wrong or missing one gives another valid phrase.
import { readFileSync } from "node:fs";
import { entropyToEnglishMnemonic } from "@ckd/core/bip39.js";
import { recoverSlip39Shares } from "@ckd/recovery-backup/slip39.js";
import { expect, it } from "vitest";

const template = readFileSync(new URL("../src/index.html", import.meta.url), "utf8");
/** SLIP-39 official vector 1, made with the passphrase "TREZOR". */
const SHARE =
  "duckling enlarge academic academic agency result length solution fridge kidney coal piece deal husband erode duke ajar critical decision keyboard";

it("warns in the restore passphrase's help mark that a wrong or missing one restores another phrase", () => {
  const help =
    /<details\b[^>]*data-help="deriver-slip39-restore-passphrase"[^>]*>[\s\S]*?<\/details>/u.exec(
      template,
    )?.[0] ?? "";
  const note = /<p>([^<]*)<\/p>/u.exec(help)?.[1];
  expect(note?.replace(/\s+/gu, " ").trim()).toBe(
    "A wrong or missing SLIP-39 passphrase restores a different valid phrase without any error; compare the result with your wallet.",
  );
  const phrase = (passphrase: string) =>
    entropyToEnglishMnemonic(recoverSlip39Shares([SHARE], passphrase));
  expect(Buffer.from(recoverSlip39Shares([SHARE], "TREZOR")).toString("hex")).toBe(
    "bb54aac4b89dc868ba37d9cc21b2cece",
  );
  for (const wrong of ["", "trezor"]) {
    expect(phrase(wrong).split(" ")).toHaveLength(12);
    expect(phrase(wrong)).not.toBe(phrase("TREZOR"));
  }
});
