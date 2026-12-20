import { expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { HDKey } from "@scure/bip32";
import * as btc from "@scure/btc-signer";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { encodeP2pkh, hash160 } from "@ckd/core/crypto.js";
import { signCompactP2pkhMessage } from "@ckd/core/compact-message.js";
import { signCompactMessage, p2pkhCompactParameters } from "@ckd/core/compact-message-internal.js";
import { buildRangedWallet } from "../../../apps/psbt-inspector/src/multisig-wallet.ts";
import { parsePsbt } from "../../../apps/psbt-inspector/src/psbt.ts";
import { readRpcPsbtCorpus } from "../../../apps/psbt-inspector/tests/rpc-psbt-corpus.ts";
import {
  buildMultisigWallet,
  parseCosignerKey,
} from "../../../packages/coin-protocols/src/coins/multisig-wallet.ts";
import * as B from "../../../packages/coin-protocols/src/coins/bitcoin/multisig-wallet.ts";
import { DASH_P2SH_MULTISIG } from "../../../packages/coin-protocols/src/coins/dash/multisig-wallet.ts";
import { buildCustomMiniscriptPolicy } from "../../../apps/psbt-inspector/src/custom-miniscript.ts";
const thresholds = [
  [1, 2],
  [2, 3],
  [3, 5],
  [3, 3],
];
const keys = Array.from({ length: 5 }, (_, i) => {
  const k = new Uint8Array(32);
  k[31] = i + 1;
  return k;
});
const pubs = keys.map((k) => secp256k1.getPublicKey(k, true));
const hex = (b) => Buffer.from(b).toString("hex");
const encode = (tx, v = 0) => Buffer.from(tx.toPSBT(v)).toString("base64");
function spend(chain, wrapper, m, n) {
  const ms = btc.p2ms(m, pubs.slice(0, n));
  const payment =
    wrapper === "legacy"
      ? btc.p2sh(ms)
      : wrapper === "nested"
        ? btc.p2sh(btc.p2wsh(ms))
        : btc.p2wsh(ms);
  const tx = new btc.Transaction();
  for (let i = 0; i < 2; i++) {
    const prev = new btc.Transaction();
    const utxo = { amount: 100000n, script: payment.script };
    prev.addOutput(utxo);
    prev.addInput({ txid: "11".repeat(32), index: i, finalScriptSig: Uint8Array.of(81) });
    tx.addInput({
      txid: prev.id,
      index: 0,
      nonWitnessUtxo: prev.toBytes(true, false),
      ...(payment.redeemScript ? { redeemScript: payment.redeemScript } : {}),
      ...(payment.witnessScript ? { witnessScript: payment.witnessScript, witnessUtxo: utxo } : {}),
    });
  }
  tx.addOutput({ script: btc.p2pkh(pubs[0]).script, amount: 120000n });
  tx.addOutput({ script: payment.script, amount: 79000n });
  const combined = tx.clone(),
    parts = [];
  for (const k of keys.slice(n - m, n).reverse()) {
    const p = tx.clone();
    expect(p.sign(k)).toBe(2);
    parts.push(encode(p));
    combined.combine(p);
  }
  for (const v of [0, 2]) {
    const data = encode(combined, v);
    if (v === 2 && chain !== "bitcoin") {
      expect(() => parsePsbt(data, chain)).toThrow();
      continue;
    }
    const out = parsePsbt(data, chain);
    expect([out.version, out.fee, out.outputs.length, out.inputs.length]).toEqual([v, 1000n, 2, 2]);
    for (const row of out.inputVerification)
      expect(row.find((x) => x.relationship === "Cryptographic signatures").status).toBe(
        "not-verified",
      );
  }
  const v2 = encode(combined, 2);
  combined.finalize();
  return { wrapper, m, n, unsigned: encode(tx), parts, v2, hex: hex(combined.extract()) };
}
function policies() {
  const list = [];
  for (const kind of ["p2wsh", "tapscript"])
    for (const fn of ["sha256", "hash256", "ripemd160", "hash160"]) {
      const n = fn.endsWith("256") ? 32 : 20;
      for (const shift of [-1, 0, 1]) {
        const policy =
          "and_v(v:pk(" +
          hex(pubs[0]).slice(kind === "p2wsh" ? 0 : 2) +
          ")," +
          fn +
          "(" +
          "11".repeat(n + shift) +
          "))";
        const { descriptor, address } = buildCustomMiniscriptPolicy(policy, kind, "mainnet");
        list.push({ descriptor, address, shift, fn, kind });
      }
    }
  return list;
}
for (const [chain, coin, prefix] of [
  ["bitcoin", 0, 0],
  ["litecoin", 2, 48],
  ["dash", 5, 76],
]) {
  it(
    chain + " reference material",
    () => {
      const corpus = readRpcPsbtCorpus(
        "apps/psbt-inspector/tests/upstream/" + chain + "-core-rpc-psbt.json",
      );
      const message = "Public interoperability sample π",
        address = encodeP2pkh(hash160(pubs[0]), prefix);
      const { signature } =
        chain === "litecoin"
          ? signCompactMessage(
              keys[0],
              address,
              message,
              p2pkhCompactParameters("Litecoin Signed Message:\n", prefix, "Litecoin"),
            )
          : signCompactP2pkhMessage(keys[0], address, message, chain, "mainnet");
      const material = {
        message,
        address,
        signature,
        sha256: corpus.sha256,
        accepted: corpus.accepted.map((x) => x[1]),
        refused: corpus.refused.map((x) => x[1]),
        policies: chain === "bitcoin" ? policies() : [],
        wallets: [],
        spends: [],
      };
      for (const [m, n] of thresholds)
        for (const mode of chain === "dash" ? ["legacy"] : ["legacy", "nested", "native"])
          material.spends.push(spend(chain, mode, m, n));
      for (const account of [0, 7]) {
        const all = keys.map(
          (_, i) =>
            HDKey.fromMasterSeed(new Uint8Array(32).fill(i + 1)).derive(
              "m/48'/" + coin + "'/" + account + "'/2'",
            ).publicExtendedKey,
        );
        for (const [m, n] of thresholds)
          for (const keyOrder of ["supplied", "bip67"]) {
            const accountXpubs = all.slice(0, n);
            const schemes =
              chain === "bitcoin"
                ? {
                    p2sh: B.BITCOIN_P2SH_MULTISIG,
                    p2wsh: B.BITCOIN_P2WSH_MULTISIG,
                    nested: B.BITCOIN_P2SH_P2WSH_MULTISIG,
                    tap: B.BITCOIN_P2TR_MULTI_A_MULTISIG,
                    ...(m === n && keyOrder === "bip67"
                      ? { musig: B.BITCOIN_P2TR_MUSIG2_MULTISIG }
                      : {}),
                  }
                : chain === "dash"
                  ? { p2sh: DASH_P2SH_MULTISIG }
                  : { p2sh: null, p2wsh: null };
            for (const [wrapper, scheme] of Object.entries(schemes)) {
              const ranged = ["p2sh", "p2wsh"].includes(wrapper)
                ? buildRangedWallet({
                    chain,
                    network: "mainnet",
                    required: m,
                    keyOrder,
                    wrapper,
                    accountXpubs,
                    branches: [0, 1],
                    startIndex: 0,
                    endIndex: 1,
                  })
                : null;
              for (const branch of [0, 1]) {
                const rows = ranged?.rows.filter((x) => x.branch === branch);
                const record = { wrapper, branch, account, m, n, keyOrder };
                if (rows)
                  material.wallets.push({
                    ...record,
                    source: "Inspector",
                    descriptor: ranged.descriptors.find((x) => x.branch === branch).descriptor,
                    addresses: rows.map((x) => x.address),
                    pubs: rows.map((x) => x.publicKeys),
                  });
                if (!scheme) continue;
                const cosigners = accountXpubs.map((x, i) => ({
                  label: "Signer " + i,
                  ...parseCosignerKey(x, scheme.versions("mainnet")),
                }));
                const result = buildMultisigWallet({
                  scheme,
                  network: "mainnet",
                  required: m,
                  order: keyOrder === "bip67" ? "sorted" : "entered",
                  branch,
                  start: 0,
                  count: 2,
                  cosigners,
                });
                const addresses = result.rows.map((x) => x.basic[0].value);
                if (rows) expect(addresses).toEqual(rows.map((x) => x.address));
                material.wallets.push({
                  ...record,
                  source: "Deriver",
                  descriptor: result.basicSummary.find((x) => x.key === "descriptor").value,
                  addresses,
                });
              }
            }
          }
      }
      console.log(chain, material.wallets.length, material.spends.length);
      writeFileSync(new URL("./" + chain + ".json", import.meta.url), JSON.stringify(material));
    },
    120000,
  );
}
