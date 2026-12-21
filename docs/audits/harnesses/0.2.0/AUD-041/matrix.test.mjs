import { it, expect } from "vitest";
import { writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { HDKey } from "@scure/bip32";
import { buildPolicy, policyHex } from "../../../apps/psbt-inspector/src/policy.ts";
import {
  buildConcreteMultisigWallet,
  buildRangedWallet,
} from "../../../apps/psbt-inspector/src/multisig-wallet.ts";
import { InspectorNetworkProfile } from "../../../apps/psbt-inspector/src/network-profile.ts";
const hex = (b) => Buffer.from(b).toString("hex");
const pubs = Array.from({ length: 20 }, (_, i) =>
  hex(secp256k1.getPublicKey(Buffer.from((i + 1).toString(16).padStart(64, "0"), "hex"))),
);
const hash = createHash("sha256").update(Buffer.alloc(32, 42)).digest("hex");
const modes = [
  "locked-multisig",
  "delayed-recovery",
  "delayed-recovery-multisig",
  "backup-committee",
  "escalating-recovery",
  "decaying-multisig",
  "expanding-multisig",
  "staged-recovery",
  "htlc",
];
const profiles = {
  bitcoin: ["p2sh", "p2wsh", "p2tr"],
  dash: ["p2sh"],
  litecoin: ["p2sh", "p2wsh"],
  "bitcoin-cash": ["p2sh"],
  dogecoin: ["p2sh"],
};
for (const [chain, wrappers] of Object.entries(profiles))
  it("constructs policies for " + chain, () => {
    const network = ["bitcoin", "litecoin"].includes(chain) ? "regtest" : "testnet";
    const net = new InspectorNetworkProfile(chain, network);
    const list = [],
      imports = [],
      failures = [];
    function emit(req, tag) {
      try {
        const p = buildPolicy(req),
          h = policyHex(p);
        expect(hex(net.addressScript(p.address))).toBe(h.scriptPubKey);
        list.push({
          tag,
          req,
          ...h,
          address: p.address,
          descriptor: p.descriptor,
          mini: p.miniscript,
          requirement: p.spendingRequirement,
          expression: p.policyExpression,
        });
      } catch (e) {
        failures.push([tag, e.message.slice(0, 133)]);
      }
    }
    for (const w of wrappers) {
      const common = {
        chain,
        network,
        required: 2,
        publicKeys: pubs.slice(0, 3),
        keyOrder: "bip67",
        bitcoinWrapper: w,
        lockKind: "none",
        lockValue: 0,
      };
      const limit = w === "p2sh" ? 15 : 20;
      for (const [m, n] of [
        [1, 1],
        [1, 2],
        [2, 3],
        [3, 3],
        [3, 5],
        ...(w === "p2wsh"
          ? [
              [2, 16],
              [2, 17],
              [2, 18],
              [2, 19],
              [2, 20],
            ]
          : []),
        [limit, limit],
      ]) {
        const r = { ...common, publicKeys: pubs.slice(0, n), required: m };
        emit(r, w + "-" + m + "of" + n);
        if (w !== "p2tr" && chain !== "dogecoin") {
          const concrete = buildConcreteMultisigWallet({ ...r, wrapper: w });
          imports.push({
            tag: w + "-" + m + "of" + n,
            command: concrete.importText,
            json: concrete.importJson,
            address: concrete.address,
            descriptor: concrete.descriptor,
          });
          expect(concrete.address).toBe(list.at(-1).address);
          expect(concrete.scriptPubKey).toBe(list.at(-1).scriptPubKey);
        }
      }
      if (w === "p2sh")
        expect(() => buildPolicy({ ...common, publicKeys: pubs.slice(0, 16) })).toThrow();
      for (const mode of modes) {
        const staged = mode === "staged-recovery",
          single = staged || mode === "delayed-recovery";
        const r = {
          ...common,
          mode,
          required: staged ? 1 : 2,
          publicKeys: pubs.slice(0, staged ? 1 : 3),
          recoveryPublicKeys: pubs.slice(3, single ? 4 : 5),
          recoveryRequired: 1,
          emergencyPublicKeys: [pubs[5]],
          emergencyRequired: 1,
          lockKind: "height",
          lockValue: 25,
          secondLockKind: "height",
          secondLockValue: 40,
          hashKind: "sha256",
          hashDigest: hash,
        };
        emit(r, w + "-" + mode);
      }
      if (chain !== "dogecoin")
        for (const [lockKind, lockValue] of [
          ["relative-blocks", 2],
          ["time", 1500000000],
          ["relative-time", 513],
        ])
          emit({ ...common, lockKind, lockValue }, w + "-" + lockKind);
      if (chain === "bitcoin" && w !== "p2sh") {
        const key = w === "p2tr" ? pubs[0].slice(2) : pubs[0];
        for (const [tag, customMiniscript] of [
          ["single", "pk(" + key + ")"],
          ["hash", "and_v(v:pk(" + key + "),sha256(" + hash + "))"],
        ])
          emit(
            {
              ...common,
              mode: "custom-miniscript",
              customContext: w === "p2tr" ? "tapscript" : "p2wsh",
              customMiniscript,
            },
            w + "-custom-" + tag,
          );
      }
      if (w === "p2tr") emit({ ...common, required: 3, bitcoinWrapper: "p2tr-musig2" }, "musig2");
      if (w !== "p2tr" && chain !== "dogecoin") {
        const accounts = Array.from(
          { length: 3 },
          (_, i) =>
            HDKey.fromMasterSeed(new Uint8Array(32).fill(i + 1), {
              private: 0x04358394,
              public: 0x043587cf,
            }).derive("m/48'/1'/7'/2'").publicExtendedKey,
        );
        const r = buildRangedWallet({
          chain,
          network,
          required: 2,
          keyOrder: "bip67",
          wrapper: w,
          accountXpubs: accounts,
          branches: [0, 1],
          startIndex: 7,
          endIndex: 7,
        });
        imports.push({
          tag: w + "-ranged",
          command: r.importText,
          json: r.importJson,
          addresses: r.rows.map((x) => x.address),
        });
        for (const row of r.rows) {
          const req = { ...common, publicKeys: row.publicKeys };
          emit(req, w + "-hd-" + row.branch);
          expect(list.at(-1).address).toBe(row.address);
          list.at(-1).accountXpubs = accounts;
        }
      }
    }
    writeFileSync(
      new URL("./imports-" + chain + ".json", import.meta.url),
      JSON.stringify(imports),
    );
    writeFileSync(new URL("./policies-" + chain + ".json", import.meta.url), JSON.stringify(list));
    console.log(chain, "policy rows", list.length, JSON.stringify(failures));
    expect(failures).toEqual([]);
  });
