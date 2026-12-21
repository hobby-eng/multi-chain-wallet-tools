import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DashScanCoreFixture } from "@ckd/test-support/dashscan-core-fixture.js";
import { BATCH_DPNS_NAME_ADVICE } from "@ckd/dash-network/identity-lookup-input.js";
import { FieldValues } from "../src/field-values.js";
import { ADVANCED_PRESENTATIONS, type InputState } from "../src/input-mode-presentation.js";
import { BITCOIN_LOOKUP_FORM } from "../src/bitcoin-lookup-form.js";
import type { FieldRoute, QueryFieldValue } from "../src/orchard-boundary-protocol.js";

// The public scanner-compatibility fixture of the official Dash Platform wallet: a testnet FVK and
// the sender's OVK. No funds are behind them.
const fixture = JSON.parse(
  readFileSync(
    resolve(
      import.meta.dirname,
      "../../../packages/dash-shielded-wasm/rust/fixtures/official-platform-wallet-note.json",
    ),
    "utf8",
  ),
) as Record<string, string>;
const fvk = fixture.recipientFullViewingKey!;
const ovk = fixture.senderOutgoingViewingKey!;

/** Every 64-hex run of the keys: a value that holds one of them holds key material. */
const keyRuns = [ovk, fvk.slice(0, 64), fvk.slice(64, 128), fvk.slice(128)];

/** A viewing key as it is pasted from a document or typed by hand, in any but its exact form. */
const INEXACT_FORMS: ReadonlyArray<readonly [string, string]> = [
  ["in double quotes", `"${fvk}"`],
  ["in single quotes", `'${fvk}'`],
  ["with a trailing comma", `${fvk},`],
  ["with a trailing period", `${fvk}.`],
  ["one character short", fvk.slice(0, -1)],
  ["one character long", `${fvk}0`],
  ["pasted after text", `X${fvk}`],
  ["after a label", `key: ${fvk}`],
  ["two keys run together", `${fvk}${fvk}`],
  ["an FVK run into an OVK", `${fvk}${ovk}`],
  ["a bare 64-hex OVK", ovk],
  ["a bare 96-hex value", fvk.slice(0, 96)],
];

/** The routes under which a value of a public type may cross to the page. */
const PUBLIC_ROUTES: ReadonlyArray<readonly [string, FieldRoute]> = [
  ["Auto detection", { kind: "dash", dashType: "auto" }],
  ["the Core type", { kind: "dash", dashType: "core" }],
  ["the transaction type", { kind: "dash", dashType: "transaction" }],
  ["the masternode type", { kind: "dash", dashType: "masternode" }],
  ["the Platform type", { kind: "dash", dashType: "platform" }],
  ["the Identity type", { kind: "dash", dashType: "identity" }],
  ["Bitcoin", { kind: "coin", coin: "bitcoin" }],
];

const values = new FieldValues([BITCOIN_LOOKUP_FORM]);

describe.each(PUBLIC_ROUTES)("a viewing key in an inexact form under %s", (_name, route) => {
  it.each(INEXACT_FORMS)("stays inside %s", (_form, value) => {
    for (const network of ["mainnet", "testnet"] as const)
      for (const scope of ["single", "batch"] as const) {
        const seen = values.classify(route, network, value, scope);
        expect(seen.kind).not.toBe("public");
        // Neither the value nor any 64-hex run of the key reaches the page in a refusal.
        const text = JSON.stringify(seen);
        for (const run of keyRuns) expect(text).not.toContain(run);
      }
  });
});

describe("what the Orchard boundary lets the page see", () => {
  it.each([
    [
      "a Core address in Auto detection",
      { kind: "dash", dashType: "auto" },
      "mainnet",
      DashScanCoreFixture.address,
    ],
    [
      "a testnet Core address in the Core type",
      { kind: "dash", dashType: "core" },
      "testnet",
      "yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt",
    ],
    [
      "a Platform address in the Platform type",
      { kind: "dash", dashType: "platform" },
      "mainnet",
      "dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs",
    ],
    [
      "a DPNS name in the Identity type",
      { kind: "dash", dashType: "identity" },
      "mainnet",
      "alice.dash",
    ],
    [
      "BIP173's address in upper case for Bitcoin",
      { kind: "coin", coin: "bitcoin" },
      "mainnet",
      "BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4",
    ],
  ] as const)("lets %s cross as typed", (_name, route, network, value) => {
    expect(values.classify(route, network, value, "single")).toEqual({ kind: "public", value });
  });

  it("refuses a valid address of another network or coin with the reason, not the value", () => {
    const testnetAddress = "yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt";
    const refused = values.classify(
      { kind: "dash", dashType: "core" },
      "mainnet",
      testnetAddress,
      "single",
    );
    expect(refused).toMatchObject({ kind: "refused", privateMaterial: false });
    expect(JSON.stringify(refused)).not.toContain(testnetAddress);
    expect(
      values.classify(
        { kind: "coin", coin: "bitcoin" },
        "mainnet",
        DashScanCoreFixture.address,
        "single",
      ),
    ).toEqual({
      kind: "refused",
      message: "Invalid Bitcoin mainnet address or checksum.",
      privateMaterial: false,
    });
  });

  it("names Orchard input in Auto detection and in the public Dash types by its shape alone", () => {
    for (const dashType of ["auto", "core", "identity"] as const) {
      expect(values.classify({ kind: "dash", dashType }, "testnet", fvk, "single")).toEqual({
        kind: "orchard",
        shape: "full",
      });
      expect(
        values.classify({ kind: "dash", dashType }, "testnet", `orchard-ovk:${ovk}`, "batch"),
      ).toEqual({
        kind: "orchard",
        shape: "other",
      });
    }
  });

  it("keeps every value of the Orchard type, a public address included", () => {
    const orchard: FieldRoute = { kind: "dash", dashType: "orchard" };
    expect(values.classify(orchard, "mainnet", ovk, "single")).toEqual({
      kind: "orchard",
      shape: "32-byte",
    });
    expect(values.classify(orchard, "mainnet", DashScanCoreFixture.address, "batch")).toEqual({
      kind: "orchard",
      shape: "other",
    });
  });

  it("flags private material that the public-input guard refuses, under every public route", () => {
    const phrase = `${"abandon ".repeat(11)}about`;
    for (const [, route] of PUBLIC_ROUTES)
      expect(values.classify(route, "mainnet", phrase, "single")).toMatchObject({
        kind: "refused",
        privateMaterial: true,
      });
  });

  it("keeps every value before the page names a route, and every value of a coin without a check", () => {
    const keptBeforeRoute = values.classify(null, "mainnet", DashScanCoreFixture.address, "single");
    expect(keptBeforeRoute).toMatchObject({ kind: "refused", privateMaterial: false });
    const unknownCoin: QueryFieldValue = values.classify(
      { kind: "coin", coin: "ethereum" },
      "mainnet",
      "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed",
      "batch",
    );
    expect(unknownCoin).toEqual({
      kind: "refused",
      message: "This build has no lookup of the selected coin.",
      privateMaterial: false,
    });
  });
});

describe("a DPNS name in a batch", () => {
  const routes = [
    { kind: "dash", dashType: "auto" },
    { kind: "dash", dashType: "identity" },
  ] as const;
  const BARE_NAME_REFUSAL = {
    kind: "refused",
    message:
      "A bare name could be a line of a key wrapped over the batch, so it was not looked up. In a batch, write each DPNS name as name.dash.",
    privateMaterial: false,
  } as const;

  it("is refused without .dash, with the reason and not the value, under Auto and Identity", () => {
    for (const route of routes)
      for (const value of ["alice", "1234", "dead-beef", "0xcafe", "DEAD", "identity:alice"]) {
        const seen = values.classify(route, "mainnet", value, "batch");
        // The Identity type reads no "identity:" prefix and refuses the value as no Identity lookup.
        if (route.dashType === "identity" && value.startsWith("identity:"))
          expect(seen.kind, value).toBe("refused");
        else expect(seen, value).toEqual(BARE_NAME_REFUSAL);
      }
  });

  it("crosses with .dash, and as it is in the single field; other lookups are unchanged", () => {
    for (const route of routes) {
      for (const value of ["alice.dash", "1234.dash", "dead-beef.dash", "Bob.DASH"])
        expect(values.classify(route, "mainnet", value, "batch"), value).toEqual({
          kind: "public",
          value,
        });
      for (const value of ["alice", "1234"])
        expect(values.classify(route, "mainnet", value, "single")).toEqual({
          kind: "public",
          value,
        });
    }
    expect(
      values.classify(
        { kind: "dash", dashType: "auto" },
        "mainnet",
        DashScanCoreFixture.address,
        "batch",
      ),
    ).toEqual({ kind: "public", value: DashScanCoreFixture.address });
  });
});

describe("the Identity type's DPNS rule", () => {
  const route = { kind: "dash", dashType: "identity" } as const;
  const presentation = (queryMode: InputState["queryMode"]) =>
    ADVANCED_PRESENTATIONS.identity({
      queryMode,
      network: "mainnet",
      batchCount: 1,
      orchard: false,
      lookup: null,
      shape: undefined,
      outgoing: false,
      revealed: { single: false, batch: false },
    });

  it("reads in Single as Single takes names: with or without .dash (AUD-042-DOC002)", () => {
    expect(presentation("single").help).toContain("a DPNS name with or without .dash");
    for (const value of ["alice", "alice.dash"])
      expect(values.classify(route, "mainnet", value, "single")).toEqual({ kind: "public", value });
  });

  it("reads in Batch as Batch takes names and refuses alice: with .dash only (AUD-042-DOC002)", () => {
    const { help, placeholders } = presentation("batch");
    expect(help).not.toContain("with or without .dash");
    expect(help).toContain(BATCH_DPNS_NAME_ADVICE);
    expect(placeholders.batch).toContain("name.dash");
    expect(values.classify(route, "mainnet", "alice.dash", "batch")).toEqual({
      kind: "public",
      value: "alice.dash",
    });
    const refused = values.classify(route, "mainnet", "alice", "batch");
    expect(refused.kind === "refused" ? refused.message : "").toContain(BATCH_DPNS_NAME_ADVICE);
  });
});
