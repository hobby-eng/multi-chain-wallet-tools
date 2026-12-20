import { describe, expect, it, vi } from "vitest";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { bytesToHex, encodeP2pkh, hash160 } from "../../../../../packages/crypto-core/src/crypto.ts";
import { signCompactP2pkhMessage } from "../../../../../packages/crypto-core/src/compact-message.ts";
import { BlockfrostReader } from "../../../../../packages/public-data-providers/src/cardano/blockfrost.ts";
import { ProviderKey } from "../../../../../packages/public-data-providers/src/cardano/provider-key.ts";
import { ADDRESS, TEST_KEY } from "../../../../../test/support/blockfrost-fixture.js";
import { queryCoreAddress } from "../../../../../packages/dash-network/src/public-address.ts";
import { TransferTotals } from "../../../../../packages/public-data-providers/src/tokens/history/transfer-totals.ts";
import { Slip39 } from "../../../../../packages/recovery-backup/src/slip39.ts";
import { analyzeInputSigning } from "../../../../../apps/psbt-inspector/src/signing-commitments.ts";
import { parsePsbt } from "../../../../../apps/psbt-inspector/src/psbt.ts";
import { buildPolicy } from "../../../../../apps/psbt-inspector/src/policy.ts";
import { decodeDescriptor } from "../../../../../apps/psbt-inspector/src/descriptor.ts";
import { buildCustomMiniscriptPolicy } from "../../../../../apps/psbt-inspector/src/custom-miniscript.ts";
import { InspectorNetworkChoice } from "../../../../../apps/psbt-inspector/src/network-choice.ts";
import { verifyBitcoinSignedMessage } from "../../../../../apps/psbt-inspector/src/bitcoin-message-verifier.ts";
import { runDashIdentityActivity } from "../../../../../apps/activity-viewer/src/dash-identity-activity.ts";

const CORE = "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5";
const key = new ProviderKey(TEST_KEY);
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
const publicKey = (n) => secp256k1.getPublicKey(new Uint8Array(32).fill(n), true);
const hexKey = (n) => bytesToHex(publicKey(n));
const u32 = (value) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
};
const field = (type, value) => Buffer.concat([Buffer.from([1, type, value.length]), value]);
const map = (fields) => Buffer.concat([...fields, Buffer.from([0])]);
const noUtxo = () => {
  const psbt = Buffer.concat([
    Buffer.from("70736274ff", "hex"),
    map([
      field(0xfb, u32(2)),
      field(0x02, u32(2)),
      field(0x04, Buffer.from([1])),
      field(0x05, Buffer.from([1])),
    ]),
    map([field(0x0e, Buffer.alloc(32)), field(0x0f, u32(0)), field(0x03, u32(1))]),
    map([field(0x03, Buffer.alloc(8)), field(0x04, Buffer.from([0x51]))]),
  ]);
  return parsePsbt(psbt.toString("base64"), "bitcoin");
};

describe("AUD-036 production defect probes", () => {
  it("rejects a JSON proxy 404 instead of returning an unseen Cardano account", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json({ status_code: 404, error: "Not Found", message: "Route GET:/missing not found" }, 404),
      ),
    );
    await expect(new BlockfrostReader().addressSummary(ADDRESS.ledgerReceive, key)).rejects.toThrow();
    vi.unstubAllGlobals();
  });

  it("rejects negative Core balance and totals", async () => {
    const fetcher = async (input) => {
      const path = new URL(input).pathname;
      if (path === "/status") return json({ status: "ok" });
      if (path === "/blocks") {
        return json({ resultSet: [{ height: 2_531_735, timestamp: "2026-09-01T19:54:32.000Z" }] });
      }
      if (path === `/address/${CORE}`) {
        return json({ address: CORE, balance: "-1", received: "-1000", sent: "-200", txCount: -1 });
      }
      throw new Error(`Unexpected ${path}`);
    };
    await expect(queryCoreAddress(CORE, "mainnet", 20, undefined, fetcher)).rejects.toThrow();
  });

  it("rejects an overlapping token event instead of doubling its amount", () => {
    const totals = new TransferTotals({
      id: "0x11",
      idLabel: "contract",
      name: "Synthetic",
      symbol: "SYN",
      decimals: 0,
    });
    const event = { transaction: "0x01", time: "2026-01-01T00:00:00.000Z", received: 1n, sent: 0n };
    totals.add(event);
    expect(() => totals.add(event)).toThrow();
  });

  it("rejects conflicting SLIP-39 shares with one member index", () => {
    const make = (fill) => {
      let counter = 0;
      return Slip39.create(new Uint8Array(16).fill(fill), {
        groupThreshold: 1,
        groups: [{ memberThreshold: 2, memberCount: 3 }],
        iterationExponent: 0,
        randomBytes: (length) => Uint8Array.from({ length }, () => ++counter & 0xff),
      })[0];
    };
    const first = make(1);
    const conflicting = make(2);
    expect(() => Slip39.recover([first[0], conflicting[0], first[1]])).toThrow();
  });

  it("does not mark commitments known when no UTXO establishes the protocol", () => {
    const analysis = analyzeInputSigning(noUtxo(), 0);
    expect(analysis.sighash.currentInput).not.toBe("Committed");
    expect(analysis.sighash.otherInputs).not.toBe("Committed");
  });

  it("keeps a staged policy's address and descriptor on one script", () => {
    const policy = buildPolicy({
      chain: "bitcoin",
      network: "mainnet",
      required: 1,
      publicKeys: [hexKey(1)],
      keyOrder: "supplied",
      lockKind: "relative-blocks",
      lockValue: 100,
      bitcoinWrapper: "p2wsh",
      mode: "staged-recovery",
      recoveryPublicKey: hexKey(2),
      recoveryPublicKeys: [hexKey(2)],
      recoveryRequired: 1,
      secondLockKind: "relative-blocks",
      secondLockValue: 200,
      emergencyPublicKeys: [hexKey(3)],
      emergencyRequired: 1,
      stagedDescriptorKeys: {
        primary: hexKey(4),
        recovery: hexKey(3),
        emergency: hexKey(2),
      },
    });
    const decoded = decodeDescriptor(policy.descriptor, { network: "mainnet" });
    expect(
      decoded.compiledOutput?.rows.find(({ label }) => label === "scriptPubKey")?.value,
    ).toBe(bytesToHex(policy.scriptPubKey));
  });

  it("rejects unknown custom context and network instead of selecting another mode", () => {
    expect(() => buildCustomMiniscriptPolicy("older(1)", "not-a-context", "mainnet")).toThrow();
    expect(() => InspectorNetworkChoice.cliFlag("not-a-network")).toThrow();
  });

  it("derives the recovered address from the recovered key, not the claimed address", async () => {
    const ownAddress = encodeP2pkh(hash160(publicKey(1)), 0);
    const signature = signCompactP2pkhMessage(
      new Uint8Array(32).fill(1),
      ownAddress,
      "synthetic audit message",
      "bitcoin",
      "mainnet",
    );
    const otherAddress = encodeP2pkh(hash160(publicKey(2)), 0);
    const result = await verifyBitcoinSignedMessage(otherAddress, "synthetic audit message", signature.signature, "mainnet");
    expect(result.valid).toBe(false);
    expect(result.recoveredAddress).toBe(encodeP2pkh(hash160(publicKey(1)), 0));
  });

  it("does not publish a successful late Identity history after cancellation", async () => {
    const controller = new AbortController();
    let finish;
    let markStarted;
    const started = new Promise((resolve) => {
      markStarted = resolve;
    });
    const pending = new Promise((resolve) => {
      finish = resolve;
    });
    class Source {
      async connect() {}
      async query() {
        return { identities: [{ identifier: "synthetic-identity" }], requests: 1, proofs: [] };
      }
    }
    const view = {
      historyLimitInput: { value: "20" },
      setStatus() {},
      setDiagnosticDetail() {},
      addRemoteDuration() {},
      setRequestCount() {},
      renderIdentity() {},
      setDiagnosticSource() {},
      setDiagnosticProof() {},
      setDiagnosticRemoteTime() {},
      finishDiagnostics() {},
    };
    const operation = runDashIdentityActivity(
      {
        view,
        IdentitySource: Source,
        normalizeInput: () => ({ label: "synthetic" }),
        queryHistory: () => {
          markStarted();
          return pending;
        },
        checkCancellation: () => {
          if (controller.signal.aborted) throw new DOMException("Cancelled", "AbortError");
        },
      },
      "mainnet",
      "synthetic-identity",
      controller.signal,
    );
    await started;
    controller.abort();
    finish({ indexedHeight: 1, requests: 1 });
    await expect(operation).rejects.toMatchObject({ name: "AbortError" });
  });
});
