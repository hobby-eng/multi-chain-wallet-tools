import { describe, expect, it } from "vitest";
import { placeholderForCoin, shownForCoin } from "../src/coin-scoped-text.js";

describe("coin-scoped help text shows only for the coins it names", () => {
  it("shows a Dash paragraph for Dash and for no other coin", () => {
    expect(shownForCoin("dash", "dash")).toBe(true);
    for (const coin of ["bitcoin", "bitcoin-cash", "dogecoin", "litecoin"])
      expect(shownForCoin("dash", coin)).toBe(false);
  });

  it("shows a paragraph of several coins for each of them", () => {
    expect(shownForCoin("bitcoin litecoin", "litecoin")).toBe(true);
    expect(shownForCoin("bitcoin litecoin", "bitcoin")).toBe(true);
    expect(shownForCoin("bitcoin litecoin", "dash")).toBe(false);
  });

  it("matches whole coin ids only", () => {
    expect(shownForCoin("bitcoin-cash", "bitcoin")).toBe(false);
  });
});

describe("a field's example follows the selected coin", () => {
  const placeholders =
    "bitcoin=Bitcoin address;bitcoin-cash=Bitcoin Cash address;dash=Dash address";
  it("finds the coin's own placeholder and no other coin's", () => {
    expect(placeholderForCoin(placeholders, "bitcoin-cash")).toBe("Bitcoin Cash address");
    expect(placeholderForCoin(placeholders, "bitcoin")).toBe("Bitcoin address");
    expect(placeholderForCoin(placeholders, "litecoin")).toBeNull();
    expect(placeholderForCoin("", "dash")).toBeNull();
  });
});
