import { describe, expect, it } from "vitest";
import { decodeScript } from "../src/script.js";
import { describeScript } from "../src/psbt-presentation.js";
import { hexToBytes } from "@ckd/core/crypto.js";

// Addresses and types: decodescript of Bitcoin Core 32.1, Dash Core 24.0.6 and Litecoin Core
// 0.21.5.8 (p2sh, segwit). Where a script can never be spent, the page offers no wrapper even
// where an older node's decodescript prints one: Bitcoin Core's src/script/interpreter.cpp fails a
// disabled opcode and OP_VERIF wherever they stand, and OP_RETURN when it runs.
const KEY = "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5";
const UNCOMPRESSED =
  "04c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee51ae168fea63dc339a3c58419466ceaeef7f632653266d0e1236431a950cfe52a";
const HASH = KEY.slice(2, 42);
/** 3·G, compressed. */
const THREE_G = "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9";

const wrapped = (hex: string, chain: "bitcoin" | "dash" | "litecoin" = "bitcoin") => {
  const decoded = decodeScript(hex, chain, "mainnet", "spending");
  return {
    wrappers: decoded.wrappers.map(({ label, address }) => [label, address]),
    notes: decoded.wrapperNotes,
  };
};

describe("a redeem or witness script gets only the wrappers that can spend it", () => {
  it("offers no address for a script no input could ever spend", () => {
    for (const [hex, reason] of [
      ["6a", /starts with OP_RETURN/u],
      ["51517e87", /holds OP_CAT, which fails the script wherever it stands/u],
      ["0063655168", /holds OP_VERIF, which fails the script wherever it stands/u],
    ] as const) {
      const { wrappers, notes } = wrapped(hex);
      expect(wrappers).toEqual([]);
      expect(notes).toEqual([expect.stringMatching(/^No Bitcoin P2SH or P2WSH address: /u)]);
      expect(notes[0]).toMatch(reason);
    }
  });

  it("offers no address when a failing opcode runs on every path, and one when a branch skips it", () => {
    const reserved = wrapped("5150");
    expect(reserved.wrappers).toEqual([]);
    expect(reserved.notes[0]).toMatch(
      /OP_RESERVED at byte 1 runs on every path and fails the script/u,
    );
    // A Tapscript leaf: OP_CHECKSIGADD is undefined in a legacy or SegWit v0 script.
    const leaf = `20${KEY.slice(2)}ac20${UNCOMPRESSED.slice(66, 130)}ba52 9c`.replaceAll(" ", "");
    expect(wrapped(leaf).notes[0]).toMatch(/OP_CHECKSIGADD at byte 67 runs on every path/u);
    // OP_0 OP_IF OP_RESERVED OP_ENDIF OP_1: the branch never runs, so P2SH spends it. Its address
    // is HASH160 of the script under version byte 0x05 (hashlib and Base58Check, computed apart).
    expect(wrapped("0063506851").wrappers[0]).toEqual([
      "Bitcoin P2SH",
      "3QkLdPfhoHcxL3RBYAZyDqpDxqevFyax8w",
    ]);
  });

  it("wraps no Tapscript leaf, whose x-only keys no legacy or SegWit v0 script accepts", () => {
    // The policy builder's Taproot HTLC leaf, equal to Bitcoin Core 32.1's Miniscript compilation:
    // x-only keys in OP_CHECKSIG, one in a branch (BIP340, BIP342).
    const leaf =
      "201d321dae27bec4f4717ec36e5af283ea478a8e757e87bb4f6741eae0070502e9ac6403a0bb0db169209c9687b3d158bf8d54d343571fec92bca41617cc6a7b23451ea94a0b32a0d9e4ac20a6c6f338efaf6dd777b0ae76af5fdfeeb37e87866fb629bf6ebc69d35bdb02e8ba529c6782012088a820abababababababababababababababababababababababababababababababab8768";
    const decoded = wrapped(leaf);
    expect(decoded.wrappers).toEqual([]);
    expect(decoded.notes).toEqual([
      "No Bitcoin P2SH or P2WSH address: it uses an x-only key or OP_CHECKSIGADD, which only a Tapscript leaf checks; it belongs in a Taproot output.",
    ]);
  });

  it("offers no address when branches do not balance, which fails even where they do not run", () => {
    for (const [hex, reason] of [
      ["6351", /its OP_IF is never closed/u],
      ["6751", /OP_ELSE at byte 0 does not close an open OP_IF/u],
    ] as const) {
      const { wrappers, notes } = wrapped(hex);
      expect(wrappers).toEqual([]);
      expect(notes[0]).toMatch(reason);
    }
    // Bitcoin Cash Node fails OP_ENDIF inside an open OP_BEGIN (UNBALANCED_CONTROL_FLOW).
    const cash = decodeScript("0063655168", "bitcoin-cash", "mainnet", "spending");
    expect(cash.wrappers).toEqual([]);
    expect(cash.wrapperNotes[0]).toMatch(/OP_ENDIF at byte 4 does not close an open OP_IF/u);
  });

  it("counts 201 opcodes above OP_16 where the coin counts them", () => {
    // Bitcoin Core's interpreter.cpp: MAX_OPS_PER_SCRIPT 201, run or not; 201 OP_NOPs are wrapped as
    // Bitcoin Core 32.1's decodescript does, 202 are not. Bitcoin Cash counts none since May 2025.
    expect(wrapped(`${"61".repeat(201)}51`).wrappers[0]).toEqual([
      "Bitcoin P2SH",
      "3KP1R6dBitBs2aKn4Vu9kLVYx5RxyqU1S5",
    ]);
    expect(wrapped(`${"61".repeat(202)}51`).notes[0]).toMatch(
      /holds 202 opcodes above OP_16, more than the 201/u,
    );
    const cash = decodeScript(`${"61".repeat(202)}51`, "bitcoin-cash", "mainnet", "spending");
    expect(cash.wrappers[0]?.address).toBe(
      "bitcoincash:pr0frzsg775jpxlzrcm8frqmfwjxuvh7uu8y6czl2m",
    );
  });

  it("nests only a version 0 program of 20 or 32 bytes in P2SH (BIP141)", () => {
    expect(wrapped(`0015${HASH}00`)).toEqual({
      wrappers: [],
      notes: [
        "No Bitcoin P2SH or P2WSH address: it is itself a version 0 witness program of 21 bytes.",
      ],
    });
  });

  it("checks Tapscript keys and uncompressed keys only where they decide every path", () => {
    // A branch with an x-only key and a branch with a compressed key: P2WSH spends the second.
    // Bitcoin Core 32.1's decodescript p2sh and segwit.
    const either = `6320${KEY.slice(2)}ac6721${THREE_G}ac68`;
    expect(wrapped(either).wrappers).toEqual([
      ["Bitcoin P2SH", "3G8wuF9ceUuboUeERfou8h69ZW8QFPUH8H"],
      ["Bitcoin P2WSH", "bc1qqxz8qr8yhn3zw6vwfdg35m3qeashm0et9rr04kg3wlyaydhjy2tqfd84hu"],
    ]);
    // 65 bytes that look like an uncompressed key but are dropped, not checked.
    expect(wrapped(`41${UNCOMPRESSED}7551`).wrappers).toEqual([
      ["Bitcoin P2SH", "3CtLH3SmmAWXkcQk2wGHL6yJS64LiUg1EL"],
      ["Bitcoin P2WSH", "bc1qn80qc79hxwj838palpr5j0rzh05ya4s3yfk5way805sxqctfr95qkmw5wt"],
    ]);
  });

  it("follows every path: a check each branch makes counts as one the script always makes", () => {
    // The builder's Taproot delayed-recovery leaf: an x-only key in each arm. Bitcoin Core's
    // decodescript wraps it, but its interpreter.cpp fails a 32-byte key in a legacy or SegWit v0
    // OP_CHECKSIG (an invalid CPubKey checks false), so every path ends false.
    const leaf = `6320${KEY.slice(2)}ac519c67029000b26920${THREE_G.slice(2)}ac68`;
    expect(wrapped(leaf).wrappers).toEqual([]);
    // OP_RETURN in both arms of one OP_IF.
    expect(wrapped("636a676a6851").notes[0]).toMatch(
      /each of its paths runs an opcode that fails/u,
    );
    // An uncompressed key in one arm only: the other spends P2WSH (Bitcoin Core 32.1's segwit).
    expect(wrapped(`6341${UNCOMPRESSED}ac6721${THREE_G}ac68`).wrappers).toEqual([
      ["Bitcoin P2SH", "33ghqie6GL7QgX2CsGBnfiXi8dv4VbpfCr"],
      ["Bitcoin P2WSH", "bc1qw3vs0q59724csx9eesvtpfla6ru679p47um2n4v9ej3sefd538gsusvfsn"],
    ]);
    // An uncompressed key in OP_CHECKMULTISIGVERIFY on the only path: no P2WSH.
    expect(wrapped(`5141${UNCOMPRESSED}51af51`).notes).toEqual([
      "No Bitcoin P2WSH address: it holds an uncompressed public key, which a SegWit v0 spend may not use (BIP143 policy).",
    ]);
  });

  it("refuses P2WSH only for the key OP_CHECKMULTISIG always checks: the one pushed last", () => {
    // Bitcoin Core's script_tests.json: "P2WSH CHECKMULTISIG with second key uncompressed and
    // signing with the first key should pass as the uncompressed key is not used". The P2WSH is
    // SHA-256 of the script in Bech32 (BIP173 reference encoder, run apart); Core's decodescript
    // offers none for any multisig with an uncompressed key.
    expect(wrapped(`5141${UNCOMPRESSED}21${THREE_G}52ae`).wrappers).toEqual([
      ["Bitcoin P2SH", "38cXxEyr4GgGNeoDWW2UuYscVBrwgtfjeH"],
      ["Bitcoin P2WSH", "bc1qlu89y8gw5m8dd6ken3lzm83ks2hqxjkcpzmt2lrl4sa6zpzw8svsmxk4ne"],
    ]);
    // Seventeen keys, the count pushed as a number, the last one uncompressed: no P2WSH.
    const seventeen = `51${`21${THREE_G}`.repeat(16)}41${UNCOMPRESSED}0111ae`;
    expect(wrapped(seventeen).notes).toContain(
      "No Bitcoin P2WSH address: it holds an uncompressed public key, which a SegWit v0 spend may not use (BIP143 policy).",
    );
  });

  it("nests Bitcoin Cash branches and loops at most 100 deep", () => {
    // Bitcoin Cash Node v29.2.0, interpreter.cpp: may2026::MAX_CONTROL_STACK_DEPTH, open frames
    // counted run or not. 100 deep is wrapped as the node's decodescript does; 101 is not.
    const at100 = decodeScript(
      `0063${"63".repeat(99)}${"68".repeat(100)}51`,
      "bitcoin-cash",
      "mainnet",
      "spending",
    );
    expect(at100.wrappers.map(({ address }) => address)).toContain(
      "bitcoincash:pqh6ck36d727cptl9pd32fmlaxl0uqjykuztxz0ghj",
    );
    const at101 = decodeScript(
      `0063${"63".repeat(100)}${"68".repeat(101)}51`,
      "bitcoin-cash",
      "mainnet",
      "spending",
    );
    expect(at101.wrappers).toEqual([]);
    expect(at101.wrapperNotes[0]).toMatch(/nest more than 100 deep/u);
    // Bitcoin counts no depth, but the same script holds 202 opcodes above OP_16.
    expect(wrapped(`0063${"63".repeat(100)}${"68".repeat(101)}51`).notes[0]).toMatch(
      /holds 202 opcodes above OP_16/u,
    );
  });

  it("wraps no output form of a coin's own", () => {
    const pegIn = decodeScript(`5920${KEY.slice(2)}`, "litecoin", "mainnet", "spending");
    expect(pegIn.wrappers).toEqual([]);
    expect(pegIn.wrapperNotes).toEqual([
      "No Litecoin P2SH or P2WSH address: it is itself a MWEB peg-in (witness v9) output script.",
    ]);
  });

  it("offers Dash's P2SH for OP_CAT, which DIP-0020 enabled", () => {
    expect(wrapped("51517e87", "dash").wrappers).toEqual([
      ["Dash P2SH", "7byPtWdz5Afiuk2ReWRogmTB5UG35PaKA9"],
    ]);
  });

  it("wraps no output script that is a script hash already, and a witness program only in P2SH", () => {
    expect(wrapped(`a914${HASH}87`)).toEqual({
      wrappers: [],
      notes: ["No Bitcoin P2SH or P2WSH address: it is itself a P2SH output script."],
    });
    expect(wrapped(`0014${HASH}`)).toEqual({
      wrappers: [["Bitcoin P2SH", "3QzKDkb1f34U8RyZDPFLbLGwVt42suGpky"]],
      notes: ["No Bitcoin P2WSH address: it is itself a version 0 witness program of 20 bytes."],
    });
  });

  it("wraps a multisig in both, and one with an uncompressed key in P2SH only", () => {
    expect(wrapped(`5121${KEY}51ae`).wrappers).toEqual([
      ["Bitcoin P2SH", "32KTvowh8quz8eFfxgX98QJUdUGgryn28R"],
      ["Bitcoin P2WSH", "bc1q4qp0380kg75cqv25k4zruwa87wefwz0uefv78jekagm2j8568rwqm2gs9x"],
    ]);
    const uncompressed = wrapped(`5141${UNCOMPRESSED}51ae`);
    expect(uncompressed.wrappers).toEqual([["Bitcoin P2SH", "3G1kW5oNxKs2whEgi6cwVy5KEoAqkwuGHr"]]);
    expect(uncompressed.notes).toEqual([
      "No Bitcoin P2WSH address: it holds an uncompressed public key, which a SegWit v0 spend may not use (BIP143 policy).",
    ]);
  });
});

describe("output scripts are typed as each coin's node types them", () => {
  // Litecoin Core 0.21.5.8: witness_mweb_pegin and witness_mweb_hogaddr have no address; a
  // version 9 program of 20 bytes is witness_unknown, with one.
  const PROGRAM = "2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881";
  it("names Litecoin's MWEB outputs and gives them no address", () => {
    expect(describeScript(hexToBytes(`5920${PROGRAM}`), "litecoin", "mainnet")).toMatchObject({
      type: "MWEB peg-in (witness v9)",
      address: null,
    });
    expect(describeScript(hexToBytes(`5820${PROGRAM}`), "litecoin", "mainnet")).toMatchObject({
      type: "MWEB HogEx address (witness v8)",
      address: null,
    });
    expect(
      describeScript(hexToBytes(`5914${PROGRAM.slice(0, 40)}`), "litecoin", "mainnet"),
    ).toMatchObject({
      type: "Witness v9 (unknown program)",
      address: "ltc1f94c3vs4hy6cygqtz0j5lhtpj7hy9xra3qkm0qd",
    });
    // On Bitcoin the same version 9 program is an unknown witness program.
    expect(describeScript(hexToBytes(`5920${PROGRAM}`), "bitcoin", "mainnet").type).toBe(
      "Witness v9 (unknown program)",
    );
  });

  it("calls OP_RETURN null data only when pushes alone follow it", () => {
    expect(describeScript(hexToBytes("6a50"), "bitcoin", "mainnet").type).toBe("OP_RETURN");
    expect(describeScript(hexToBytes("6a0401020304"), "bitcoin", "mainnet").type).toBe("OP_RETURN");
    expect(describeScript(hexToBytes("6a61"), "bitcoin", "mainnet").type).toBe(
      "Non-standard / unrecognized",
    );
  });
});
