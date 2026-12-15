import { describe, expect, it } from "vitest";
import type { ResultField } from "@ckd/core/types.js";
import { matchedTargetField } from "../src/address-search.js";
import type { RuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";

// The one comparison of a search target with a derived row, used by the search and by the
// reveal that re-derives what it found (AUD-024 family 26). Synthetic public values only.

const field = (key: string, value: string, role?: ResultField["role"]): ResultField =>
  ({ key, label: key, value, ...(role === undefined ? {} : { role }) }) as ResultField;

const fields = [
  field("address", "1BoatSLRHtKNngkdXEeobR76b53LETtpyT", "paymentAddress"),
  field("fingerprint", "73C5DA0A"),
];
// A coin whose rows hold one address field, "address", without a comparison of its own.
const coin: Pick<RuntimeCoinAdapter, "addressesEqual" | "fieldRoles"> = {
  fieldRoles: { addresses: ["address"], publicKeys: [], privateKeys: [] },
};

describe("a search target compared with a derived row", () => {
  it("compares a payment address exactly, unless the coin has its own rule", () => {
    expect(
      matchedTargetField(coin, fields, { address: "1BoatSLRHtKNngkdXEeobR76b53LETtpyT" })?.key,
    ).toBe("address");
    // Base58 is case-sensitive: another case is another address.
    expect(
      matchedTargetField(coin, fields, { address: "1boatslrhtknngkdxeeobr76b53letTPYT" }),
    ).toBeUndefined();
    // A coin's own rule, such as Ethereum's case-free hex, decides for its addresses.
    const caseless = {
      ...coin,
      addressesEqual: (a: string, b: string) => a.toLowerCase() === b.toLowerCase(),
    };
    expect(
      matchedTargetField(caseless, fields, { address: "1boatslrhtknngkdxeeobr76b53letTPYT" })?.key,
    ).toBe("address");
  });

  it("compares a named hex field without regard to case, and only the fields named", () => {
    expect(
      matchedTargetField(coin, fields, { address: "73c5da0a", fieldKeys: ["fingerprint"] })?.key,
    ).toBe("fingerprint");
    expect(
      matchedTargetField(coin, fields, {
        address: "1BoatSLRHtKNngkdXEeobR76b53LETtpyT",
        fieldKeys: ["fingerprint"],
      }),
    ).toBeUndefined();
  });

  it("never matches a Base58 or another mixed-case address in another case, in either request", () => {
    // A Dash Core address with its first letter's case changed is another string, and no address.
    const dash = [field("address", "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5", "paymentAddress")];
    for (const target of [
      { address: "xoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5" },
      { address: "xoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5", fieldKeys: ["address"] },
      { address: "XOJA8QE3N2Y3JMLETZ3VCN42QSEZ8LVFF5", fieldKeys: ["address"] },
    ])
      expect(matchedTargetField(coin, dash, target)).toBeUndefined();
    expect(
      matchedTargetField(coin, dash, {
        address: "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5",
        fieldKeys: ["address"],
      })?.key,
    ).toBe("address");
  });

  it("leaves the letter case of a typed address to the coin's reader, and compares exactly", () => {
    // A Bech32 address in capitals reaches the comparison in lower case, as searchedAddress and
    // the Wallet Matcher's recognizers write it; the comparison itself guesses no encoding.
    const segwit = [
      field("address", "bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu", "paymentAddress"),
    ];
    for (const fieldKeys of [undefined, ["address"]]) {
      const target = (address: string) => ({
        address,
        ...(fieldKeys === undefined ? {} : { fieldKeys }),
      });
      expect(
        matchedTargetField(coin, segwit, target("bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu"))?.key,
      ).toBe("address");
      expect(
        matchedTargetField(coin, segwit, target("BC1QCR8TE4KR609GCAWUTMRZA0J4XV80JY8Z306FYU")),
      ).toBeUndefined();
    }
  });
});
