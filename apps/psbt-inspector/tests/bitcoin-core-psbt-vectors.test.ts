import { describe, expect, it } from "vitest";
import { parsePsbt } from "../src/psbt.js";
import { readRpcPsbtCorpus } from "./rpc-psbt-corpus.js";

// Exact upstream fixture of Bitcoin Core v32.1:
// https://github.com/bitcoin/bitcoin/blob/f0de87f040621468b956f01f526a43a010310501/test/functional/data/rpc_psbt.json
const FIXTURE_SHA256 = "ec2ad6233093ac84389af075157a60c6f341f9a760f3f8a63039034a19937075";
const corpus = readRpcPsbtCorpus(new URL("./upstream/bitcoin-core-rpc-psbt.json", import.meta.url));

describe("Bitcoin Core rpc_psbt.json conformance", () => {
  it("reads the pinned fixture byte for byte", () => {
    expect(corpus.sha256).toBe(FIXTURE_SHA256);
    expect([corpus.accepted.length, corpus.refused.length]).toEqual([67, 86]);
  });

  it.each(corpus.accepted)("decodes official %s", (_label, value) => {
    expect(() => parsePsbt(value, "bitcoin")).not.toThrow();
  });

  it.each(corpus.refused)("refuses official %s", (_label, value) => {
    expect(() => parsePsbt(value, "bitcoin")).toThrow();
  });
});
