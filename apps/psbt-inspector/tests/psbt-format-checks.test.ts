import { describe, expect, it } from "vitest";
import { feeUnavailableReason, parsePsbt, type ParsedPsbt, type PsbtChain } from "../src/psbt.js";
import { pairSummary } from "../src/psbt-presentation.js";
import { DOGECOIN_PSBT } from "../src/self-test-vectors-dogecoin.js";
import { readRpcPsbtCorpus } from "./rpc-psbt-corpus.js";

// BIP371's Taproot key origin: a CompactSize count of leaf hashes, the hashes, then BIP32's origin.
describe("a Taproot key origin past its list of leaf hashes (AUD-046-UI009)", () => {
  const origin = (leaves: number): Uint8Array =>
    Uint8Array.from([
      ...(leaves < 253 ? [leaves] : [253, leaves & 0xff, leaves >>> 8]),
      ...new Uint8Array(leaves * 32).fill(7),
      0xde,
      0xad,
      0xbe,
      0xef,
      7,
      0,
      0,
      0,
    ]);
  const X_ONLY = new Uint8Array(32).fill(2);

  it.each([0, 1, 252, 253, 300])(
    "reads the origin after %i leaves, of inputs and outputs",
    (leaves) => {
      const value = origin(leaves);
      for (const [scope, type] of [
        ["input", 0x16n],
        ["output", 0x07n],
      ] as const)
        expect(pairSummary(scope, { type, keyData: X_ONLY, value })).toBe(
          "Master fingerprint deadbeef · path m/7",
        );
    },
  );
});

const SCRIPT_COMMITMENTS = "Redeem/witness script commitments";
const REDEEM_COMMITMENT = "Redeem script commitment";
const PREIMAGES = "Hash preimages";
const TAPROOT_CONTROL = "Taproot control-block internal key";
const MODIFIABLE_FLAGS = "PSBT transaction-modifiable flags";

/**
 * The fields each coin's PSBT format defines, read from its node rather than from the registry
 * under test: Bitcoin Core defines every BIP174/370/371 field; Dash Core v24.0.6 (src/psbt.h)
 * leaves the witness script, the Taproot fields and BIP370's globals unknown but keeps the
 * preimages; Litecoin Core v0.21 defines inputs 0 to 8 only; Bitcoin Cash Node and libdogecoin
 * define neither a witness script nor the preimages.
 */
const FORMATS: readonly {
  readonly chain: PsbtChain;
  readonly witnessScript: boolean;
  readonly preimages: boolean;
  readonly taproot: boolean;
  readonly modifiable: boolean;
}[] = [
  { chain: "bitcoin", witnessScript: true, preimages: true, taproot: true, modifiable: true },
  { chain: "dash", witnessScript: false, preimages: true, taproot: false, modifiable: false },
  { chain: "litecoin", witnessScript: true, preimages: false, taproot: false, modifiable: false },
  {
    chain: "bitcoin-cash",
    witnessScript: false,
    preimages: false,
    taproot: false,
    modifiable: false,
  },
  { chain: "dogecoin", witnessScript: false, preimages: false, taproot: false, modifiable: false },
];

const CORPUS_FILES: Partial<Record<PsbtChain, string>> = {
  bitcoin: "bitcoin-core-rpc-psbt.json",
  dash: "dash-core-rpc-psbt.json",
  litecoin: "litecoin-core-rpc-psbt.json",
  "bitcoin-cash": "bitcoin-cash-node-rpc-psbt.json",
};

/** The first PSBT with an input that the coin's own node test data holds and the coin reads. */
function nodePsbt(chain: PsbtChain): ParsedPsbt {
  const file = CORPUS_FILES[chain];
  if (file === undefined) return parsePsbt(DOGECOIN_PSBT.psbt, chain);
  const corpus = readRpcPsbtCorpus(new URL(`./upstream/${file}`, import.meta.url));
  for (const [, base64] of corpus.accepted) {
    try {
      const parsed = parsePsbt(base64, chain);
      if (parsed.inputs.length > 0) return parsed;
    } catch {
      // The corpus also holds PSBTs of features this coin's reader refuses; the next one serves.
    }
  }
  throw new Error(`No ${chain} PSBT with an input in ${file}.`);
}

function names(parsed: ParsedPsbt): { global: string[]; input: string[] } {
  return {
    global: parsed.globalVerification.map(({ relationship }) => relationship),
    input: (parsed.inputVerification[0] ?? []).map(({ relationship }) => relationship),
  };
}

describe("PSBT checks follow the fields each coin's format defines", () => {
  it.each(FORMATS)(
    "lists for $chain only the checks of fields its format defines",
    ({ chain, witnessScript, preimages, taproot, modifiable }) => {
      const { global, input } = names(nodePsbt(chain));
      expect(input).toContain(witnessScript ? SCRIPT_COMMITMENTS : REDEEM_COMMITMENT);
      expect(input).not.toContain(witnessScript ? REDEEM_COMMITMENT : SCRIPT_COMMITMENTS);
      expect(input.includes(PREIMAGES)).toBe(preimages);
      expect(input.includes(TAPROOT_CONTROL)).toBe(taproot);
      expect(global.includes(MODIFIABLE_FLAGS)).toBe(modifiable);
    },
  );

  it("speaks of a redeem script only where the format has no witness script", () => {
    const check = nodePsbt("dogecoin").inputVerification[0]?.find(
      ({ relationship }) => relationship === REDEEM_COMMITMENT,
    );
    expect(check).toEqual({
      relationship: REDEEM_COMMITMENT,
      status: "not-applicable",
      detail: "No redeemScript metadata was supplied.",
    });
  });
});

describe("a PSBT fee that cannot be computed names its cause", () => {
  it("says that a PSBT without inputs has no inputs, not that input values are missing", () => {
    expect(feeUnavailableReason(0)).toBe("the PSBT has no inputs");
    expect(feeUnavailableReason(2)).toBe("one or more input values are missing");
  });

  it("gives the fee check of a PSBT without inputs that cause", () => {
    const corpus = readRpcPsbtCorpus(
      new URL("./upstream/bitcoin-core-rpc-psbt.json", import.meta.url),
    );
    const empty = corpus.accepted
      .map(([, base64]) => {
        try {
          return parsePsbt(base64, "bitcoin");
        } catch {
          return null;
        }
      })
      .find((parsed) => parsed !== null && parsed.inputs.length === 0);
    expect(empty).toBeDefined();
    expect(empty?.fee).toBeNull();
    expect(empty?.globalVerification[0]).toEqual({
      relationship: "Supplied inputs cover the outputs",
      status: "not-verified",
      detail: "The PSBT has no inputs.",
    });
  });
});
