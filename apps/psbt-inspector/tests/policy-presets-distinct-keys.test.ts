import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildPolicy } from "../src/policy.js";

// Miniscript for P2WSH and Tapscript refuses a key used twice, so a decaying or expanding policy is
// written with thresh() over each key once. Expected addresses are Bitcoin Core 32.1's
// deriveaddresses of the descriptors written out by hand in each case below.
const A = "03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd";
const B = "02fe6f0a5a297eb38c391581c4413e084773ea23954d93f7753db7dc0adc188b2f";
const C = "02ff12471208c14bd580709cb2358d98975247d8765f92bc25eab3b2763ed605f8";
const D = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
const BASE = {
  chain: "bitcoin",
  network: "mainnet",
  publicKeys: [A, B, C],
  keyOrder: "bip67",
  lockKind: "relative-blocks",
  lockValue: 144,
} as const;

describe("a decaying multisig over P2WSH or Taproot repeats no key", () => {
  it("turns 3-of-3 into 2-of-3 after 144 blocks with one lock in a thresh()", () => {
    const policy = buildPolicy({
      ...BASE,
      bitcoinWrapper: "p2wsh",
      mode: "decaying-multisig",
      required: 3,
      recoveryRequired: 2,
    });
    expect(policy.miniscript).toBe(`thresh(3,pk(${B}),s:pk(${C}),s:pk(${A}),sln:older(144))`);
    expect(policy.address).toBe("bc1qzwp3hgk9j0rl0mdwk229a3a0f369ytnuguuvt06x6qg27wxz08nq9ar46n");
  });

  it("counts one lock per signature the threshold drops", () => {
    const policy = buildPolicy({
      ...BASE,
      bitcoinWrapper: "p2wsh",
      mode: "decaying-multisig",
      required: 3,
      recoveryRequired: 1,
    });
    expect(policy.address).toBe("bc1qtdwv0s24dmrjj968x53euqr2paj5pqyqs2zg2sdu43trp82qvpaqy8dskv");
  });

  it("writes the same policy in a Taproot leaf with x-only keys", () => {
    const policy = buildPolicy({
      ...BASE,
      bitcoinWrapper: "p2tr",
      mode: "decaying-multisig",
      required: 3,
      recoveryRequired: 2,
    });
    expect(policy.address).toBe("bc1pd2357f9suhesf8w5ldfkj9p733ltxld6qfwdnjskkehnn0ygt3gq708zug");
  });
});

describe("an expanding multisig over P2WSH or Taproot repeats no key", () => {
  it("lets an extra key count toward the same threshold only after the lock", () => {
    const policy = buildPolicy({
      ...BASE,
      bitcoinWrapper: "p2wsh",
      mode: "expanding-multisig",
      required: 2,
      recoveryPublicKeys: [D],
      recoveryRequired: 2,
    });
    expect(policy.miniscript).toBe(
      `thresh(2,pk(${B}),s:pk(${C}),s:pk(${A}),anl:and_v(v:pk(${D}),older(144)))`,
    );
    expect(policy.address).toBe("bc1q2azeecdctmv5wdltvqvrqxux46drdn6ahe47rmd750uxrc8fgc2scpk5s9");
    const taproot = buildPolicy({
      ...BASE,
      bitcoinWrapper: "p2tr",
      mode: "expanding-multisig",
      required: 2,
      recoveryPublicKeys: [D],
      recoveryRequired: 2,
    });
    expect(taproot.address).toBe("bc1phjp857ay74v7gqdjck48ekh3ryf3tku9cru3devap2gfjkejxhnsgqj0vd");
  });

  it("refuses a later threshold above the immediate one, which thresh() cannot write", () => {
    expect(() =>
      buildPolicy({
        ...BASE,
        bitcoinWrapper: "p2wsh",
        mode: "expanding-multisig",
        required: 2,
        recoveryPublicKeys: [D],
        recoveryRequired: 3,
      }),
    ).toThrow(/at most the immediate threshold/u);
  });

  it("keeps the Legacy P2SH scripts of every coin as they are", () => {
    const policy = buildPolicy({
      ...BASE,
      chain: "dash",
      bitcoinWrapper: "p2sh",
      mode: "decaying-multisig",
      required: 3,
      recoveryRequired: 2,
    });
    expect(policy.miniscript).toMatch(/^or_i\(multi\(3,/u);
  });
});

describe("a decaying or expanding threshold is a whole count of signatures", () => {
  // A form field of type number lets "1.5" through; thresh() would count one stand-in and ask for
  // two signatures after the lock while the page said 1.5.
  for (const mode of ["decaying-multisig", "expanding-multisig"] as const)
    for (const wrapper of ["p2wsh", "p2tr", "p2sh"] as const)
      it(`refuses a later threshold of 1.5 or NaN in a ${mode} over ${wrapper}`, () => {
        for (const recoveryRequired of [1.5, Number.NaN, 0])
          expect(() =>
            buildPolicy({
              ...BASE,
              bitcoinWrapper: wrapper,
              mode,
              required: 2,
              recoveryRequired,
              ...(mode === "expanding-multisig" ? { recoveryPublicKeys: [D] } : {}),
            }),
          ).toThrow(/^(?:Decayed|Expanded) signatures must be a whole number from 1 to \d+\.$/u);
      });
});

describe("every later threshold of a preset is refused the same way", () => {
  const E = "02e493dbf1c10d80f3581e4904930b1404cc6c13900ee0758474fa94abe8c4cd13";
  const later = { ...BASE, bitcoinWrapper: "p2wsh", required: 2 } as const;

  it("ends a Miniscript refusal with one period", () => {
    expect(() =>
      buildPolicy({
        ...BASE,
        bitcoinWrapper: "p2wsh",
        mode: "custom-miniscript",
        customContext: "p2wsh",
        customMiniscript: `multi(3,${A},${B})`,
        required: 1,
      }),
    ).toThrow(/^Invalid Miniscript type: multi\(\) threshold must satisfy 1 <= threshold <= 2\.$/u);
  });

  it("asks a decaying multisig for 2 signatures or more before it lowers them", () => {
    expect(() => buildPolicy({ ...later, mode: "decaying-multisig", required: 1 })).toThrow(
      "Decaying multisig needs at least 2 required signatures, to lower after the lock.",
    );
  });

  it("names the committee whose threshold is out of range", () => {
    const committee = { ...later, recoveryPublicKeys: [D, E], recoveryRequired: 3 };
    expect(() => buildPolicy({ ...committee, mode: "backup-committee" })).toThrow(
      "Backup committee signatures must be a whole number from 1 to 2.",
    );
    expect(() => buildPolicy({ ...committee, mode: "delayed-recovery-multisig" })).toThrow(
      "Recovery signatures must be a whole number from 1 to 2.",
    );
    const escalating = {
      ...committee,
      mode: "escalating-recovery",
      recoveryRequired: 1,
      secondLockKind: "relative-blocks",
      secondLockValue: 1008,
      emergencyPublicKeys: [D],
    } as const;
    expect(() => buildPolicy({ ...escalating, emergencyRequired: 2 })).toThrow(
      "Emergency signatures must be a whole number from 1 to 1.",
    );
    expect(() => buildPolicy({ ...escalating, recoveryRequired: 2.5 })).toThrow(
      "Recovery signatures must be a whole number from 1 to 2.",
    );
  });
});

describe("the multisig reference describes the presets these tests build (AUD-039-DOC001)", () => {
  it("names the thresh() forms and no longer sends the two shapes to a custom policy", () => {
    const reference = readFileSync(
      new URL("../../../docs/reference/MULTISIG.md", import.meta.url),
      "utf8",
    );
    expect(reference).toContain("Decaying multisig is one `thresh()` of the keys");
    expect(reference).toContain("Expanding multisig is one `thresh()`");
    expect(reference).not.toMatch(/repeat keys by construction/u);
  });
});
