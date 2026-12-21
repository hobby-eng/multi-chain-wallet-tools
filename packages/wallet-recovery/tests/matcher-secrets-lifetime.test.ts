import { afterEach, expect, it, vi } from "vitest";
import { MatcherSecrets } from "../src/matcher-secrets.js";
import { SecretValue } from "@ckd/core/secret-value.js";

afterEach(() => vi.restoreAllMocks());

it("refuses fallible metadata before acquiring private bytes and leaves the owner usable", () => {
  const original = SecretValue.utf16Texts.bind(SecretValue);
  const acquire = vi.spyOn(SecretValue, "utf16Texts").mockImplementation(original);
  using owner = new MatcherSecrets();
  expect(() =>
    owner.add(
      ["1", "public target", "Bitcoin", "m/44"],
      [
        {
          key: "wif",
          get label(): string {
            throw new Error("Synthetic metadata refusal");
          },
          value: "synthetic private output",
          secret: true,
        },
      ],
      new Set(["wif"]),
    ),
  ).toThrow("Synthetic metadata refusal");
  expect(acquire).not.toHaveBeenCalled();
  expect(owner.size).toBe(0);
  owner.add(
    ["2", "public target", "Bitcoin", "m/44"],
    [{ key: "wif", label: "WIF", value: "healthy private output", secret: true }],
    new Set(["wif"]),
  );
  expect(owner.size).toBe(1);
  expect(owner.tsv("advanced").split("\n")).toHaveLength(2);
});

it("shows and exports a row's Basic fields in Basic mode, and every field in Advanced", () => {
  using owner = new MatcherSecrets();
  const field = (key: string) => ({ key, label: key, value: `synthetic ${key}`, secret: true });
  owner.add(
    ["1", "public target", "Bitcoin", "m/84"],
    [field("wif"), field("hex")],
    new Set(["wif"]),
  );
  // A row without Basic private fields shows all of them in Basic too.
  owner.add(["2", "public target", "Zcash", "m/32"], [field("sk")], new Set());
  expect(owner.fields(0, "basic").map(({ key }) => key)).toEqual(["wif"]);
  expect(owner.fields(0, "advanced").map(({ key }) => key)).toEqual(["wif", "hex"]);
  expect(owner.fields(1, "basic").map(({ key }) => key)).toEqual(["sk"]);
  // Copy and Save give the fields of the mode shown.
  expect(owner.tsv("basic").split("\n")[0]?.split("\t").slice(4)).toEqual(["wif", "sk"]);
  expect(owner.tsv("advanced").split("\n")[0]?.split("\t").slice(4)).toEqual(["wif", "hex", "sk"]);
});
