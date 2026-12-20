import { describe, expect, it } from "vitest";
import { hexToBytes } from "@ckd/core/crypto.js";
import { decodeDescriptor } from "../src/descriptor.js";
import { describeScript } from "../src/psbt-presentation.js";
import type { PsbtChain } from "../src/inspector-coin.js";

// Types and addresses as decodescript of Bitcoin Core 32.1, Litecoin Core 0.21.5.8 and Dash Core
// 24.0.6 gives them for each script (pubkey, multisig, witness_unknown, anchor, nonstandard).
const KEY = "03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd";
const UNCOMPRESSED =
  "04a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd5b8dec5235a0fa8722476c7709c02559e3aa73aa03918ba2d492eea75abea235";
const WITNESS_V2 = "5210b4dcb2eee00b7d71c86c08054f0a40b2";
const WITNESS_V16 = "6014000102030405060708090a0b0c0d0e0f10111213";
const ANCHOR = "51024e73";
const ALL_COINS: readonly PsbtChain[] = ["bitcoin", "bitcoin-cash", "dash", "dogecoin", "litecoin"];

function described(hex: string, chain: PsbtChain): { type: string; address: string | null } {
  const { type, address } = describeScript(hexToBytes(hex), chain, "mainnet");
  return { type, address };
}

describe("an output script is classified as the coin's node classifies it", () => {
  it("names a pay-to-public-key output on every coin, which has no address", () => {
    for (const chain of ALL_COINS) {
      expect(described(`21${KEY}ac`, chain)).toEqual({ type: "P2PK", address: null });
      expect(described(`41${UNCOMPRESSED}ac`, chain)).toEqual({ type: "P2PK", address: null });
    }
  });

  it("names bare multisig with compressed and uncompressed keys on every coin", () => {
    for (const chain of ALL_COINS) {
      expect(described(`5121${KEY}41${UNCOMPRESSED}52ae`, chain)).toEqual({
        type: "Bare multisig 1-of-2",
        address: null,
      });
      expect(described(`5121${KEY}51ae`, chain).type).toBe("Bare multisig 1-of-1");
    }
    // Two keys but a count of three is no multisig template.
    expect(described(`5121${KEY}21${KEY}53ae`, "bitcoin").type).toBe("Non-standard / unrecognized");
  });

  it("gives witness programs of later versions their Bech32m address on coins with Taproot", () => {
    expect(described(WITNESS_V2, "bitcoin")).toEqual({
      type: "Witness v2 (unknown program)",
      address: "bc1zknwt9mhqpd7hrjrvpqz57zjqkg90zp0f",
    });
    expect(described(WITNESS_V16, "bitcoin")).toEqual({
      type: "Witness v16 (unknown program)",
      address: "bc1sqqqsyqcyq5rqwzqfpg9scrgwpugpzysn5uwflz",
    });
    expect(described(WITNESS_V2, "litecoin")).toEqual({
      type: "Witness v2 (unknown program)",
      address: "ltc1zknwt9mhqpd7hrjrvpqz57zjqkgqhg0r4",
    });
    // A version 0 program of another length is invalid, not unknown.
    expect(described("0012000102030405060708090a0b0c0d0e0f1011", "bitcoin").type).toBe(
      "Non-standard / unrecognized",
    );
    for (const chain of ["bitcoin-cash", "dash", "dogecoin"] as const)
      expect(described(WITNESS_V2, chain).type).toBe("Non-standard / unrecognized");
  });

  it("names Bitcoin's pay-to-anchor output, which Litecoin reads as an unknown witness program", () => {
    expect(described(ANCHOR, "bitcoin")).toEqual({ type: "P2A anchor", address: "bc1pfeessrawgf" });
    expect(described(ANCHOR, "litecoin")).toEqual({
      type: "Witness v1 (unknown program)",
      address: "ltc1pfees06t9sd",
    });
  });

  it("names Dash Core v24's shared masternode collateral template on Dash only", () => {
    expect(described("04445348437551", "dash")).toEqual({
      type: "Shared masternode collateral (DSHC)",
      address: null,
    });
    expect(described("04445348437551", "bitcoin").type).toBe("Non-standard / unrecognized");
  });
});

describe("the descriptor reader's witness rows come from the same classifier (AUD-039-FUN005)", () => {
  function witnessRows(descriptor: string): [string | undefined, string | undefined] {
    const rows = decodeDescriptor(descriptor, { network: "mainnet" }).compiledOutput?.rows ?? [];
    const value = (label: string): string | undefined =>
      rows.find((row) => row.label === label)?.value;
    return [value("Witness version"), value("Witness program")];
  }

  it("shows no witness program for scripts that are none", () => {
    for (const script of ["51", `21${KEY}ac`, "0012000102030405060708090a0b0c0d0e0f1011"])
      expect(witnessRows(`raw(${script})`)).toEqual(["Not applicable", "Not applicable"]);
  });

  it("shows versions 0, 1, 2 and 16 with their whole programs", () => {
    const hash = "751e76e8199196d454941c45d1b3a323f1433bd6";
    expect(witnessRows(`raw(0014${hash})`)).toEqual(["0", hash]);
    expect(
      witnessRows(`raw(5120${"79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"})`),
    ).toEqual(["1", "79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"]);
    expect(witnessRows("addr(bc1zknwt9mhqpd7hrjrvpqz57zjqkg90zp0f)")).toEqual([
      "2",
      WITNESS_V2.slice(4),
    ]);
    expect(witnessRows(`raw(${WITNESS_V16})`)).toEqual(["16", WITNESS_V16.slice(4)]);
    expect(witnessRows(`raw(${ANCHOR})`)).toEqual(["1", "4e73"]);
  });
});
