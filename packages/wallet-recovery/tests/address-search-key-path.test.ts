// A search that finds a field of one of a row's keys (a masternode's owner key, an identity
// funding key, an identity key) reports that key's own path and role, never the row's shared
// prefix (AUD-040-FUN004). Every key and address is derived from the public BIP39 test phrase.
import { base58 } from "@scure/base";
import { describe, expect, it } from "vitest";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { getRuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";
import type { DerivedRow, NetworkName } from "@ckd/core/types.js";
import { findDerivedAddresses, type AddressSearchRequest } from "../src/address-search.js";

const SEED = mnemonicToSeed(`${"abandon ".repeat(11)}about`, "");
/** The range searched, indexes 2 to 4, and the index found in it: neither its first nor index 0. */
const START = 2;
const COUNT = 3;
const INDEX = 3;
const NETWORKS = ["mainnet", "testnet"] as const;
// Dash Core's DIP15 test IDs 00 01 … 1f and ff fe … e0 (platformkeys_tests.cpp).
const DASHPAY_TEXT = {
  ownIdentityId: base58.encode(Uint8Array.from({ length: 32 }, (_, index) => index)),
  contactIdentityId: base58.encode(Uint8Array.from({ length: 32 }, (_, index) => 0xff - index)),
};

function input(network: NetworkName, adapterId: string) {
  return {
    seed: SEED.slice(),
    network,
    account: 0,
    branch: 0,
    ...(adapterId === "dash-dashpay" ? { text: DASHPAY_TEXT } : {}),
  };
}

/** The row at INDEX as the results show it, derived on its own. */
async function rowAt(adapterId: string, network: NetworkName): Promise<DerivedRow> {
  const result = await getRuntimeCoinAdapter(adapterId).derive({
    ...input(network, adapterId),
    start: INDEX,
    count: 1,
  });
  const [row] = result.rows;
  if (row === undefined) throw new Error("No row was derived.");
  return row;
}

/** The value of the field `key` among `fields`. */
function valueOf(fields: readonly { key: string; value: string }[], key: string): string {
  const found = fields.find((field) => field.key === key);
  if (found === undefined) throw new Error(`No field ${key}.`);
  return found.value;
}

async function search(adapterId: string, network: NetworkName, request: AddressSearchRequest) {
  return await findDerivedAddresses(
    getRuntimeCoinAdapter(adapterId),
    input(network, adapterId),
    [request],
    START,
    COUNT,
  );
}

/**
 * Searches each group's field `<group key><field>` of the row at INDEX, as the page does, and gives
 * what the search reports next to the group's own Advanced path and title.
 */
async function groupFindings(
  adapterId: string,
  network: NetworkName,
  field: string,
  fieldKeys?: readonly string[],
) {
  const row = await rowAt(adapterId, network);
  const findings = [];
  for (const group of row.groups ?? []) {
    const fields = [...group.basic, ...group.advanced];
    const address = valueOf(fields, `${group.key}${field}`);
    const request = { id: group.key, address, ...(fieldKeys === undefined ? {} : { fieldKeys }) };
    findings.push({
      reported: await search(adapterId, network, request),
      expected: [
        {
          id: group.key,
          index: INDEX,
          address,
          path: valueOf(fields, `${group.key}Path`),
          role: group.title,
        },
      ],
    });
  }
  return findings;
}

describe("the path of a found key", () => {
  it.each(NETWORKS)(
    "reports a masternode owner or voting key's own DIP9 path and role, %s",
    async (network) => {
      const fieldKeys = getRuntimeCoinAdapter("dash-masternode").fieldRoles.addresses;
      const row = await rowAt("dash-masternode", network);
      const findings = [];
      for (const role of ["owner", "voting"]) {
        const group = row.groups?.find(({ key }) => key === role);
        const address = valueOf(group?.basic ?? [], `${role}Address`);
        const [found] = await search("dash-masternode", network, {
          id: role,
          address,
          fieldKeys,
        });
        expect(found).toEqual({
          id: role,
          index: INDEX,
          address,
          path: valueOf(group?.advanced ?? [], `${role}Path`),
          role: group?.title,
        });
        findings.push(found?.path);
      }
      // DIP9: m/9'/coin_type'/3'/feature'/index, owner feature 2' and voting 1'.
      const coin = network === "mainnet" ? 5 : 1;
      expect(findings).toEqual([`m/9'/${coin}'/3'/2'/3`, `m/9'/${coin}'/3'/1'/3`]);
    },
  );

  it.each(NETWORKS)(
    "reports every identity funding key's own DIP13 path and role, both invitation keys included, %s",
    async (network) => {
      const findings = await groupFindings("dash-identity-funding", network, "Address");
      for (const { reported, expected } of findings) expect(reported).toEqual(expected);
      const coin = network === "mainnet" ? 5 : 1;
      // DIP13: m/9'/coin_type'/5'/funding_feature'/index, the bound top-up key after the identity
      // index 0', the DIP13-text invitation key with a hardened index.
      expect(findings.map(({ reported }) => reported[0]?.path)).toEqual(
        ["1'/3", "2'/3", "2'/0'/3", "3'/3", "3'/3'", "4'/3", "5'/3"].map(
          (tail) => `m/9'/${coin}'/5'/${tail}`,
        ),
      );
    },
  );

  it.each(NETWORKS)(
    "reports the identity key whose HASH160 is searched with its own DIP13 path, %s",
    async (network) => {
      const findings = await groupFindings("dash-identity", network, "PublicKeyHash", [
        "key0PublicKeyHash",
      ]);
      const [master] = findings;
      expect(master?.reported).toEqual(master?.expected);
      const coin = network === "mainnet" ? 5 : 1;
      expect(master?.reported[0]?.path).toBe(`m/9'/${coin}'/5'/0'/0'/3'/0'`);
    },
  );

  it.each(
    NETWORKS.flatMap((network) =>
      ["dash-platform", "dash-dashpay"].map((adapterId) => ({ network, adapterId })),
    ),
  )(
    "reports a row without groups at the row's own path: $adapterId, $network",
    async ({ network, adapterId }) => {
      const row = await rowAt(adapterId, network);
      const fields = [...row.basic, ...row.advanced];
      const address = valueOf(fields, "address");
      expect(await search(adapterId, network, { id: "payment", address })).toEqual([
        { id: "payment", index: INDEX, address, path: valueOf(fields, "path") },
      ]);
    },
  );
});
