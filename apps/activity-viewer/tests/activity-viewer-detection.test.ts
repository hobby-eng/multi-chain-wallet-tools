import { describe, expect, it } from "vitest";
import { normalizeViewingKey } from "@ckd/dash-network/viewing-key.js";
import { detectViewerInput } from "../src/detection.js";
import {
  assertAutoViewerBatchInput,
  looksLikeAutoOrchardInput,
  openOrchardInput,
  orchardInputShape,
} from "../src/orchard-input.js";

describe("Activity Viewer input detection", () => {
  // Addresses of the public test phrase "abandon … about" (m/44'/5'/0'/0/0, m/44'/1'/0'/0/0,
  // DIP17 m/9'/5'/17'/0'/0'/0 and m/9'/1'/17'/0'/0'/0); the name and the identity ID are synthetic.
  it.each([
    ["XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5", "mainnet", "core"],
    ["yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt", "testnet", "core"],
    ["dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs", "mainnet", "platform"],
    ["tdash1kzfj6fvrpza60u6m9u2nhzkthey68v7cqg2u9ymk", "testnet", "platform"],
    ["example.dash", "mainnet", "identity"],
    ["29d2S7vB453rNYFdR5Ycwt7y9haRT5fwVwL9zTmBhfV2", "mainnet", "identity"],
  ] as const)("detects %s as %s input", (value, network, mode) => {
    expect(detectViewerInput(value, network)).toMatchObject({ mode, value });
  });

  it("supports explicit type prefixes for otherwise ambiguous input", () => {
    expect(detectViewerInput(`identity:idhex:${"ab".repeat(32)}`, "mainnet")).toMatchObject({
      mode: "identity",
      value: `idhex:${"ab".repeat(32)}`,
      explicit: true,
    });
  });

  it("rejects ambiguous bare 64-hex input and wrong-network addresses", () => {
    expect(() => detectViewerInput("ab".repeat(32), "mainnet")).toThrow(
      "Private key-like material",
    );
    expect(() => detectViewerInput("yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt", "mainnet")).toThrow(
      "mainnet",
    );
    expect(() =>
      detectViewerInput("dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs", "testnet"),
    ).toThrow("testnet");
  });

  it("keeps Auto mode's Orchard input in the boundary, and names only its shape", () => {
    expect(looksLikeAutoOrchardInput("ab".repeat(64))).toBe(true);
    expect(looksLikeAutoOrchardInput("cd".repeat(96))).toBe(true);
    expect(looksLikeAutoOrchardInput(`orchard-ovk:${"ab".repeat(32)}`)).toBe(true);
    expect(looksLikeAutoOrchardInput('{"format":"dash-shielded-viewing-bundle"}')).toBe(true);
    expect(looksLikeAutoOrchardInput("example.dash")).toBe(false);
    expect(looksLikeAutoOrchardInput("ab".repeat(32))).toBe(false);
    expect(orchardInputShape("cd".repeat(96))).toBe("full");
    expect(orchardInputShape(`0x${"ab".repeat(64)}`)).toBe("incoming");
    expect(orchardInputShape("ab".repeat(32))).toBe("32-byte");
    expect(orchardInputShape("{}")).toBe("bundle");
    expect(orchardInputShape("abc")).toBe("other");
  });

  it("opens an explicitly prefixed key in its mode and refuses the wrong kind", () => {
    const validation = { normalize: normalizeViewingKey, canonical: () => {} };
    const outgoing = openOrchardInput(
      `orchard-ovk:${"ab".repeat(32)}`,
      "detected",
      "mainnet",
      validation,
    );
    expect(outgoing.kind).toBe("outgoing");
    outgoing.dispose();
    expect(outgoing.normalized.hex).toBe("");
    expect(() =>
      openOrchardInput(`orchard-fvk:${"ab".repeat(64)}`, "detected", "mainnet", validation),
    ).toThrow("orchard-fvk: requires a 96-byte Full Viewing Key.");
    expect(() => openOrchardInput("orchard-ivk:", "detected", "mainnet", validation)).toThrow(
      "orchard-ivk: requires a value.",
    );
  });

  it.each([
    [
      "one prefixed word",
      [
        "identity:abandon",
        ...Array.from({ length: 10 }, () => "abandon"),
        "about",
        "alice.dash",
      ].join("\n"),
    ],
    [
      "every prefixed word",
      [
        ...Array.from({ length: 11 }, () => "identity:abandon"),
        "identity:about",
        "alice.dash",
      ].join("\n"),
    ],
    [
      "an Orchard-prefixed word",
      [
        "orchard:abandon",
        ...Array.from({ length: 10 }, () => "abandon"),
        "about",
        "alice.dash",
      ].join("\n"),
    ],
  ])("blocks a multiline mnemonic with %s", (_label, value) => {
    expect(() => assertAutoViewerBatchInput(value)).toThrow("Private key-like material");
  });

  it("allows twelve ordinary alphabetic DPNS names in Auto batch", () => {
    const value = [
      "alice",
      "bravo",
      "charlie",
      "delta",
      "echo",
      "foxtrot",
      "golf",
      "hotel",
      "india",
      "juliet",
      "kilo",
      "lima",
    ].join("\n");
    expect(() => assertAutoViewerBatchInput(value)).not.toThrow();
  });

  it("allows an explicitly labelled 32-byte Orchard outgoing viewing capability", () => {
    expect(() =>
      assertAutoViewerBatchInput(`orchard-ovk:${"ab".repeat(32)}\nalice.dash`),
    ).not.toThrow();
  });
});
