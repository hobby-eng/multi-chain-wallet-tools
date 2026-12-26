import { describe, expect, it } from "vitest";
import { ScriptDecoder, ScriptDecoderError } from "../src/script-decoder.js";
import { InspectorNetworkChoice } from "../src/network-choice.js";
import { decodeScript, MalformedScriptError } from "../src/script.js";

const SCRIPT = "76a914751e76e8199196d454941c45d1b3a323f1433bd688ac";
const DESCRIPTOR = "pkh(0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798)";
// The public master key of BIP32's test vector 1.
const ACCOUNT =
  "xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8";
const selection = {
  chain: "bitcoin",
  network: "regtest",
  role: "script-pubkey",
  branch: "0",
  wildcardIndex: "0",
};

describe("the Script decoder admits exact external settings before its library call", () => {
  it("refuses malformed capability and selection objects with stable codes", () => {
    expect(() => {
      Reflect.construct(ScriptDecoder, [{}]);
    }).toThrow(new ScriptDecoderError("INVALID_FEATURES"));
    const decoder = new ScriptDecoder({ script: true, descriptor: true });
    expect(() => {
      Reflect.apply(decoder.decode.bind(decoder), undefined, [SCRIPT, null]);
    }).toThrow(new ScriptDecoderError("INVALID_SELECTION"));
  });

  it("keeps supported selections and changes only the known regtest-to-Dash transition", () => {
    for (const network of ["mainnet", "testnet", "regtest"])
      expect(new InspectorNetworkChoice("bitcoin", network).network).toBe(network);
    expect(InspectorNetworkChoice.transition("dash", "regtest")).toBe("testnet");
    expect(InspectorNetworkChoice.transition("bitcoin", "testnet")).toBe("testnet");
    expect(() => new InspectorNetworkChoice("dash", "regtest")).toThrow();
    expect(() => InspectorNetworkChoice.transition("unknown", "mainnet")).toThrow();
  });

  it("bounds raw whitespace before normalization while preserving its exact limit", () => {
    const decoder = new ScriptDecoder({ script: true, descriptor: true });
    const padded = SCRIPT + " ".repeat(ScriptDecoder.maximumTextUnits - SCRIPT.length);
    const result = decoder.decode(padded, selection);
    expect(result.kind).toBe("script");
    if (result.kind !== "script") throw new Error("The public fixture must decode as Script.");
    expect(result.value.hex).toBe(SCRIPT);
    expect(() => decoder.decode(padded + " ", selection)).toThrow(
      new ScriptDecoderError("TEXT_TOO_LARGE"),
    );
  });

  it.each(["", "2147483648", "0x1", "1.1"])(
    "refuses index %s for a `*`, without numeric fallback, and ignores it elsewhere",
    (wildcardIndex) => {
      const decoder = new ScriptDecoder({ script: true, descriptor: true });
      const typed = { ...selection, network: "mainnet", wildcardIndex };
      for (const path of ["0/*", "<0;1>/*"])
        expect(() => decoder.decode(`pkh(${ACCOUNT}/${path})`, typed)).toThrow(
          "Descriptor wildcard index must be an integer from 0 to 2147483647.",
        );
      // AUD-046-UI002: without a `*` the index says nothing, so it decides nothing.
      for (const fixed of [DESCRIPTOR, `pkh(${ACCOUNT}/<0;1>)`, `pkh(${ACCOUNT}/0/5)`])
        expect(decoder.decode(fixed, typed)).toEqual(
          decoder.decode(fixed, { ...typed, wildcardIndex: "0" }),
        );
    },
  );

  it("refuses unoffered branches and roles without selecting another operation", () => {
    const decoder = new ScriptDecoder({ script: true, descriptor: true });
    expect(() => decoder.decode(DESCRIPTOR, { ...selection, branch: "2" })).toThrow();
    expect(() => decoder.decode(SCRIPT, { ...selection, role: "unknown" })).toThrow(
      new ScriptDecoderError("INVALID_ROLE"),
    );
  });

  it("keeps Script and descriptor capabilities independently enforced", () => {
    expect(() =>
      new ScriptDecoder({ script: false, descriptor: true }).decode(SCRIPT, selection),
    ).toThrow(new ScriptDecoderError("SCRIPT_EXCLUDED"));
    expect(() =>
      new ScriptDecoder({ script: true, descriptor: false }).decode(DESCRIPTOR, selection),
    ).toThrow(new ScriptDecoderError("DESCRIPTOR_EXCLUDED"));
  });

  it.each([
    ["dogecoin", DESCRIPTOR, "Dogecoin has no output descriptors; decode its Script hex instead."],
    [
      "dash",
      "wpkh(0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798)",
      "SegWit, Taproot, and MuSig2 are unavailable on Dash.",
    ],
    [
      "litecoin",
      "tr(79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798)",
      "Taproot, multi_a(), MuSig2, and Silent Payments sp() descriptors are unavailable on Litecoin.",
    ],
  ])("says why a descriptor form does not exist on %s", (chain, text, reason) => {
    const decoder = new ScriptDecoder({ script: true, descriptor: true });
    expect(() => decoder.decode(text, { ...selection, chain, network: "mainnet" })).toThrow(reason);
  });

  it("says why it decodes no Silent Payments descriptor (AUD-046-UI010)", () => {
    const decoder = new ScriptDecoder({ script: true, descriptor: true });
    const key = DESCRIPTOR.slice(4, -1);
    const refusal = (text: string): string => {
      try {
        decoder.decode(text, { ...selection, network: "mainnet" });
      } catch (cause) {
        return cause instanceof Error ? cause.message : "";
      }
      return "decoded";
    };
    expect(refusal(`sp(${key},${key})`)).toMatch(/defines none with two public keys/u);
    expect(refusal(`sp(${key},${key})`)).toMatch(/do not enter a private key\.$/u);
    expect(refusal(`sp(${key})`)).toBe("Invalid BIP392 sp() key expression.");
    expect(refusal(`wsh(${key})`)).toBe(new ScriptDecoderError("DECODE_FAILED").message);
  });

  it("keeps arbitrary parser input out of its failure", () => {
    const decoder = new ScriptDecoder({ script: true, descriptor: true });
    // Text without a descriptor's brackets is read as Script hex, which it is not.
    const text = "Public fake phrase in a wrong field";
    expect(() => decoder.decode(text, selection)).toThrow(MalformedScriptError);
    expect(() => decoder.decode(text, selection)).toThrow(
      /^Malformed Script hex: only hexadecimal characters and whitespace are allowed\.$/u,
    );
    expect(() => decoder.decode("pkh(Public fake phrase)", selection)).toThrow(
      new ScriptDecoderError("DECODE_FAILED"),
    );
  });
});

describe("a Script that its bytes cannot hold says where it breaks", () => {
  const decoder = new ScriptDecoder({ script: true, descriptor: true });
  const selection = {
    chain: "bitcoin",
    network: "mainnet",
    role: "spending",
    branch: "0",
    wildcardIndex: "0",
  };
  it.each([
    ["050102", "Malformed Script: the push at byte 0 needs 5 bytes, and 2 follow it."],
    ["514c", "Malformed Script: OP_PUSHDATA1 at byte 1 has no length byte."],
    ["4d01", "Malformed Script: OP_PUSHDATA2 at byte 0 has no two length bytes."],
    ["4e010000", "Malformed Script: OP_PUSHDATA4 at byte 0 has no four length bytes."],
  ])("names the push of %s", (hex, message) => {
    expect(() => decoder.decode(hex, selection)).toThrow(message);
  });

  it("names the length of a script above 10,000 bytes", () => {
    expect(() => decoder.decode("51".repeat(10_001), selection)).toThrow(
      "Script is 10001 bytes, more than the 10000 a script may hold.",
    );
  });

  it("reads an output script above 10,000 bytes, which is never executed", () => {
    const output = { ...selection, role: "script-pubkey" };
    const result = decoder.decode("6a4d1127" + "00".repeat(10_001), output);
    if (result.kind !== "script") throw new Error("The fixture must decode as Script.");
    expect(result.value.asm).toMatch(/^OP_RETURN /u);
    expect(() => decodeScript("51".repeat(100_001), "bitcoin", "mainnet", "script-pubkey")).toThrow(
      "Output script is 100001 bytes, more than the 100000 a transaction output is read with.",
    );
  });
});
