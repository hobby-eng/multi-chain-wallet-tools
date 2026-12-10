// The Blockfrost fixtures against the vendored OpenAPI excerpt: each has the documented shape of
// its path's answer, so that a fixture cannot drift from what Blockfrost documents, and the check
// itself refuses what it must.
import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { answerSchema, shapeProblems } from "../../../test/support/openapi-shapes.mjs";
import { fixture } from "../../../test/support/blockfrost-fixture.js";

/** The vendored excerpt, whose shape the first case checks, as the shape check reads it. */
const EXCERPT = fixture("openapi-excerpt.json") as Parameters<typeof answerSchema>[0];

/** Each JSON fixture, its path in the excerpt and the status whose answer it is. */
const FIXTURES: readonly (readonly [file: string, path: string, status: string])[] = [
  ["blocks-latest.json", "/blocks/latest", "200"],
  ["account-registered.json", "/accounts/{stake_address}", "200"],
  ["account-unregistered.json", "/accounts/{stake_address}", "200"],
  ["account-addresses.json", "/accounts/{stake_address}/addresses", "200"],
  ["account-utxos.json", "/accounts/{stake_address}/utxos", "200"],
  ["account-addresses-total.json", "/accounts/{stake_address}/addresses/total", "200"],
  ["account-addresses-assets.json", "/accounts/{stake_address}/addresses/assets", "200"],
  ["address.json", "/addresses/{address}", "200"],
  ["address-total.json", "/addresses/{address}/total", "200"],
  ["address-transactions.json", "/addresses/{address}/transactions", "200"],
  ["tx-received.json", "/txs/{hash}", "200"],
  ["tx-received-utxos.json", "/txs/{hash}/utxos", "200"],
  ["tx-failed-script.json", "/txs/{hash}", "200"],
  ["tx-failed-script-utxos.json", "/txs/{hash}/utxos", "200"],
  ["tx-reference.json", "/txs/{hash}", "200"],
  ["tx-reference-utxos.json", "/txs/{hash}/utxos", "200"],
  ["error-400.json", "/accounts/{stake_address}", "400"],
  // The document lists 402 among its status codes but under no path; its answer has the shape of
  // every other error's.
  ["error-402.json", "/accounts/{stake_address}", "400"],
  ["error-403.json", "/accounts/{stake_address}", "403"],
  ["error-404.json", "/accounts/{stake_address}", "404"],
  ["error-418.json", "/accounts/{stake_address}", "418"],
  ["error-429.json", "/accounts/{stake_address}", "429"],
  ["error-500.json", "/accounts/{stake_address}", "500"],
];
/** Fixtures that are not JSON answers: the excerpt itself and an HTML refusal of an edge server. */
const NOT_ANSWERS = ["openapi-excerpt.json", "error-403.html"];

describe("the Blockfrost fixtures", () => {
  it("come from Blockfrost's MIT-licensed OpenAPI document at the pinned commit", () => {
    expect(fixture("openapi-excerpt.json")).toMatchObject({
      source: {
        repository: "https://github.com/blockfrost/openapi",
        commit: "1d4d5d8bac8f0c641eea5c6f7b1f3fbbed8d1505",
        sha256: "64e4bd641e9da8959fa36f67c18c25d9ad03c1ac7dce116b36303425f0166011",
        version: "0.1.93",
        license: { name: "MIT" },
      },
      securitySchemes: { project_id: { type: "apiKey", in: "header", name: "project_id" } },
    });
    // The excerpt's servers, as the document lists them.
    const { servers } = fixture("openapi-excerpt.json") as { servers: { url: string }[] };
    expect(servers.map(({ url }) => url)).toContain("https://cardano-mainnet.blockfrost.io/api/v0");
  });

  it("are each checked: every file of the folder is listed", () => {
    const folder = new URL("fixtures/blockfrost/", import.meta.url);
    expect(readdirSync(folder).sort()).toEqual(
      [...FIXTURES.map(([file]) => file), ...NOT_ANSWERS].sort(),
    );
  });

  it.each(FIXTURES)("%s has the documented shape of %s's %s answer", (file, path, status) => {
    expect(shapeProblems(answerSchema(EXCERPT, path, status), fixture(file))).toEqual([]);
  });

  it.each([
    ["a missing required key", "account-registered.json", { controlled_amount: undefined }],
    ["an amount given as a number", "account-registered.json", { controlled_amount: 5 }],
    ["null where the schema has no null", "account-registered.json", { registered: null }],
    ["an address era outside its enum", "address.json", { type: "goguen" }],
    ["a key the schema does not declare", "address.json", { balance: "1" }],
  ])("refuses %s", (_name, file, change) => {
    const changed = JSON.parse(
      JSON.stringify({ ...(fixture(file) as object), ...change }),
    ) as unknown;
    const path = file === "address.json" ? "/addresses/{address}" : "/accounts/{stake_address}";
    expect(shapeProblems(answerSchema(EXCERPT, path), changed)).not.toEqual([]);
  });

  it("admits a UTxO without the deprecated tx_index, and refuses one without its output_index", () => {
    const schema = answerSchema(EXCERPT, "/accounts/{stake_address}/utxos");
    const [first] = fixture("account-utxos.json") as Record<string, unknown>[];
    const { tx_index: _deprecated, ...withoutTxIndex } = { ...first, tx_index: 0 };
    const { output_index: _required, ...withoutOutputIndex } = { ...first };
    expect(shapeProblems(schema, [withoutTxIndex])).toEqual([]);
    expect(shapeProblems(schema, [withoutOutputIndex])).toEqual([
      "$[0].output_index: required key missing",
    ]);
  });
});
