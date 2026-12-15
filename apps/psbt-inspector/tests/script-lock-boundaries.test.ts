import { describe, expect, it } from "vitest";
import { decodeScript } from "../src/script.js";
import { scriptNumberOf, LOCK_NUMBER_BYTES } from "../src/script-number.js";
import { DESCRIPTOR_FRAGMENTS } from "../src/descriptor-fragments.js";

// Public secp256k1 generator; literals follow Core CScriptNum and BIP65/BIP112, not the decoder.
const POINT = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
const policy = (operand: string, opcode: string) =>
  decodeScript(`${operand}${opcode}755121${POINT}51ae`, "bitcoin", "mainnet", "spending")
    .inferredPolicy;

describe("script lock boundaries (AUD-026-FUN001/FUN004)", () => {
  it("refuses a failing negative operand and treats disabled CSV as no delay", () => {
    expect(policy("0181", "b1")).not.toContain("after");
    expect(policy("0181", "b2")).not.toContain("after");
    expect(policy("050000008000", "b2")).toContain("no delay");
    expect(policy("029000", "b1")).toContain("absolute lock 144");
    expect(policy("029000", "b2")).toContain("relative delay 144 blocks");
    expect(policy("03010040", "b2")).toContain("512 seconds");
    expect(policy("05ffffffff00", "b1")).toContain("absolute lock 4294967295");
    expect(scriptNumberOf("ffffffff00", LOCK_NUMBER_BYTES)).toBe(4294967295);
  });
  it("gives Dogecoin's CSV, which is OP_NOP3 there, no delay, as its opcode line says (AUD-035-FUN004)", () => {
    const decode = (operand: string, chain: "bitcoin" | "dogecoin") =>
      decodeScript(`${operand}b2755121${POINT}51ae`, chain, "mainnet", "spending");
    const dogecoin = decode("029000", "dogecoin");
    expect(dogecoin.inferredPolicy).toBe(
      "1-of-1 multisig after no delay (OP_CHECKSEQUENCEVERIFY is OP_NOP3 on Dogecoin, which does nothing)",
    );
    expect(dogecoin.inferredPolicy).not.toContain("relative delay");
    // A negative operand fails CSV, but OP_NOP3 ignores it and OP_DROP removes it.
    expect(decode("0181", "dogecoin").inferredPolicy).toContain("1-of-1 multisig after no delay");
    expect(decode("029000", "bitcoin").inferredPolicy).toBe(
      "1-of-1 multisig after relative delay 144 blocks",
    );
    // CLTV is enforced on Dogecoin as on Bitcoin.
    expect(
      decodeScript(`029000b1755121${POINT}51ae`, "dogecoin", "mainnet", "spending").inferredPolicy,
    ).toBe("1-of-1 multisig after absolute lock 144");
  });
  it("takes no branch through a zero lock operand that OP_VERIFY then fails", () => {
    const verified = (operand: string, opcode: string, chain: "bitcoin" | "dogecoin" = "bitcoin") =>
      decodeScript(`${operand}${opcode}695121${POINT}51ae`, chain, "mainnet", "spending")
        .inferredPolicy;
    for (const opcode of ["b1", "b2"]) {
      expect(verified("00", opcode)).not.toContain("after");
      expect(verified("0180", opcode)).not.toContain("after");
      expect(verified("51", opcode)).toContain("1-of-1 multisig after");
    }
    expect(verified("00", "b2", "dogecoin")).not.toContain("after");
    // OP_DROP leaves no number to fail: a zero lock there spends at once.
    expect(policy("00", "b1")).toContain("absolute lock 0");
  });
  it("shows all empty data pushes as the number zero", () => {
    expect(scriptNumberOf("")).toBe(0);
    for (const prefix of ["4c00", "4d0000", "4e00000000"])
      expect(decodeScript(`${prefix}51`, "bitcoin", "mainnet", "spending").asm).toBe("0 OP_1");
  });
});

it("keeps descriptor-only and x-only key contexts separate (AUD-026-ARC003)", () => {
  expect(DESCRIPTOR_FRAGMENTS.names("scriptKeys")).toEqual(["pk", "pk_k", "pkh", "pk_h"]);
  expect(DESCRIPTOR_FRAGMENTS.has("scriptKeys", "wpkh")).toBe(false);
  expect(DESCRIPTOR_FRAGMENTS.has("descriptorKeys", "rawtr")).toBe(true);
  expect(DESCRIPTOR_FRAGMENTS.has("regularKeys", "rawtr")).toBe(false);
  expect(DESCRIPTOR_FRAGMENTS.has("legacyRoots", "multi_a")).toBe(false);
  expect(DESCRIPTOR_FRAGMENTS.has("numericFirst", "thresh")).toBe(true);
});
