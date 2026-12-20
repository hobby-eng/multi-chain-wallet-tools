import { expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { typedCandidates } from "../../../apps/discovery-scanner/src/typed-candidates.ts";
import { createRecoveryExport } from "../../../apps/discovery-scanner/src/export.ts";
import { distinctViewerBatchInputs } from "../../../apps/activity-viewer/src/batch.ts";
import { decodeDescriptor } from "../../../apps/psbt-inspector/src/descriptor.ts";
import { buildCustomMiniscriptPolicy } from "../../../apps/psbt-inspector/src/custom-miniscript.ts";
import { IntegerInput } from "../../../packages/crypto-core/src/validation.ts";
import { parseCosignerKey } from "../../../packages/coin-protocols/src/coins/multisig-wallet.ts";
import { hederaLookupOf } from "@ckd/coins/hedera/account.js";
import { allTokensService } from "@ckd/public-data-providers/tokens/token-networks.js";
import { sealedNotes } from "../../../apps/key-derivation/src/ui/recovery-mhfe-status.ts";

const read = (p) => readFileSync(p, "utf8");
const fixtures = read("apps/psbt-inspector/tests/descriptor-normalized-forms.test.ts");
const [a, b] = fixtures.match(/xpub\w+/g);
const key = fixtures.match(/"([0-9a-f]{66})"/)[1];
const checks = (p) => Object.fromEntries(p.compiledOutput.rows.map((r) => [r.label, r.value]));
it("single keeps one companion on a leading newline, CRLF and wrapped input", () => {
  const route = (s) =>
    typedCandidates({ singleMnemonic: s, singlePassphrase: "mock" }, "single").map(
      (x) => x.passphrase === "mock",
    );
  expect(route("alpha beta")).toEqual([true]);
  for (const s of ["\nalpha beta", "\r\nalpha beta", "alpha\nbeta"])
    expect.soft(route(s)).toEqual([true]);
});
it("batch preserves physical line pairing", () => {
  const rows = typedCandidates(
    { batchMnemonics: "\none\ntwo", batchPassphrases: "\nsecond\nthird" },
    "batch",
  );
  expect(rows.map((x) => x.passphrase)).toEqual(["second", "third"]);
});
it("CSV retains both relative and descriptor paths", () => {
  const fields = [
    { label: "Relative derivation path", value: "<account xpub>/0/7" },
    { label: "Descriptor derivation path", value: "m/44h/5h/0h/0/7" },
  ];
  const finding = { id: "1", title: "row", subtitle: "", fields };
  const result = {
    inputId: "row",
    coinId: "dash",
    coinLabel: "Dash",
    network: "mainnet",
    label: "Test",
    overview: [],
    warnings: [],
    sections: [
      {
        id: "core",
        title: "Core",
        state: "complete",
        scanned: 1,
        metrics: [],
        findings: [finding],
      },
    ],
  };
  for (const format of ["json", "csv"]) {
    const file = createRecoveryExport([result], format);
    expect(file.text.includes(fields[0].value)).toBe(true);
    expect(file.text.includes(fields[1].value)).toBe(true);
  }
});
it("Viewer distinguishes case-sensitive labels but counts a hex hash only once", () => {
  const x = "ab".repeat(32);
  expect(distinctViewerBatchInputs(x + "\n" + x)).toHaveLength(1);
  expect(distinctViewerBatchInputs(x + "\n" + x.toUpperCase())).toHaveLength(1);
});
it("typed integer fields admit exact whole values only", () => {
  expect(IntegerInput.parse("2.0", "Account", 0, 10)).toBe(2);
  expect(() => IntegerInput.parse("1.0000000000000000001", "Account", 0, 10)).toThrow();
});
it("a cosigner origin step stays in range", () => {
  const run = (i) =>
    parseCosignerKey("[d34db33f/" + i + "]" + a, { private: 0x0488ade4, public: 0x0488b21e }).origin
      .path;
  expect(run(2147483647)).toBe("2147483647");
  expect(() => run(2147483648)).toThrow();
});
it("a bare OP_TRUE is not a witness program", () => {
  const r = checks(decodeDescriptor("raw(51)"));
  expect(r.scriptPubKey).toBe("51");
  expect(r["Witness version"]).toBe("Not applicable");
});
it("witness v2 metadata follows the actual program", () => {
  const r = checks(decodeDescriptor("addr(bc1zknwt9mhqpd7hrjrvpqz57zjqkg90zp0f)"));
  expect(r.scriptPubKey.slice(0, 2)).toBe("52");
  expect(r["Witness version"]).toBe("2");
});
it("multisig explanation preserves each derivation step", () => {
  const d = decodeDescriptor("wsh(sortedmulti(2," + a + "/*," + b + "/0/0/*))", {
    wildcardIndex: 1,
  });
  expect(checks(d)["Checksummed descriptor"].endsWith("#87lt25es")).toBe(true);
  expect(d.spendingPaths.join(" ")).toContain("/0/0/*");
});
it("the Taproot example includes key rows for both branches", () => {
  const s = read("apps/psbt-inspector/tests/psbt.test.ts")
    .split("summarizes a ranged Taproot")[1]
    .split(String.fromCharCode(96))[1]
    .replaceAll("$" + "{xpub}", a);
  const d = decodeDescriptor(s, { wildcardIndex: 1 });
  expect(d.spendingPaths).toHaveLength(3);
  console.log(
    "tree",
    d.policyTree.length,
    "keys",
    d.rows.filter((r) => r.label.includes("master fingerprint")).length,
  );
  expect(d.rows.filter((r) => r.label.includes("master fingerprint")).length).toBeGreaterThan(1);
});
it("a generated policy rejects wrong digest sizes and round-trips valid ones", () => {
  let good = 0,
    bad = 0,
    unreadable = 0;
  for (const mode of ["p2wsh", "tapscript"])
    for (const fn of ["sha256", "hash256", "ripemd160", "hash160"]) {
      const n = fn.endsWith("256") ? 32 : 20;
      for (const width of [n - 1, n, n + 1]) {
        const input =
          "and_v(v:pk(" +
          (mode === "p2wsh" ? key : key.slice(2)) +
          ")," +
          fn +
          "(" +
          "11".repeat(width) +
          "))";
        let result;
        try {
          result = buildCustomMiniscriptPolicy(input, mode, "mainnet");
        } catch (error) {
          if (width === n) throw error;
          continue;
        }
        if (width === n) {
          expect(decodeDescriptor(result.descriptor)).toBeDefined();
          good++;
        } else if (result.address) {
          bad++;
          try {
            decodeDescriptor(result.descriptor);
          } catch {
            unreadable++;
          }
        }
      }
    }
  console.log({ good, bad, unreadable });
  expect(good).toBe(8);
  expect(bad).toBe(0);
});
it("completed MHFE guidance distinguishes the optional check", () => {
  const notes = sealedNotes({ keep: [], builtInCheck: false }, false);
  expect(notes.join(" ").includes("so recovery shows it as not verified")).toBe(false);
});
it("one HTS transaction may move tokens in two accounts of one key", async () => {
  const alias = "0.0.302a300506032b6570032100" + "5a".repeat(32);
  const key = hederaLookupOf(alias).publicKey,
    time = "1700000100.000000000";
  const accounts = ["0.0.5000", "0.0.5001"].map((account) => ({
    account,
    deleted: false,
    balance: { balance: 100, timestamp: "1700000000.000000000", tokens: [] },
    created_timestamp: "1700000000.000000000",
    evm_address: null,
    key: { _type: "ED25519", key },
  }));
  const tx = {
    consensus_timestamp: time,
    result: "SUCCESS",
    token_transfers: accounts.map((x, i) => ({
      account: x.account,
      amount: i === 0 ? -300 : 300,
      token_id: "0.0.456858",
    })),
  };
  const links = { next: null };
  vi.stubGlobal("fetch", async (input) => {
    const u = String(input instanceof Request ? input.url : input);
    if (u.includes("/accounts?account.publickey=")) return Response.json({ accounts, links });
    for (const a of accounts)
      if (u.includes("/accounts/" + a.account + "?")) return Response.json(a);
    if (u.includes("/transactions?")) return Response.json({ transactions: [tx], links });
    throw Error("Unexpected mock input");
  });
  try {
    const result = await allTokensService().history(
      "usdc",
      "hedera",
      "mainnet",
      alias,
      new AbortController().signal,
    );
    console.log(
      "HTS",
      result.status,
      result.transactionCount,
      result.totalReceivedAtomic,
      result.totalSentAtomic,
    );
    expect(result.status).toBe("complete");
    expect(result.totalReceivedAtomic).toBe("300");
    expect(result.totalSentAtomic).toBe("300");
    expect(result.transactionCount).toBe(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
