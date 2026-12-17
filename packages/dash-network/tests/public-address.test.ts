import { describe, expect, it, vi } from "vitest";
import { queryCoreAddress } from "../src/public-address.js";
import {
  validateCoreAddress,
  validateCoreP2pkhAddress,
  validatePlatformAddress,
  validatePlatformP2pkhAddress,
} from "../src/address-forms.js";
import { bech32m } from "@scure/base";
import { concatBytes, encodeP2sh } from "@ckd/core/crypto.js";

import { DashScanCoreFixture } from "../../../test/support/dashscan-core-fixture.js";

const CORE_ADDRESS = DashScanCoreFixture.address;
const PLATFORM_ADDRESS = "dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs";

describe("public Dash address viewer", () => {
  it("validates network-bound Core and Platform address encodings", () => {
    expect(validateCoreAddress(CORE_ADDRESS, "mainnet")).toBe(CORE_ADDRESS);
    expect(() => validateCoreAddress(CORE_ADDRESS, "testnet")).toThrow(/testnet/u);
    expect(validatePlatformAddress(PLATFORM_ADDRESS, "mainnet")).toBe(PLATFORM_ADDRESS);
    expect(validatePlatformAddress(PLATFORM_ADDRESS.toUpperCase(), "mainnet")).toBe(
      PLATFORM_ADDRESS,
    );
    expect(() =>
      validatePlatformAddress(PLATFORM_ADDRESS.replace("dash", "daSh"), "mainnet"),
    ).toThrow();
    expect(() => validatePlatformAddress(PLATFORM_ADDRESS, "testnet")).toThrow(/testnet/u);
  });

  it("lets the recovery broker accept only locally derivable P2PKH classes", () => {
    expect(validateCoreP2pkhAddress(CORE_ADDRESS, "mainnet")).toBe(CORE_ADDRESS);
    const coreP2sh = encodeP2sh(new Uint8Array(20), 16);
    expect(validateCoreAddress(coreP2sh, "mainnet")).toBe(coreP2sh);
    expect(() => validateCoreP2pkhAddress(coreP2sh, "mainnet")).toThrow(/P2PKH/u);

    expect(validatePlatformP2pkhAddress(PLATFORM_ADDRESS, "mainnet")).toBe(PLATFORM_ADDRESS);
    const platformP2sh = bech32m.encode(
      "dash",
      bech32m.toWords(concatBytes(Uint8Array.of(0x80), new Uint8Array(20))),
    );
    expect(validatePlatformAddress(platformP2sh, "mainnet")).toBe(platformP2sh);
    expect(() => validatePlatformP2pkhAddress(platformP2sh, "mainnet")).toThrow(/P2PKH/u);
  });

  it("checks DashScan freshness, loads exact-duff totals, and computes transaction flow", async () => {
    const fixture = new DashScanCoreFixture();
    const fetcher = vi.fn(fixture.fetch);

    const snapshot = await queryCoreAddress(CORE_ADDRESS, "mainnet", 20, undefined, fetcher);
    expect(snapshot.provider).toBe("DashScan");
    expect(snapshot.balanceDuffs).toBe(810n);
    expect(snapshot.unconfirmedDuffs).toBe(10n);
    expect(snapshot.totalReceivedDuffs).toBe(1_000n);
    expect(snapshot.totalSentDuffs).toBe(200n);
    expect(snapshot.indexedHeight).toBe(2_531_735);
    expect(snapshot.indexedTimeMs).toBe(Date.parse("2026-09-01T19:54:32.000Z"));
    expect(snapshot.requests).toBe(4);
    expect(snapshot.transactions).toHaveLength(1);
    expect(snapshot.transactions[0]).toMatchObject({
      receivedDuffs: 1_000n,
      spentInputDuffs: 200n,
      netDuffs: 800n,
      feeDuffs: 100n,
      confirmations: 36,
      instantLocked: true,
      chainLocked: true,
    });
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  describe("only DashScan's own not-found answer is an unused address (AUD-035-FUN003)", () => {
    /** The fixture, with the address summary answered by `summary` instead. */
    function withSummary(summary: () => Response) {
      const fixture = new DashScanCoreFixture();
      return vi.fn(async (input: string) =>
        new URL(input).pathname.startsWith("/address/") ? summary() : fixture.fetch(input),
      );
    }

    it("reads DashScan's 404 for an address it has not seen as an empty address", async () => {
      const fetcher = withSummary(
        () => new Response(JSON.stringify({ error: "Address not found" }), { status: 404 }),
      );
      const snapshot = await queryCoreAddress(CORE_ADDRESS, "mainnet", 20, undefined, fetcher);
      expect(snapshot.balanceDuffs).toBe(0n);
      expect(snapshot.transactionCount).toBe(0);
      expect(snapshot.transactions).toEqual([]);
    });

    it.each([
      ["a proxy's page", () => new Response("404 proxy: route missing", { status: 404 })],
      [
        "a missing route",
        () =>
          new Response(
            JSON.stringify({
              message: "Route GET:/address/x not found",
              error: "Not Found",
              statusCode: 404,
            }),
            { status: 404 },
          ),
      ],
      [
        "another JSON error",
        () => new Response(JSON.stringify({ error: "Not found" }), { status: 404 }),
      ],
      [
        "the documented field beside a route's error (AUD-035-FUN003)",
        () =>
          new Response(
            JSON.stringify({ error: "Address not found", message: "Route GET:/missing not found" }),
            { status: 404 },
          ),
      ],
      ["an empty 404", () => new Response("", { status: 404 })],
    ])("fails on %s instead of showing a zero balance", async (_name, summary) => {
      await expect(
        queryCoreAddress(CORE_ADDRESS, "mainnet", 20, undefined, withSummary(summary)),
      ).rejects.toThrow(/HTTP 404/u);
    });

    it("fails on JSON null with 200 instead of showing a zero balance (AUD-035-FUN003)", async () => {
      await expect(
        queryCoreAddress(
          CORE_ADDRESS,
          "mainnet",
          20,
          undefined,
          withSummary(() => Response.json(null)),
        ),
      ).rejects.toThrow();
    });
  });

  it.each(["balance", "received", "sent"])(
    "fails on a negative %s instead of reading it as exact duffs (AUD-036-FUN002)",
    async (field) => {
      const fixture = new DashScanCoreFixture();
      fixture.summary[field] = "-1";
      await expect(
        queryCoreAddress(CORE_ADDRESS, "mainnet", 20, undefined, vi.fn(fixture.fetch)),
      ).rejects.toThrow(/invalid/u);
    },
  );

  it("fails closed when DashScan reports an unsynchronized index", async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(JSON.stringify({ status: "syncing" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    await expect(queryCoreAddress(CORE_ADDRESS, "mainnet", 20, undefined, fetcher)).rejects.toThrow(
      /not synchronized/u,
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
