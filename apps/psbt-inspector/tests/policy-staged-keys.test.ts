import { describe, expect, it } from "vitest";
import { taprootNumsKey } from "@scure/btc-signer";
import { bytesToHex } from "@ckd/core/crypto.js";
import { materializeDescriptorKey } from "@ckd/core/descriptor-key.js";
import { buildPolicy } from "../src/policy.js";

// The master xpubs of BIP32 test vectors 1 and 3.
const X =
  "xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8";
const Y =
  "xpub661MyMwAqRbcEZVB4dScxMAdx6d4nFc9nvyvH3v4gJL378CSRZiYmhRoP7mBy6gSPSCYk6SzXPTf3ND1cZAceL7SfJ1Z3GC8vBgp2epUt13";

/**
 * The staged recovery of three descriptor keys over `wrapper`, built as the builder builds it: on
 * branch 0 at `index`, exporting the ranged descriptor.
 */
function staged(
  [primary, recovery, emergency]: readonly [string, string, string],
  wrapper: "p2wsh" | "p2tr" | "p2sh",
  index = 0,
) {
  const key = (expression: string): string =>
    materializeDescriptorKey(expression, "mainnet", 0, index);
  return buildPolicy({
    chain: "bitcoin",
    network: "mainnet",
    bitcoinWrapper: wrapper,
    mode: "staged-recovery",
    required: 1,
    publicKeys: [key(primary)],
    recoveryPublicKeys: [key(recovery)],
    emergencyPublicKeys: [key(emergency)],
    lockKind: "relative-blocks",
    lockValue: 144,
    secondLockKind: "relative-blocks",
    secondLockValue: 288,
    stagedDescriptorKeys: {
      primary,
      recovery,
      emergency,
      multipathChoice: 0,
      wildcardIndex: index,
    },
  });
}

describe("staged recovery refuses descriptor keys repeated on either branch (AUD-041-FUN001)", () => {
  it.each(["p2wsh", "p2tr"] as const)(
    "refuses %s keys that differ on branch 0 and give one key on branch 1",
    (wrapper) => {
      // Branch 0 derives X/0/i and X/1/i, distinct; branch 1 derives X/1/i twice.
      expect(() => staged([`${X}/<0;1>/*`, `${X}/1/*`, `${Y}/<0;1>/*`], wrapper)).toThrow(
        "Bitcoin Core refuses this Miniscript policy: on branch 1 the primary and first recovery descriptor keys give the same public key. Nothing was built.",
      );
      expect(() => staged([`${X}/<0;1>/*`, `${Y}/0/*`, `${X}/<2;1>/*`], wrapper, 7)).toThrow(
        "Bitcoin Core refuses this Miniscript policy: on branch 1 the primary and second recovery descriptor keys give the same public key. Nothing was built.",
      );
    },
  );

  it("refuses keys that give one key at the first index of the range, where the address uses another", () => {
    expect(() => staged([`${X}/0/*`, `${X}/0/0`, `${Y}/0/*`], "p2wsh", 5)).toThrow(
      "Bitcoin Core refuses this Miniscript policy: on branch 0 the primary and first recovery descriptor keys give the same public key. Nothing was built.",
    );
  });

  it.each(["p2wsh", "p2tr"] as const)(
    "exports the ranged %s descriptor when every branch keeps its keys apart",
    (wrapper) => {
      const keys = [`${X}/<0;1>/*`, `${X}/<2;3>/*`, `${Y}/<0;1>/*`] as const;
      const { descriptor } = staged(keys, wrapper);
      for (const expression of keys) expect(descriptor).toContain(expression);
    },
  );

  it("leaves P2SH alone, whose export is the raw() scriptPubKey without the keys", () => {
    const { descriptor } = staged([`${X}/<0;1>/*`, `${X}/1/*`, `${Y}/<0;1>/*`], "p2sh");
    expect(descriptor).toMatch(/^raw\(a914[0-9a-f]{40}87\)#/u);
  });
});

describe("the Taproot NUMS key of the policy builder", () => {
  it("is BIP341's H, the key Scure BTC Signer gives the custom Tapscript (deliberate copy)", () => {
    // BIP341's example NUMS point H, lift_x of the SHA-256 of the uncompressed generator.
    const bip341 = "50929b74c1a04954b78b4b6035e97a5e078a5a0f28ec96d547bfee9ace803ac0";
    expect(bytesToHex(taprootNumsKey())).toBe(bip341);
    const keys = [`${X}/<0;1>/*`, `${X}/<2;3>/*`, `${Y}/<0;1>/*`] as const;
    expect(staged(keys, "p2tr").descriptor.startsWith(`tr(${bip341},`)).toBe(true);
    const custom = buildPolicy({
      chain: "bitcoin",
      network: "mainnet",
      bitcoinWrapper: "p2tr",
      mode: "custom-miniscript",
      customContext: "tapscript",
      customMiniscript: `pk(${materializeDescriptorKey(X, "mainnet", 0, 0).slice(2)})`,
      required: 1,
      publicKeys: [],
      lockKind: "none",
      lockValue: 0,
    });
    expect(custom.descriptor.startsWith(`tr(${bip341},`)).toBe(true);
  });
});
