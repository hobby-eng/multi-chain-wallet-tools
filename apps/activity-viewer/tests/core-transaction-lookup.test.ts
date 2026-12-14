import { describe, expect, it } from "vitest";
import { DashScanTransactionFixture as Fixture } from "@ckd/test-support/dashscan-transaction-fixture.js";
import { queryCoreTransaction } from "@ckd/dash-network/core-transaction-lookup.js";
import { assertDashLookupInput, detectViewerInput } from "../src/detection.js";
import { coreHashState, coreHashStatus } from "../src/dash-transaction-activity.js";
import { createViewerExport } from "../src/export.js";
import { BARE_HASH_MESSAGE, screenLookupText } from "../src/field-values.js";
import type { FieldRoute } from "../src/orchard-boundary-protocol.js";

const generatedAt = new Date("2026-12-14T00:00:00.000Z");

/** The cells of each record of a CSV export, which quotes every cell. */
function records(csv: string): string[][] {
  return csv
    .trim()
    .split(/\r?\n/u)
    .slice(1)
    .map((line) => line.slice(1, -1).split('","'));
}

async function lookup(value: string, fixture = new Fixture()) {
  return coreHashState(await queryCoreTransaction(value, "mainnet", 3, undefined, fixture.fetch));
}

describe("transaction and masternode input in the Viewer", () => {
  it("detects txid: and protx: values in Auto detection", () => {
    const hash = "ab".repeat(32);
    expect(detectViewerInput(`txid:${hash}`, "mainnet")).toMatchObject({ mode: "transaction" });
    expect(detectViewerInput(`PROTX:${hash}`, "testnet")).toMatchObject({ mode: "masternode" });
  });

  it("keeps refusing a bare 64-hex value in every Dash type", () => {
    const bare = "ab".repeat(32);
    expect(() => detectViewerInput(bare, "mainnet")).toThrow("Private key-like material");
    for (const mode of ["transaction", "masternode"] as const)
      expect(() => assertDashLookupInput(mode, bare, "mainnet")).toThrow(
        expect.objectContaining({ name: "PrivateMaterialError" }),
      );
  });

  it("takes in each hash type only its own prefix", () => {
    const hash = "ab".repeat(32);
    expect(assertDashLookupInput("transaction", `txid:${hash}`, "mainnet").mode).toBe(
      "transaction",
    );
    expect(() => assertDashLookupInput("transaction", `protx:${hash}`, "mainnet")).toThrow(
      "txid:<64-hex transaction ID>",
    );
    expect(() => assertDashLookupInput("masternode", `txid:${hash}`, "mainnet")).toThrow(
      "protx:<64-hex ProTx hash>",
    );
  });

  it.each(["auto", "core", "identity", "transaction", "masternode"] as const)(
    "says under the Dash type %s why a bare hash was erased and how to paste it again",
    (dashType) => {
      const route: FieldRoute = { kind: "dash", dashType };
      expect(() => screenLookupText(route, "ab".repeat(32))).toThrow(BARE_HASH_MESSAGE);
      expect(() => screenLookupText(route, `XsomeLine\n  ${"cd".repeat(32)}  `)).toThrow(
        BARE_HASH_MESSAGE,
      );
    },
  );

  it("keeps the general refusal for other private material and for other coins", () => {
    const wif = "5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ";
    const general = expect.objectContaining({
      message: expect.not.stringContaining("txid:") as unknown as string,
    });
    expect(() => screenLookupText({ kind: "dash", dashType: "transaction" }, wif)).toThrow(general);
    expect(() => screenLookupText({ kind: "coin", coin: "bitcoin" }, "ab".repeat(32))).toThrow(
      general,
    );
  });
});

describe("transaction and masternode results", () => {
  it("states a hash the index does not hold, and a registration the list does not hold", async () => {
    expect(coreHashStatus((await lookup(`txid:${"cd".repeat(32)}`)).snapshot)).toContain(
      "holds no transaction",
    );
    const fixture = new Fixture();
    fixture.search.masternode = null;
    expect(
      coreHashStatus((await lookup(`protx:${Fixture.proTxHash}`, fixture)).snapshot),
    ).toContain("has no entry");
  });

  it("exports every record of a masternode lookup with exact amounts in duffs", async () => {
    const state = await lookup(`protx:${Fixture.proTxHash}`);
    expect(state.mode).toBe("masternode");
    const csv = createViewerExport(state, "csv", generatedAt).text;
    const types = records(csv).map((cells) => cells[7]);
    expect(types).toEqual([
      "transaction",
      "transaction_input",
      "transaction_output",
      "masternode",
      "masternode_transaction",
      "masternode_transaction",
      "masternode_transaction",
    ]);
    expect(csv).toContain(`protx:${Fixture.proTxHash}`);
    expect(csv).toContain("fee_duffs=479");
    expect(records(csv)[4]).toEqual(expect.arrayContaining(["70994324", "duffs"]));
    const json = JSON.parse(createViewerExport(state, "json", generatedAt).text) as {
      mode: string;
      data: { found: boolean; transaction: { feeDuffs: string } };
    };
    expect(json).toMatchObject({ mode: "masternode", data: { found: true } });
    expect(json.data.transaction.feeDuffs).toBe("479");
  });

  it("exports a hash the index does not hold as one not_found row", async () => {
    const state = await lookup(`txid:${"cd".repeat(32)}`);
    const rows = records(createViewerExport(state, "csv", generatedAt).text);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.[7]).toBe("transaction");
    expect(rows[0]?.[11]).toBe("not_found");
  });
});
