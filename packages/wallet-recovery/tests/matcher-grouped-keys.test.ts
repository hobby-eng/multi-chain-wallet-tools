// A Wallet Matcher match of one of the several keys of an index (a Dash identity funding key, an
// identity key) names that key by its role and path, reveals it alone in Basic mode, and names
// every other key of the index by its role and path in Advanced mode and in the export
// (AUD-040-UI002). Every key and address is derived from the public BIP39 test phrase.
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { ripemd160 } from "@noble/hashes/legacy.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { createBase58check, hex } from "@scure/base";
import { describe, expect, it } from "vitest";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { getCoinAdapter } from "@ckd/coins/registry.js";
import { createCoinRegistry } from "@ckd/coins/registry-base.js";
import { getRuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";
import type { DerivedRow, ResultField } from "@ckd/core/types.js";
import { findDerivedAddresses } from "../src/address-search.js";
import {
  WalletMatcherPlan,
  type MatcherFinding,
  type MatcherPlanInput,
  type MatcherWorker,
} from "../src/matcher-plan.js";
import { MatcherSecrets } from "../src/matcher-secrets.js";
import { detectMultiChainMatcherTargets } from "../src/matcher-targets-multichain.js";

const PHRASE = `${"abandon ".repeat(11)}about`;
/** The index found, inside the searched range 0 to 2 and not its first. */
const INDEX = 2;
const BASE58CHECK = createBase58check(sha256);
// Dash Core's mainnet prefixes (chainparams.cpp): P2PKH 76, secret key 204.
const DASH_P2PKH = 76;
const DASH_WIF = 204;

const SERVICES = {
  registry: createCoinRegistry(
    ["dash-core", "dash-identity-funding", "dash-identity"].map((id) => getCoinAdapter(id)),
  ),
  detectTargets: detectMultiChainMatcherTargets,
  mnemonicToSeed,
};

/** The worker's search and derivation on the Deriver's own rows, in this process. */
const DERIVING: MatcherWorker = {
  searchMany: (adapterId, base, requests, start, count) =>
    findDerivedAddresses(getRuntimeCoinAdapter(adapterId), base, requests, start, count),
  derive: async (adapterId, request) => await getRuntimeCoinAdapter(adapterId).derive(request),
  checkAddresses: async (_adapterId, addresses) => addresses.map(() => null),
};

function input(targets: string): MatcherPlanInput {
  return {
    source: { kind: "lists", phrases: PHRASE, passphrases: "" },
    targets,
    network: "mainnet",
    coin: "dash",
    allCoins: false,
    change: false,
    accountStart: 0,
    accountEnd: 0,
    indexStart: 0,
    indexCount: INDEX + 1,
  };
}

/** The row at INDEX of `adapterId`, derived on its own, as the Deriver's results show it. */
async function rowAt(adapterId: string): Promise<DerivedRow> {
  const result = await getRuntimeCoinAdapter(adapterId).derive({
    seed: mnemonicToSeed(PHRASE),
    network: "mainnet",
    account: 0,
    branch: 0,
    start: INDEX,
    count: 1,
  });
  const [row] = result.rows;
  if (row === undefined) throw new Error("No row was derived.");
  return row;
}

function valueOf(fields: readonly ResultField[], key: string): string {
  const found = fields.find((field) => field.key === key);
  if (found === undefined) throw new Error(`No field ${key}.`);
  return found.value;
}

/** The compressed public key of a Dash mainnet WIF, read without the Deriver's own code. */
function publicKeyOfWif(wif: string): Uint8Array {
  const payload = BASE58CHECK.decode(wif);
  expect([payload.length, payload[0], payload[33]]).toEqual([34, DASH_WIF, 1]);
  return secp256k1.getPublicKey(payload.subarray(1, 33), true);
}

const hash160 = (bytes: Uint8Array): Uint8Array => ripemd160(sha256(bytes));
const p2pkh = (publicKey: Uint8Array): string =>
  BASE58CHECK.encode(Uint8Array.of(DASH_P2PKH, ...hash160(publicKey)));

/** The one finding of `targets`, and the private values its reveal gives. */
async function revealed(targets: string) {
  using plan = new WalletMatcherPlan(input(targets), SERVICES);
  const outcome = await plan.search(
    DERIVING,
    () => true,
    () => undefined,
    async () => undefined,
  );
  if (outcome.kind !== "complete") throw new Error("The search stopped.");
  const secrets = await plan.privateValues(outcome.findings, DERIVING, () => true);
  if (secrets === undefined) throw new Error("The reveal stopped.");
  return { findings: outcome.findings, secrets };
}

/** The cells of an export, one array per line. */
const cells = (tsv: string): string[][] => tsv.split("\n").map((line) => line.split("\t"));

/** What a finding shows: its row of the public table and export. */
const shown = (finding: MatcherFinding | undefined) =>
  finding === undefined ? undefined : WalletMatcherPlan.row(finding);

describe("a Wallet Matcher match of one key of an index", () => {
  it("reveals each identity funding key alone in Basic, named by its role, and it spends the searched address", async () => {
    const row = await rowAt("dash-identity-funding");
    const groups = row.groups ?? [];
    expect(groups.map(({ key }) => key)).toContain("invitationHardened");
    for (const group of groups) {
      const fields = [...group.basic, ...group.advanced];
      const address = valueOf(fields, `${group.key}Address`);
      const path = valueOf(fields, `${group.key}Path`);
      const { findings, secrets } = await revealed(address);
      using owned = secrets;
      expect(findings.map(shown)).toEqual([
        [
          "1",
          `#1 · ${address}`,
          `Dash Platform identity funding keys · DIP13 · ${group.title}`,
          path,
        ],
      ]);
      const [basic, ...others] = owned.fields(0, "basic");
      expect(others).toEqual([]);
      expect(basic?.label).toBe(`${group.title} · Private key (Dash WIF)`);
      expect(p2pkh(publicKeyOfWif(basic?.value ?? ""))).toBe(address);
      // Copy and Save in Simple mode give what it shows: the matched key alone.
      expect(cells(owned.tsv("basic"))).toEqual([
        [...MatcherSecrets.COLUMNS, `${group.title} · Private key (Dash WIF)`],
        [...(findings.map(shown)[0] ?? []), basic?.value],
      ]);
    }
  });

  it("names every other key of the index by its role and path in Advanced mode and in the export, the matched key first", async () => {
    const row = await rowAt("dash-identity-funding");
    const groups = row.groups ?? [];
    const [registration, ...related] = groups;
    if (registration === undefined) throw new Error("No funding key.");
    const { secrets } = await revealed(valueOf(registration.basic, "registrationAddress"));
    using owned = secrets;
    const advanced = owned.fields(0, "advanced");
    // Each key: its path, its WIF and its raw hex, under its role; the matched key first.
    expect(advanced.map(({ label }) => label)).toEqual(
      [registration, ...related].flatMap(({ title }) => [
        `${title} · Path`,
        `${title} · Private key (Dash WIF)`,
        `${title} · Private key (raw 32-byte hex)`,
      ]),
    );
    for (const [place, group] of [registration, ...related].entries()) {
      const fields = [...group.basic, ...group.advanced];
      const [path, wif, raw] = advanced.slice(place * 3, place * 3 + 3);
      expect(path?.value).toBe(valueOf(fields, `${group.key}Path`));
      const publicKey = publicKeyOfWif(wif?.value ?? "");
      expect(p2pkh(publicKey)).toBe(valueOf(fields, `${group.key}Address`));
      // The raw hex is the same secret as the WIF.
      expect(raw?.value).toBe(hex.encode(BASE58CHECK.decode(wif?.value ?? "").subarray(1, 33)));
    }
    // Copy and Save in Advanced mode give every key, each column named by its key's role.
    const [header, values] = cells(owned.tsv("advanced"));
    expect(header).toEqual([...MatcherSecrets.COLUMNS, ...advanced.map(({ label }) => label)]);
    expect(new Set(header).size).toBe(header?.length);
    expect(values?.slice(4)).toEqual(advanced.map(({ value }) => value));
  });

  it("exports two matches of different roles under different, named columns", async () => {
    const row = await rowAt("dash-identity-funding");
    const address = (key: string) =>
      valueOf(row.groups?.find((group) => group.key === key)?.basic ?? [], `${key}Address`);
    const { findings, secrets } = await revealed(
      `${address("invitation")}\n${address("invitationHardened")}`,
    );
    using owned = secrets;
    expect(findings.map(({ path }) => path)).toEqual(["m/9'/5'/5'/3'/2", "m/9'/5'/5'/3'/2'"]);
    const [header = [], ...rows] = cells(owned.tsv("advanced"));
    expect(new Set(header).size).toBe(header.length);
    for (const [place, title] of [
      "Invitation funding · Dash mobile wallets, Dash Evo Tool, Platform wallet",
      "Invitation funding · DIP13 text, Dash Core v24",
    ].entries()) {
      const wif = rows[place]?.[header.indexOf(`${title} · Private key (Dash WIF)`)] ?? "";
      expect(p2pkh(publicKeyOfWif(wif))).toBe(findings[place]?.normalizedAddress);
      expect(owned.fields(place, "basic").map(({ label }) => label)).toEqual([
        `${title} · Private key (Dash WIF)`,
      ]);
    }
    // In Simple mode each match fills the column of its own key alone.
    const [simpleHeader = [], ...simpleRows] = cells(owned.tsv("basic"));
    expect(simpleHeader.slice(4)).toEqual([
      "Invitation funding · Dash mobile wallets, Dash Evo Tool, Platform wallet · Private key (Dash WIF)",
      "Invitation funding · DIP13 text, Dash Core v24 · Private key (Dash WIF)",
    ]);
    expect(simpleRows.map((row) => row.slice(4).map((cell) => cell !== ""))).toEqual([
      [true, false],
      [false, true],
    ]);
  });

  it("reveals the identity key whose HASH160 is searched alone, with its own path", async () => {
    const row = await rowAt("dash-identity");
    const hash = valueOf(row.groups?.[0]?.basic ?? [], "key0PublicKeyHash");
    const { findings, secrets } = await revealed(hash);
    using owned = secrets;
    expect(findings.map(({ path, role }) => [path, role])).toEqual([
      ["m/9'/5'/5'/0'/0'/2'/0'", "Key 0 · MASTER AUTHENTICATION"],
    ]);
    const [basic, ...others] = owned.fields(0, "basic");
    expect(others).toEqual([]);
    expect(basic?.label).toBe("Key 0 · MASTER AUTHENTICATION · Private key (Dash WIF)");
    expect(hex.encode(hash160(publicKeyOfWif(basic?.value ?? "")))).toBe(hash);
  });
});
