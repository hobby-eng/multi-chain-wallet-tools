// The Sighash row in each signing state of an input (AUD-041-UI003): an unsigned input without a
// requested type leaves the choice to its signer, while a finalized input has no separate sighash
// field and holds its signatures in final scripts, whose types the page does not read.
import { describe, expect, it } from "vitest";
import { parsePsbt, type ParsedPsbt, type PsbtChain, type PsbtPair } from "../src/psbt.js";
import { analyzeInputSigning, commitmentRows } from "../src/signing-commitments.js";
import { DOGECOIN_PSBT } from "../src/self-test-vectors-dogecoin.js";
import { readRpcPsbtCorpus } from "./rpc-psbt-corpus.js";

const fixture = (file: string) =>
  readRpcPsbtCorpus(new URL(`./upstream/${file}`, import.meta.url)).fixture;
const CORE = fixture("bitcoin-core-rpc-psbt.json");
const CASH_NODE = fixture("bitcoin-cash-node-rpc-psbt.json");
const DASH_CORE = fixture("dash-core-rpc-psbt.json");

const SIGNER_DECIDES = "Not specified · signer decides according to wallet policy";
const FINALIZED = "No separate sighash field · the input is finalized";
const IN_FINAL_SCRIPTS =
  "Unknown · set by the signatures in the final scripts, which this page does not read";
const UNSELECTED = "Unknown until a sighash type is selected";
const LEGACY_AMOUNT = "Not committed by legacy sighash";
const FORKID_AMOUNT =
  "Committed · every valid Bitcoin Cash sighash carries SIGHASH_FORKID, which commits the input amount";
const SIGHASH_ALL_ROWS = [
  ["Current input", "Committed"],
  ["Other inputs", "Committed"],
  ["Other input sequences", "Committed"],
  ["Outputs", "All outputs and their amounts are committed"],
];

/** Each input's Sighash row and commitment rows, as the signing card shows them. */
function signingRows(parsed: ParsedPsbt) {
  return parsed.inputs.map((_map, index) => {
    const { sighash } = analyzeInputSigning(parsed, index);
    return { sighash: sighash.label, rows: commitmentRows(sighash) };
  });
}

const read = (psbt: string, chain: PsbtChain = "bitcoin") => signingRows(parsePsbt(psbt, chain));

/** `parsed` with `field` added to the map of input `index`. */
function withInputField(parsed: ParsedPsbt, index: number, field: PsbtPair): ParsedPsbt {
  return {
    ...parsed,
    inputs: parsed.inputs.map((map, at) => (at === index ? [...map, field] : map)),
  };
}

describe("the Sighash row follows the input's signing state (AUD-041-UI003)", () => {
  it("says that the finalized inputs of Bitcoin Core's finalizer result carry no sighash field", () => {
    // Their redeemScripts went into the final scripts, so the spending protocol stays unknown.
    expect(read(CORE.finalizer[0]!.result)).toEqual([
      { sighash: FINALIZED, rows: [["Commitments", IN_FINAL_SCRIPTS]] },
      { sighash: FINALIZED, rows: [["Commitments", IN_FINAL_SCRIPTS]] },
    ]);
    // The same inputs before finalizing request SIGHASH_ALL in their own field.
    for (const input of read(CORE.finalizer[0]!.finalize))
      expect(input.sighash, JSON.stringify(input)).toBe("SIGHASH_ALL");
  });

  it("tells a finalized input from an unsigned one in the same PSBT", () => {
    // valid[1]: a finalized input that kept no UTXO, so its spending protocol stays unknown, and
    // an unsigned P2SH-P2WPKH input without a requested type.
    expect(read(CORE.valid[1]!)).toEqual([
      { sighash: FINALIZED, rows: [["Commitments", IN_FINAL_SCRIPTS]] },
      { sighash: SIGNER_DECIDES, rows: [["Commitments", UNSELECTED]] },
    ]);
  });

  it("leaves the choice to the signer for an unsigned input without a requested type", () => {
    for (const input of read(CORE.signer[2]!.psbt)) expect(input.sighash).toBe(SIGNER_DECIDES);
  });

  it("names the type that an unsigned or partly signed input requests or its signature uses", () => {
    for (const input of read(CORE.signer[0]!.psbt)) expect(input.sighash).toBe("SIGHASH_ALL");
    expect(read(CORE.valid[4]!)).toEqual([
      {
        sighash: "SIGHASH_ALL · inferred from supplied signature",
        rows: [...SIGHASH_ALL_ROWS, ["Current input amount", "Committed"]],
      },
    ]);
  });

  it("keeps the type that a finalized input still requests in its own field", () => {
    const sighashAll: PsbtPair = {
      type: 0x03n,
      keyData: new Uint8Array(),
      value: Uint8Array.of(1, 0, 0, 0),
    };
    // Dash Core's finalized input 0 with its previous transaction: a legacy input.
    const parsed = withInputField(parsePsbt(DASH_CORE.finalizer[0]!.result, "dash"), 0, sighashAll);
    expect(signingRows(parsed)[0]).toEqual({
      sighash: "SIGHASH_ALL",
      rows: [...SIGHASH_ALL_ROWS, ["Current input amount", LEGACY_AMOUNT]],
    });
  });

  it("says that signatures of different types disagree, with and without a requested type", () => {
    const parsed = parsePsbt(CORE.finalizer[0]!.finalize, "bitcoin");
    // Input 0's second partial signature, made SIGHASH_NONE by its last byte.
    const signatures = parsed.inputs[0]!.filter(({ type }) => type === 0x02n);
    const none = {
      ...signatures[1]!,
      value: Uint8Array.of(...signatures[1]!.value.slice(0, -1), 2),
    };
    const mixed: ParsedPsbt = {
      ...parsed,
      inputs: [
        parsed.inputs[0]!.map((pair) => (pair === signatures[1] ? none : pair)),
        ...parsed.inputs.slice(1),
      ],
    };
    expect(signingRows(mixed)[0]?.sighash).toBe(
      "SIGHASH_ALL requested, but supplied signatures use mixed sighash types",
    );
    const unrequested: ParsedPsbt = {
      ...mixed,
      inputs: [mixed.inputs[0]!.filter(({ type }) => type !== 0x03n), ...mixed.inputs.slice(1)],
    };
    expect(signingRows(unrequested)[0]?.sighash).toBe("Mixed sighash types in supplied signatures");
  });

  it("reads Bitcoin Cash Node's and Dash Core's finalizer results the same way", () => {
    // Bitcoin Cash signs every input with SIGHASH_FORKID's BIP143 digest, which commits the amount.
    const finalizedCash = {
      sighash: FINALIZED,
      rows: [
        ["Commitments", IN_FINAL_SCRIPTS],
        ["Current input amount", FORKID_AMOUNT],
      ],
    };
    expect(read(CASH_NODE.finalizer[0]!.result, "bitcoin-cash")).toEqual([
      finalizedCash,
      finalizedCash,
    ]);
    for (const input of read(CASH_NODE.finalizer[0]!.finalize, "bitcoin-cash"))
      expect(input.sighash).toBe("SIGHASH_ALL | FORKID");
    // Dash Core finalizes the first input only; the second keeps its signature and type.
    const [finalized, signed] = read(DASH_CORE.finalizer[0]!.result, "dash");
    expect(finalized).toEqual({
      sighash: FINALIZED,
      rows: [
        ["Commitments", IN_FINAL_SCRIPTS],
        ["Current input amount", LEGACY_AMOUNT],
      ],
    });
    expect(signed?.sighash).toBe("SIGHASH_ALL");
  });
});

describe("the input amount row follows the chain's sighash rules before a type is known", () => {
  const unselected = (amount: string) => ({
    sighash: SIGNER_DECIDES,
    rows: [
      ["Commitments", UNSELECTED],
      ["Current input amount", amount],
    ],
  });

  it("says that every Bitcoin Cash sighash commits the input amount (AUD-041-FUN002)", () => {
    // valid[3]: two unsigned inputs without a requested type; valid[1]: one finalized, one not.
    expect(read(CASH_NODE.valid[3]!, "bitcoin-cash")).toEqual([
      unselected(FORKID_AMOUNT),
      unselected(FORKID_AMOUNT),
    ]);
    expect(read(CASH_NODE.valid[1]!, "bitcoin-cash")).toEqual([
      {
        sighash: FINALIZED,
        rows: [
          ["Commitments", IN_FINAL_SCRIPTS],
          ["Current input amount", FORKID_AMOUNT],
        ],
      },
      unselected(FORKID_AMOUNT),
    ]);
  });

  it("keeps the legacy answer on Dash and Dogecoin, whose sighash commits no amount", () => {
    expect(read(DASH_CORE.valid[1]!, "dash")).toEqual([
      unselected(LEGACY_AMOUNT),
      unselected(LEGACY_AMOUNT),
    ]);
    expect(read(DOGECOIN_PSBT.psbt, "dogecoin")).toEqual([unselected(LEGACY_AMOUNT)]);
  });
});
