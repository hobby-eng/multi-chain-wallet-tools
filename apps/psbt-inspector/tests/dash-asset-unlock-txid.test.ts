import { describe, expect, it } from "vitest";
import { hexToBytes } from "@ckd/core/crypto.js";
import { parsePsbt } from "../src/psbt.js";
import { parsedTransactionId, readTransaction } from "../src/transaction.js";

// A synthetic Platform withdrawal: version 3, type 9 (asset unlock), no inputs, one P2PKH output of
// 1.5 DASH and a version 2 payload (index 7, fee 1000, requestedHeight 2,300,000, quorumHash 0x11…,
// quorumSig 0x22…). test/oracles/inspector_coins_oracle.py reproduces these literals from Dash Core
// v24.0.6's rule (primitives/transaction.cpp, ComputeStableUnlockHash): the txid of a payload
// version 2 or later is the double SHA-256 of the serialization with its last 132 bytes zeroed.
const PAYLOAD_TAIL = "11".repeat(32) + "22".repeat(96);
const UNLOCK =
  "0300090000" +
  "0180d1f00800000000" +
  "1976a914000102030405060708090a0b0c0d0e0f1011121388ac" +
  "00000000" +
  "9102" +
  "0700000000000000" +
  "e8030000" +
  "60182300" +
  PAYLOAD_TAIL;
const STABLE_TXID = "96e54ce684d2b991483d0f47e61d3d5013fc938a5168bcde6b1c4e8f60f13318";
const INSTANCE_HASH = "80fd5486f536231a08c0bf4fb3638098be23b99b3021549959709c9dbb3c3bc1";
/** A Dash PSBT v0 spending output 0 of the withdrawal, its prevout named by the stable txid. */
const PSBT_STABLE =
  "cHNidP8BAFUCAAAAARgz8WCPThxr3rxoUYqT/BNQPR3mRw89SJG50oTmTOWWAAAAAAD/////AXCq8AgAAAAAGXapFAABAgMEBQYHCAkKCwwNDg8QERITiKwAAAAAAAEAvgMACQAAAYDR8AgAAAAAGXapFAABAgMEBQYHCAkKCwwNDg8QERITiKwAAAAAkQIHAAAAAAAAAOgDAABgGCMAEREREREREREREREREREREREREREREREREREREREREREiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIAAA==";
/** The same PSBT with its prevout named by the hash of the full bytes, which Dash Core refuses. */
const PSBT_INSTANCE =
  "cHNidP8BAFUCAAAAAcE7PLudnHBZmVQhMJu5I76YgGOzT7/ACBojNvWGVP2AAAAAAAD/////AXCq8AgAAAAAGXapFAABAgMEBQYHCAkKCwwNDg8QERITiKwAAAAAAAEAvgMACQAAAYDR8AgAAAAAGXapFAABAgMEBQYHCAkKCwwNDg8QERITiKwAAAAAkQIHAAAAAAAAAOgDAABgGCMAEREREREREREREREREREREREREREREREREREREREREREiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIAAA==";

function unlock(hex: string) {
  return readTransaction(hexToBytes(hex), "dash");
}

describe("the txid of a Dash asset unlock", () => {
  it("leaves out the quorum signing info from payload version 2", () => {
    expect(parsedTransactionId(unlock(UNLOCK))).toBe(STABLE_TXID);
  });

  it("is the same for a re-signed instance of one withdrawal", () => {
    const resigned = UNLOCK.slice(0, -PAYLOAD_TAIL.length - 8) + "61182300" + "33".repeat(128);
    expect(parsedTransactionId(unlock(resigned))).toBe(STABLE_TXID);
  });

  it("covers every byte for payload version 1, as before version 2", () => {
    const version1 = UNLOCK.replace("91020700", "91010700");
    const id = parsedTransactionId(unlock(version1));
    const resigned = version1.slice(0, -PAYLOAD_TAIL.length - 8) + "61182300" + PAYLOAD_TAIL;
    expect(parsedTransactionId(unlock(resigned))).not.toBe(id);
  });

  it("binds a PSBT's prevout as Dash Core does", () => {
    const parsed = parsePsbt(PSBT_STABLE, "dash");
    expect(parsed.inputUtxos[0]?.previousTransaction?.dashType).toBe(9);
    expect(() => parsePsbt(PSBT_INSTANCE, "dash")).toThrow(
      "Non-witness UTXO transaction ID does not match the referenced input.",
    );
  });

  it("is not the hash of the full bytes, which Dash Core calls the instance hash", () => {
    expect(STABLE_TXID).not.toBe(INSTANCE_HASH);
  });
});
