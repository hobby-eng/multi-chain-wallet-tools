import { describe, expect, it } from "vitest";
import { hexToBytes } from "@ckd/core/crypto.js";
import { decodeDescriptor } from "../src/descriptor.js";
import { describeScript } from "../src/psbt-presentation.js";
import { decodeScript } from "../src/script.js";
import { scriptCommitmentFailure } from "../src/psbt-utxo.js";

// Bitcoin Cash Node 29.2.0's decodescript of each script (address, p2sh_32), which
// test/oracles/inspector_coins_oracle.py reproduces after the CashAddr specification's own 256-bit
// vectors.
const BIP67 =
  "522102fe6f0a5a297eb38c391581c4413e084773ea23954d93f7753db7dc0adc188b2f2102ff12471208c14bd580709cb2358d98975247d8765f92bc25eab3b2763ed605f852ae";
const BIP67_P2SH32 = "aa20a763b0da4ca392e94d912001be6fdb0e6c776a5997b91df631eb3d62c143aacd87";
const BIP67_P2SH32_ADDRESS =
  "bitcoincash:pwnk8vx6fj3e962djysqr0n0mv8xcam2txtmj80kx84n6ckpgw4v6wzd6m5ly";

describe("Bitcoin Cash's P2SH32 outputs have their 256-bit CashAddr", () => {
  it("gives a P2SH32 output its CashAddr wherever an output's address shows", () => {
    expect(describeScript(hexToBytes(BIP67_P2SH32), "bitcoin-cash", "mainnet")).toMatchObject({
      type: "P2SH32",
      address: BIP67_P2SH32_ADDRESS,
      otherForm: null,
    });
    const zero = Uint8Array.of(0xaa, 0x20, ...new Uint8Array(32), 0x87);
    expect(describeScript(zero, "bitcoin-cash", "mainnet").address).toBe(
      "bitcoincash:pvqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqae05xh4w",
    );
  });

  it("shows a redeem script's P2SH32 beside its P2SH on Bitcoin Cash only", () => {
    const mainnet = decodeScript(BIP67, "bitcoin-cash", "mainnet", "spending").wrappers;
    expect(mainnet).toContainEqual({
      label: "Bitcoin Cash P2SH32",
      address: BIP67_P2SH32_ADDRESS,
      scriptPubKey: BIP67_P2SH32,
    });
    const regtest = decodeScript(BIP67, "bitcoin-cash", "regtest", "spending").wrappers;
    expect(regtest.find(({ label }) => label === "Bitcoin Cash P2SH32")?.address).toBe(
      "bchreg:pwnk8vx6fj3e962djysqr0n0mv8xcam2txtmj80kx84n6ckpgw4v6c0wwysa7",
    );
    for (const chain of ["bitcoin", "dash", "dogecoin", "litecoin"] as const)
      expect(
        decodeScript(BIP67, chain, "mainnet", "spending").wrappers.map(({ label }) => label),
      ).not.toContainEqual(expect.stringMatching(/P2SH32/u));
  });

  it("wraps a redeem script up to Bitcoin Cash's 10,000-byte push limit, not Bitcoin's 520", () => {
    // 599 OP_1 and OP_EQUAL, 600 bytes: Bitcoin Cash Node 29.2.0's decodescript gives its p2sh and
    // p2sh_32 (May 2025 limits, MAX_SCRIPT_ELEMENT_SIZE 10,000); the legacy form of the same hash is
    // Bitcoin Core 32.1's p2sh.
    const long = `${"51".repeat(599)}87`;
    const named = (chain: "bitcoin" | "bitcoin-cash") =>
      decodeScript(long, chain, "mainnet", "spending").wrappers.map(({ label, address }) => [
        label,
        address,
      ]);
    expect(named("bitcoin-cash")).toEqual([
      ["Bitcoin Cash P2SH", "bitcoincash:pqpnnfvp9gt4zg2yr3mqydlnk0lnw26mxcllz4xnxn"],
      ["Bitcoin Cash P2SH · legacy address", "31z51U84SkzoTxeBuZ46NV6wur8kZeF2Jp"],
      [
        "Bitcoin Cash P2SH32",
        "bitcoincash:pwarpfd3lz4lwg37gysm7wkm4wej5kuad46r0z27cdpthrv6n445j48k2jmmd",
      ],
    ]);
    // Bitcoin's 520-byte push limit leaves the same script only its P2WSH (Core's segwit address);
    // Core's decodescript also prints a P2SH that no scriptSig could spend.
    expect(named("bitcoin")).toEqual([
      ["Bitcoin P2WSH", "bc1qaqr9al8799mh0pq2wjtg3k9c4ufk7hd0564wp0x32d6676mprzaq3ga2f6"],
    ]);
  });

  it("wraps no redeem script a scriptSig of 10,000 bytes cannot push", () => {
    // Bitcoin Cash Node v29.2.0, src/script/vm_limits.h: MAX_SCRIPT_SIZE 10,000 holds the scriptSig
    // too, and a push of 256 bytes or more starts with OP_PUSHDATA2 and two length bytes, so 9,997
    // bytes is the longest redeem script. Its addresses are the node's decodescript p2sh and p2sh_32.
    const longest = decodeScript(`${"51".repeat(9996)}87`, "bitcoin-cash", "mainnet", "spending");
    expect(longest.wrappers.map(({ address }) => address)).toEqual([
      "bitcoincash:pqvuf70spry5nj3nqpzrpel7pdteshxpy5k26c6fqm",
      "343GnVcMWfW6zyqWyAkSf4dWhjoxwvkn7X",
      "bitcoincash:pv5g939updwzfgat0qyk4zyev0tk8cssywx3qj4mw09sf4dgyttkufdyuw6g4",
    ]);
    const unspendable = decodeScript(
      `${"51".repeat(9997)}87`,
      "bitcoin-cash",
      "mainnet",
      "spending",
    );
    expect(unspendable.wrappers).toEqual([]);
  });

  it("binds a PSBT input's redeem script to the P2SH32 output it spends", () => {
    const utxo = {
      value: 1000n,
      script: hexToBytes(BIP67_P2SH32),
      binding: "output-only",
      previousTransaction: null,
    } as const;
    const redeem = (script: string) => [
      { type: 0x04n, keyData: new Uint8Array(), value: hexToBytes(script) },
    ];
    expect(scriptCommitmentFailure(redeem(BIP67), utxo, "bitcoin-cash")).toBeNull();
    // Another script, or the same output on a coin without P2SH32, is not bound.
    expect(scriptCommitmentFailure(redeem(`${BIP67}75`), utxo, "bitcoin-cash")).toBe(
      "redeemScript hash does not match the supplied UTXO scriptPubKey.",
    );
    expect(scriptCommitmentFailure(redeem(BIP67), utxo, "dash")).toBe(
      "redeemScript hash does not match the supplied UTXO scriptPubKey.",
    );
  });

  it("reads a P2SH32 CashAddr in addr()", () => {
    const decoded = decodeDescriptor(`addr(${BIP67_P2SH32_ADDRESS})`, { chain: "bitcoin-cash" });
    const rows = decoded.compiledOutput?.rows ?? [];
    expect(rows.find(({ label }) => label === "scriptPubKey")?.value).toBe(BIP67_P2SH32);
    expect(rows.find(({ label }) => label === "Output type")?.value).toBe("P2SH32");
  });
});
