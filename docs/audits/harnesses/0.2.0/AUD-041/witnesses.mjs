// Sign only the public synthetic fixtures produced for this isolated regtest.
import * as b from "@scure/btc-signer";
import { signECDSA, tapTweak } from "@scure/btc-signer/utils.js";
import * as mu from "@scure/btc-signer/musig2.js";
import { schnorr, secp256k1 } from "@noble/curves/secp256k1.js";
import { satisfier } from "@bitcoinerlab/miniscript";
import { HDKey } from "@scure/bip32";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const asHex = (buf) => Buffer.from(buf).toString("hex");
const bytes = (h) => Uint8Array.from(Buffer.from(h, "hex"));
const scalar = (n) => bytes(n.toString(16).padStart(64, "0"));
const keys = new Map();
function add(k) {
  const p = asHex(secp256k1.getPublicKey(k));
  keys.set(p, k);
  keys.set(p.slice(2), k);
}
for (let i = 1; i <= 20; i++) add(scalar(i));
for (const branch of [0, 1])
  for (const i of [1, 2, 3])
    add(
      HDKey.fromMasterSeed(new Uint8Array(32).fill(i)).derive("m/48'/1'/7'/2'/" + branch + "/7")
        .privateKey,
    );
const sink = b.p2pkh(secp256k1.getPublicKey(scalar(20))).script;
const empty = new Uint8Array();
function musig(pubs, msg) {
  const ordered = mu.sortKeys(pubs.map(bytes));
  const joined = mu.keyAggExport(mu.keyAggregate(ordered));
  const tweak = scalar(tapTweak(joined, empty));
  const agg = mu.keyAggExport(mu.keyAggregate(ordered, [tweak], [true]));
  const nonces = ordered.map((p) => mu.nonceGen(p, keys.get(asHex(p)), agg, msg));
  const pub = nonces.map((n) => n.public);
  const session = new mu.Session(mu.nonceAggregate(pub), ordered, msg, [tweak], [true]);
  const parts = ordered.map((p, i) => session.sign(nonces[i].secret, keys.get(asHex(p))));
  parts.forEach((s, i) => assert(session.partialSigVerify(s, pub, i)));
  const combined = session.partialSigAgg(parts);
  assert(schnorr.verify(combined, msg, agg));
  return combined;
}
function choices(row) {
  if (row.tag === "musig2") return [{ asm: "<aggregate>" }];
  const tapscript = row.tag.startsWith("p2tr");
  // Legacy presets reuse keys in two alternatives. Enumerate each local branch separately.
  if (row.mini.startsWith("or_i(multi(") && /-(decaying|expanding)-multisig$/.test(row.tag)) {
    const [, left, right] = row.mini.match(/^or_i\((multi\([^)]+\)),(and_v\(.+\))\)$/);
    return [left, right].flatMap((m, i) =>
      satisfier(m).nonMalleableSats.map((s) => ({ ...s, asm: s.asm + " " + (1 - i) })),
    );
  }
  return satisfier(row.mini, { tapscript }).nonMalleableSats;
}
function spends(row) {
  const w = row.req.bitcoinWrapper;
  const script = bytes(row.redeemScript),
    out = bytes(row.scriptPubKey);
  const amount = BigInt(row.amount);
  const legacy = w === "p2sh",
    multi = w === "p2tr-musig2",
    tap = w === "p2tr" || multi;
  const txs = [];
  let ctrl;
  if (tap && !multi) {
    const pay = b.p2tr(undefined, { script }, b.NETWORK, true);
    assert.equal(asHex(pay.script), row.scriptPubKey);
    ctrl = b.TaprootControlBlock.encode(pay.tapLeafScript[0][0]);
  }
  for (const { asm, nSequence, nLockTime } of choices(row)) {
    const tx = new b.Transaction({ lockTime: nLockTime ?? 0 });
    tx.addInput({ txid: row.txid, index: row.index, sequence: nSequence ?? 0xfffffffe });
    tx.addOutput({ amount: amount - 100000n, script: sink });
    const raw = b.RawTx.decode(tx.unsignedTx);
    const msg = tap
      ? tx.preimageWitnessV1(0, [out], 0, [amount], -1, multi ? undefined : script)
      : legacy
        ? tx.preimageLegacy(0, script, 1)
        : tx.preimageWitnessV0(0, script, 1, amount);
    const data = asm.split(" ").map((token) => {
      if (token === "0") return empty;
      if (token === "1") return Uint8Array.of(1);
      if (token.startsWith("<sha256_preimage(")) return new Uint8Array(32).fill(42);
      if (token === "<aggregate>") return musig(row.req.publicKeys, msg);
      if (/^<[0-9a-f]+>$/.test(token)) return bytes(token.slice(1, -1));
      const k = keys.get(token.match(/^<sig\((.+)\)>$/)[1]);
      assert(k);
      return tap ? schnorr.sign(msg, k) : Uint8Array.of(...signECDSA(msg, k), 1);
    });
    if (legacy)
      raw.inputs[0].finalScriptSig = b.Script.encode([
        ...data.map((x) => (x.length === 1 ? 1 : x)),
        script,
      ]);
    else {
      raw.segwitFlag = true;
      raw.witnesses = [multi ? data : tap ? [...data, script, ctrl] : [...data, script]];
    }
    const hex = asHex(b.RawTx.encode(raw));
    txs.push({ hex, lock: nLockTime ?? nSequence ?? 0 });
  }
  assert(txs.length > 0);
  return { tag: row.tag, txs };
}
const input = JSON.parse(readFileSync(0, "utf8"));
console.log(JSON.stringify(input.map(spends)));
