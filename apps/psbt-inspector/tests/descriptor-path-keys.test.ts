import { describe, expect, it } from "vitest";
import { decodeDescriptor } from "../src/descriptor.js";

// Three keys of one 2-of-3 policy: an origin-tagged ranged xpub (BIP32 test vector 1's master
// xpub) and two fixed keys without an origin, 2·G and 3·G.
const XPUB =
  "xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8";
const TWO_G = "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5";
const THREE_G = "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9";

describe("a spending path lists every key of its policy", () => {
  it("keeps two fixed keys without an origin apart, each by its own bytes", () => {
    const decoded = decodeDescriptor(
      `wsh(sortedmulti(2,[deadbeef/48h/0h/0h/2h]${XPUB}/0/*,${TWO_G},${THREE_G}))`,
      { chain: "bitcoin" },
    );
    expect(decoded.pathCards[0]?.keys).toEqual([
      "deadbeef · xpub661M…GMcet8 · /0/*",
      "02c6047f…709ee5 · fixed key",
      "02f9308a…e036f9 · fixed key",
    ]);
  });

  it("lists a key used in two branches of one path once", () => {
    const decoded = decodeDescriptor(`wsh(and_v(v:pk(${TWO_G}),pk(${TWO_G})))`, {
      chain: "bitcoin",
    });
    expect(decoded.pathCards.flatMap((card) => card.keys ?? [])).toEqual([
      "02c6047f…709ee5 · fixed key",
    ]);
  });

  it("keeps two branches of one xpub apart by their derivation steps", () => {
    const decoded = decodeDescriptor(`wsh(multi(1,${XPUB}/2/*,${XPUB}/3/*))`, { chain: "bitcoin" });
    expect(decoded.pathCards[0]?.keys).toEqual([
      "xpub661M…GMcet8 · /2/*",
      "xpub661M…GMcet8 · /3/*",
    ]);
  });

  it("names a MuSig2 key path by its participants", () => {
    // BIP32 test vector 2's master xpub as the second participant (BIP390 musig()).
    const SECOND =
      "xpub661MyMwAqRbcFW31YEwpkMuc5THy2PSt5bDMsktWQcFF8syAmRUapSCGu8ED9W6oDMSgv6Zz8idoc4a6mr8BDzTJY47LJhkJ8UB7WEGuduB";
    const decoded = decodeDescriptor(`tr(musig(${XPUB}/0/*,${SECOND}/0/*))`, { chain: "bitcoin" });
    const row = decoded.rows.find(({ label }) => label === "Taproot key path");
    expect(row?.value).toBe("musig() of 2 keys, first xpub661M…GMcet8 · /0/*");
  });
});
