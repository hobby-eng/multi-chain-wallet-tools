import { expect, it } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import * as btc from "@scure/btc-signer";
import { init, txscript } from "btcutil-js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { parsePsbt } from "../../../apps/psbt-inspector/src/psbt.ts";
const encode = (tx, v = 0) => Buffer.from(tx.toPSBT(v)).toString("base64");
const keys = Array.from({ length: 5 }, (_, i) => {
  const k = new Uint8Array(32);
  k[31] = i + 1;
  return k;
});
const pubs = keys.map((k) => secp256k1.getPublicKey(k, true).slice(1));
function tap(m, n) {
  const pay = n === 1 ? btc.p2tr(pubs[0]) : btc.p2tr(undefined, btc.p2tr_ms(m, pubs.slice(0, n)));
  const tx = new btc.Transaction();
  for (const index of [0, 1]) {
    tx.addInput({
      txid: "22".repeat(32),
      index,
      witnessUtxo: { script: pay.script, amount: 100000n },
      tapInternalKey: pay.tapInternalKey,
      ...(n === 1 ? {} : { tapLeafScript: pay.tapLeafScript, tapMerkleRoot: pay.tapMerkleRoot }),
    });
  }
  tx.addOutput({ script: btc.p2tr(pubs[0]).script, amount: 120000n });
  tx.addOutput({ script: pay.script, amount: 79000n });
  const parts = [],
    mult = tx.clone();
  for (const k of keys.slice(n - m, n).reverse()) {
    const p = tx.clone();
    expect(p.sign(k, undefined, new Uint8Array(32))).toBe(2);
    parts.push(encode(p));
    mult.combine(p);
  }
  for (const v of [0, 2]) {
    const parsed = parsePsbt(encode(mult, v), "bitcoin");
    expect(parsed.fee).toBe(1000n);
    for (const r of parsed.inputVerification)
      expect(r.find((x) => x.relationship === "Cryptographic signatures").status).toBe(
        "not-verified",
      );
  }
  const v2 = encode(mult, 2);
  mult.finalize();
  return {
    m,
    n,
    unsigned: encode(tx),
    parts,
    v2,
    hex: Buffer.from(mult.extract()).toString("hex"),
  };
}
it("validates standard scripts with Go and rejects a changed output", async () => {
  await init(Uint8Array.from(readFileSync("node_modules/btcutil-js/dist/btcutil.wasm")).buffer);
  const taps = [
    [1, 1],
    [1, 2],
    [2, 3],
    [3, 5],
    [3, 3],
  ].map(([m, n]) => tap(m, n));
  const spends = JSON.parse(
    readFileSync(new URL("./bitcoin.json", import.meta.url), "utf8"),
  ).spends;
  let checked = 0;
  for (const spend of [...spends, ...taps]) {
    const tx = btc.Transaction.fromPSBT(Buffer.from(spend.unsigned, "base64"));
    const prevOuts = [0, 1].map((i) => {
      const input = tx.getInput(i);
      const utxo = input.witnessUtxo ?? input.nonWitnessUtxo.outputs[0];
      return { script: utxo.script, amount: Number(utxo.amount) };
    });
    const data = Uint8Array.from(Buffer.from(spend.hex, "hex"));
    const offset = Buffer.from(data).indexOf(Buffer.from("c0d4010000000000", "hex"));
    expect(offset).toBeGreaterThan(0);
    const changed = data.slice();
    changed[offset] ^= 1;
    for (const i of [0, 1]) {
      const result = await txscript.verifyScript(data, i, prevOuts);
      expect(result.valid, result.error).toBe(true);
      expect((await txscript.verifyScript(changed, i, prevOuts)).valid).toBe(false);
      checked++;
    }
  }
  console.log("Go pairs", checked);
  writeFileSync(new URL("./tap.json", import.meta.url), JSON.stringify(taps));
}, 60000);
