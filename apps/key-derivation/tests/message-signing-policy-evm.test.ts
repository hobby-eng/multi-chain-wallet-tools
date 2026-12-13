import { describe, expect, it } from "vitest";
import { combineMessageSigningPolicies } from "../src/ui/message-signing-policy.js";
import { ETHEREUM_MESSAGE_SIGNING_POLICY } from "../src/ui/message-signing-policy-ethereum.js";
import { ETHEREUM_CLASSIC_MESSAGE_SIGNING_POLICY } from "../src/ui/message-signing-policy-ethereum-classic.js";
import { TRON_MESSAGE_SIGNING_POLICY } from "../src/ui/message-signing-policy-tron.js";
import { AVALANCHE_MESSAGE_SIGNING_POLICY } from "../src/ui/message-signing-policy-avalanche.js";
import { BNB_SMART_CHAIN_MESSAGE_SIGNING_POLICY } from "../src/ui/message-signing-policy-bnb-smart-chain.js";
import { POLYGON_MESSAGE_SIGNING_POLICY } from "../src/ui/message-signing-policy-polygon.js";
import { EVM_SAME_SIGNATURE } from "../src/ui/message-signing-policy-evm.js";

const policies = combineMessageSigningPolicies(
  ETHEREUM_MESSAGE_SIGNING_POLICY,
  ETHEREUM_CLASSIC_MESSAGE_SIGNING_POLICY,
  TRON_MESSAGE_SIGNING_POLICY,
  AVALANCHE_MESSAGE_SIGNING_POLICY,
  BNB_SMART_CHAIN_MESSAGE_SIGNING_POLICY,
  POLYGON_MESSAGE_SIGNING_POLICY,
);

describe("Ethereum, the coins that sign as it does, and Tron offer their envelope formats", () => {
  it.each([
    ["ethereum", "address", ["ethereum-eip191"]],
    ["ethereum-classic", "address", ["ethereum-classic-eip191"]],
    ["tron", "address", ["tron-tip191"]],
    ["avalanche-c-chain", "address", ["avalanche-eip191"]],
    ["bnb-smart-chain", "address", ["bnb-smart-chain-eip191"]],
    ["polygon", "address", ["polygon-eip191"]],
    // Avalanche's X-Chain and P-Chain sign Avalanche's own message format, which is not offered.
    ["avalanche-x-chain", "address", []],
    ["avalanche-p-chain", "address", []],
    ["ethereum", "rawAddress", []],
    ["tron", "hexAddress", []],
    ["injective", "address", []],
  ])("offers %s's %s: %j", (resultId, field, formats) => {
    expect(policies.offer(resultId, field)).toEqual(formats);
  });

  it("says once, for Ethereum and Ethereum Classic alike, that the signature holds on every EVM chain", () => {
    const ethereum = policies.describe("ethereum-eip191");
    const classic = policies.describe("ethereum-classic-eip191");
    expect(ethereum?.label).toBe("Ethereum personal_sign (EIP-191), every EVM network");
    expect(ethereum?.notes[0]).toBe(EVM_SAME_SIGNATURE);
    expect(classic?.notes[0]).toBe(EVM_SAME_SIGNATURE);
    expect(EVM_SAME_SIGNATURE).toMatch(/no chain ID: EIP-155 covers transactions only/u);
    expect(policies.describe("tron-tip191")?.notes.join(" ")).not.toMatch(/EVM/u);
    for (const [format, label] of [
      ["avalanche-eip191", "Avalanche C-Chain personal_sign (EIP-191)"],
      ["bnb-smart-chain-eip191", "BNB Smart Chain personal_sign (EIP-191)"],
      ["polygon-eip191", "Polygon personal_sign (EIP-191)"],
    ] as const)
      expect(policies.describe(format)).toMatchObject({
        label,
        notes: [EVM_SAME_SIGNATURE, expect.any(String)],
      });
  });

  it.each([
    "ethereum-eip191",
    "ethereum-classic-eip191",
    "avalanche-eip191",
    "bnb-smart-chain-eip191",
    "polygon-eip191",
    "tron-tip191",
  ])("labels %s's signature as 0x hex, not compact", (format) => {
    expect(policies.describe(format)).toMatchObject({ output: "Signature (0x hex: r, s, v)" });
    expect(policies.describe(format)?.compact).toBeUndefined();
  });
});
