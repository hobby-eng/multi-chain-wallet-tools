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

it("exports both Litecoin key orders and both account branches at the boundary", () => {
  const rows = [],
    accounts = Array.from(
      { length: 20 },
      (_, i) =>
        HDKey.fromMasterSeed(new Uint8Array(32).fill(i + 1), {
          private: 0x04358394,
          public: 0x043587cf,
        }).derive("m/48'/1'/7'/2'").publicExtendedKey,
    );
  for (const keyOrder of ["supplied", "bip67"])
    for (let n = 15; n <= 20; n++) {
      const p = { chain: "litecoin", network: "regtest", wrapper: "p2wsh", required: 2, keyOrder };
      const c = buildConcreteMultisigWallet({ ...p, publicKeys: pubs.slice(0, n) });
      const r = buildRangedWallet({
        ...p,
        accountXpubs: accounts.slice(0, n),
        branches: [0, 1],
        startIndex: 7,
        endIndex: 7,
      });
      rows.push(
        { tag: keyOrder + "-" + n + "-fixed", json: c.importJson, address: c.address },
        {
          tag: keyOrder + "-" + n + "-HD",
          json: r.importJson,
          addresses: r.rows.map((x) => x.address),
        },
      );
    }
  expect(rows).toHaveLength(24);
  writeFileSync(new URL("./boundary-litecoin.json", import.meta.url), JSON.stringify(rows));
});
