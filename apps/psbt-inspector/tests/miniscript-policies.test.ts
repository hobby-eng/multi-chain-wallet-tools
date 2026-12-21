// Script and Miniscript in the Inspector: decoding, the opcodes Miniscript emits, custom policies,
// hashlocks and staged recovery, and the path cards of a descriptor.
import { buildCustomMiniscriptPolicy } from "../src/custom-miniscript.js";
import { describe, expect, it } from "vitest";
import { HDKey } from "@scure/bip32";
import { bytesToHex, secp256k1 } from "@ckd/core/crypto.js";
import { decodeDescriptor } from "../src/descriptor.js";
import { materializeDescriptorKey } from "@ckd/core/descriptor-key.js";
import { compilePolicyMiniscript, scriptFromMiniscriptAsm } from "../src/miniscript-engine.js";
import { buildCustomMiniscriptPolicy as buildDashDisabledCustomPolicy } from "../src/custom-miniscript-disabled.js";
import { buildPolicy, policyHex } from "../src/policy.js";
import { calculatePhrasePreimage } from "../src/preimage.js";
import { pairName } from "../src/psbt.js";
import { decodeScript } from "../src/script.js";
import { BIP390_XPUBS, DASH_CORE_BIP67_VECTORS } from "./psbt-fixtures.js";
describe("Script and Miniscript policies", () => {
  it("distinguishes decoder validation failures and non-standard valid Script", () => {
    const key = "03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd";
    expect(() => decodeDescriptor(`wsh(pk(${key}))#aaaaaaaa`)).toThrow(
      /Invalid descriptor checksum/u,
    );
    expect(() => decodeDescriptor(`wsh(pk(02${"ff".repeat(32)}))`)).toThrow(/Invalid public key/u);
    expect(() => decodeDescriptor("wsh(pk(xpub123))")).toThrow(/Invalid xpub/u);
    expect(() => decodeDescriptor(`wsh(and_v(pk(${key}),1))`)).toThrow(/Invalid Miniscript type/u);
    expect(() => decodeDescriptor(`wsh(vv:pk(${key}))`)).toThrow(/Invalid wrapper combination/u);
    expect(() => decodeDescriptor(`wsh(unknown_fragment(${key}))`)).toThrow(
      /Unsupported top-level Miniscript/u,
    );
    expect(() => decodeDescriptor("wsh(older(0))")).toThrow(/Invalid timelock/u);
    expect(() => decodeDescriptor("raw(abc)")).toThrow(/odd-length hex/u);
    expect(() => decodeDescriptor("raw(asdf)")).toThrow(/Malformed Script hex/u);
    expect(() => decodeScript("abc", "bitcoin", "mainnet", "spending")).toThrow(/odd-length hex/u);
    expect(() => decodeScript("4c", "bitcoin", "mainnet", "spending")).toThrow(/Malformed Script/u);
    const unknown = decodeScript("ff", "bitcoin", "mainnet", "script-pubkey");
    expect(unknown.classification).toBe("Non-standard / unrecognized");
    // Bitcoin Core's decodescript names 0xff OP_INVALIDOPCODE.
    expect(unknown.operations[0]?.name).toBe("OP_INVALIDOPCODE");
    expect(decodeScript("fe", "bitcoin", "mainnet", "script-pubkey").operations[0]?.name).toBe(
      "OP_UNKNOWN_0xfe",
    );
  });

  it("serializes the alternate-stack and boolean-normalization opcodes emitted by Miniscript wrappers", () => {
    expect(bytesToHex(scriptFromMiniscriptAsm("OP_TOALTSTACK OP_FROMALTSTACK OP_0NOTEQUAL"))).toBe(
      "6b6c92",
    );
    const decoded = decodeScript("6b6c92", "bitcoin", "mainnet", "spending");
    expect(decoded.operations.map(({ name }) => name)).toEqual([
      "OP_TOALTSTACK",
      "OP_FROMALTSTACK",
      "OP_0NOTEQUAL",
    ]);
    expect(decoded.operations.every(({ meaning }) => !meaning.includes("unknown"))).toBe(true);
  });

  it("explains constants and wrapper identities in a Miniscript descriptor", () => {
    const key = bytesToHex(
      secp256k1.getPublicKey(
        Uint8Array.from({ length: 32 }, (_, index) => (index === 31 ? 1 : 0)),
        true,
      ),
    );
    const descriptor = decodeDescriptor(`wsh(or_i(0,jn:pk(${key})))`);
    expect(descriptor.spendingPaths[0]).toContain("an impossible branch");
    expect(descriptor.rows).toContainEqual({
      label: "Wrapper j:",
      value: expect.stringContaining("non-empty"),
    });
    expect(descriptor.rows).toContainEqual({
      label: "Wrapper n:",
      value: expect.stringContaining("canonical true or false"),
    });
  });

  it("compiles every opcode family used by the documented Miniscript semantics", () => {
    const keys = [1, 2, 3].map((value) => {
      const secret = new Uint8Array(32);
      secret[31] = value;
      return bytesToHex(secp256k1.getPublicKey(secret, true));
    });
    const [key, secondKey, thirdKey] = keys as [string, string, string];
    const fragments = [
      "0",
      "1",
      `pk_k(${key})`,
      `pk_h(${key})`,
      `pk(${key})`,
      `pkh(${key})`,
      "older(144)",
      "after(500000)",
      `sha256(${"00".repeat(32)})`,
      `hash256(${"00".repeat(32)})`,
      `ripemd160(${"00".repeat(20)})`,
      `hash160(${"00".repeat(20)})`,
      `a:pk(${key})`,
      `j:pk(${key})`,
      `n:pk(${key})`,
      `l:pk(${key})`,
      `u:pk(${key})`,
      `s:pk(${key})`,
      `c:pk_k(${key})`,
      `t:v:pk(${key})`,
      "d:v:older(144)",
      `v:pk(${key})`,
      `andor(pk(${key}),pk(${secondKey}),pk(${thirdKey}))`,
      `and_v(v:pk(${key}),pk(${secondKey}))`,
      `and_b(pk(${key}),s:pk(${secondKey}))`,
      `and_n(pk(${key}),pk(${secondKey}))`,
      `or_b(pk(${key}),s:pk(${secondKey}))`,
      `or_c(pk(${key}),v:pk(${secondKey}))`,
      `or_d(pk(${key}),pk(${secondKey}))`,
      `or_i(pk(${key}),pk(${secondKey}))`,
      `thresh(2,pk(${key}),s:pk(${secondKey}),s:pk(${thirdKey}))`,
      `multi(2,${key},${secondKey},${thirdKey})`,
    ];
    for (const fragment of fragments) expect(() => compilePolicyMiniscript(fragment)).not.toThrow();
  });

  it("builds custom Bitcoin P2WSH and Tapscript policies through pinned libraries", () => {
    const compressed = [1, 2].map((value) => {
      const secret = new Uint8Array(32);
      secret[31] = value;
      return bytesToHex(secp256k1.getPublicKey(secret, true));
    });
    const p2wsh = buildPolicy({
      chain: "bitcoin",
      network: "testnet",
      required: 1,
      publicKeys: [],
      lockKind: "none",
      lockValue: 0,
      bitcoinWrapper: "p2wsh",
      mode: "custom-miniscript",
      customContext: "p2wsh",
      customMiniscript: `and_v(v:pk(${compressed[0]}),or_i(pk(${compressed[1]}),older(144)))`,
    });
    expect(p2wsh.address).toMatch(/^tb1q/u);
    expect(p2wsh.descriptor).toContain("wsh(and_v(");

    const tapscriptRequest = {
      chain: "bitcoin",
      network: "testnet",
      required: 1,
      publicKeys: [],
      lockKind: "none",
      lockValue: 0,
      bitcoinWrapper: "p2tr",
      mode: "custom-miniscript",
      customContext: "tapscript",
      customMiniscript: `multi_a(2,${compressed[0]!.slice(2)},${compressed[1]!.slice(2)})`,
    } as const;
    const tapscript = buildPolicy(tapscriptRequest);
    // A wrapper that names another output than the context is refused (AUD-037-API007).
    for (const bitcoinWrapper of ["p2wsh", "p2sh", "p2tr-musig2"] as const)
      expect(() => buildPolicy({ ...tapscriptRequest, bitcoinWrapper })).toThrow(/disagree/u);
    for (const bitcoinWrapper of ["p2tr", "p2sh"] as const)
      expect(() =>
        buildPolicy({
          ...tapscriptRequest,
          bitcoinWrapper,
          customContext: "p2wsh",
          customMiniscript: `multi(1,${compressed[0]})`,
        }),
      ).toThrow(/disagree/u);
    expect(tapscript.address).toMatch(/^tb1p/u);
    expect(tapscript.descriptor).toContain("tr(");
    expect(tapscript.miniscriptAsm).toContain("OP_CHECKSIGADD");
    expect(() => compilePolicyMiniscript(`multi_a(1,${compressed[0]!.slice(2)})`)).toThrow(
      /invalid/iu,
    );
    expect(() => compilePolicyMiniscript(`multi(1,${compressed[0]})`, { tapscript: true })).toThrow(
      /invalid/iu,
    );
    expect(() => buildDashDisabledCustomPolicy("", "p2wsh", "mainnet")).toThrow(
      "Custom Bitcoin P2WSH and Tapscript Miniscript construction is not included in this build.",
    );
  });

  it("derives an exact 32-byte phrase preimage and commitments with Noble hashes", () => {
    const calculated = calculatePhrasePreimage("hello");
    expect(calculated.rawUtf8Hex).toBe("68656c6c6f");
    expect(calculated.preimageHex).toBe(
      "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
    );
    expect(calculated.commitments.sha256).toBe(
      "9595c9df90075148eb06860365df33584b75bff782a510c6cd4883a419833d50",
    );
    expect(calculated.normalization).toContain("5 bytes");
    expect(() => calculatePhrasePreimage("")).toThrow(/Enter a phrase/u);
  });

  it("decodes HTLC-like hashlock and timelocked fallback paths", () => {
    const descriptor = decodeDescriptor(
      `wsh(andor(pk(${DASH_CORE_BIP67_VECTORS[0].keys[0]}),sha256(9595c9df90075148eb06860365df33584b75bff782a510c6cd4883a419833d50),and_v(v:pk(${DASH_CORE_BIP67_VECTORS[0].keys[1]}),older(144))))`,
    );
    expect(descriptor.summary).toContain("1 preimage/hashlock condition");
    expect(descriptor.pathCards).toHaveLength(2);
    expect(descriptor.pathCards[0]?.preimages?.[0]).toContain("32-byte preimage");
    expect(descriptor.pathCards[0]?.locks).toHaveLength(0);
    expect(descriptor.pathCards[1]?.preimages).toHaveLength(0);
    expect(descriptor.pathCards[1]?.locks).toContain("relative 144 = 144 blocks");
    expect(descriptor.rows).toContainEqual({
      label: "HTLC-like structure",
      value:
        "One branch spends with a 32-byte hash preimage; an alternative branch spends after a timelock. Required signatures are listed separately for each path.",
    });
    expect(() => decodeDescriptor(`wsh(sha256(00))`)).toThrow(/exactly 32 digest bytes/u);
  });

  it("builds an HTLC-like policy through the Miniscript compiler", () => {
    const policy = buildPolicy({
      chain: "bitcoin",
      network: "testnet",
      required: 1,
      publicKeys: [DASH_CORE_BIP67_VECTORS[0].keys[0]],
      keyOrder: "supplied",
      lockKind: "relative-blocks",
      lockValue: 144,
      bitcoinWrapper: "p2wsh",
      mode: "htlc",
      recoveryPublicKeys: [DASH_CORE_BIP67_VECTORS[0].keys[1]],
      recoveryRequired: 1,
      hashKind: "sha256",
      hashDigest: "9595c9df90075148eb06860365df33584b75bff782a510c6cd4883a419833d50",
    });
    expect(policy.miniscript).toBe(
      `andor(pk(${DASH_CORE_BIP67_VECTORS[0].keys[0]}),sha256(9595c9df90075148eb06860365df33584b75bff782a510c6cd4883a419833d50),and_v(v:older(144),pk(${DASH_CORE_BIP67_VECTORS[0].keys[1]})))`,
    );
    expect(policy.descriptor).toMatch(/^wsh\(andor\(/u);
    expect(policy.spendingRequirement).toContain("exact 32-byte sha256 preimage");
    expect(policy.miniscriptAsm).toContain("OP_SHA256");
    expect(policyHex(policy).scriptPubKey).toMatch(/^0020[0-9a-f]{64}$/u);
  });

  it("builds the exact staged key-recovery shape through the Miniscript compiler", () => {
    const keys = [1, 2, 3].map((value) => {
      const secret = new Uint8Array(32);
      secret[31] = value;
      return bytesToHex(secp256k1.getPublicKey(secret, true));
    });
    const policy = buildPolicy({
      chain: "bitcoin",
      network: "mainnet",
      required: 1,
      publicKeys: [keys[0]!],
      keyOrder: "supplied",
      lockKind: "relative-blocks",
      lockValue: 12_960,
      bitcoinWrapper: "p2wsh",
      mode: "staged-recovery",
      recoveryPublicKeys: [keys[1]!],
      secondLockKind: "relative-blocks",
      secondLockValue: 52_560,
      emergencyPublicKeys: [keys[2]!],
    });
    expect(policy.miniscript).toBe(
      `or_d(pk(${keys[0]}),or_i(and_v(v:pkh(${keys[1]}),older(12960)),and_v(v:pkh(${keys[2]}),older(52560))))`,
    );
    expect(policy.descriptor).toMatch(/^wsh\(or_d\(/u);
    expect(policy.miniscriptAsm).toContain("OP_CHECKSEQUENCEVERIFY");
    expect(policy.spendingRequirement).toContain("second recovery key");
  });

  it("normalizes escaped underscores and wildcards in staged ranged descriptors", () => {
    const descriptor = decodeDescriptor(
      `wsh(or\\_d(pk([deadbeef/48'/0'/0'/2']${BIP390_XPUBS[0]}/<0;1>/\\*),or\\_i(and\\_v(v:pkh([cafebabe/48'/0'/1'/2']${BIP390_XPUBS[1]}/<0;1>/\\*),older(12960)),and\\_v(v:pkh([01020304/48'/0'/2'/2']${BIP390_XPUBS[0]}/<0;1>/\\*),older(52560)))))`,
    );
    expect(descriptor.ranged).toBe(true);
    expect(descriptor.pathCards).toHaveLength(3);
    expect(descriptor.pathCards.map(({ availability }) => availability)).toEqual([
      "Immediate",
      "After relative 12960 = 12960 blocks",
      "After relative 52560 = 52560 blocks",
    ]);
  });

  it("keeps Dash descriptor inspection on legacy Script and rejects Bitcoin-only wrappers", () => {
    const key = DASH_CORE_BIP67_VECTORS[0].keys[0];
    const legacy = decodeDescriptor(
      `sh(and_v(v:pk(${key}),sha256(9595c9df90075148eb06860365df33584b75bff782a510c6cd4883a419833d50)))`,
      { chain: "dash" },
    );
    expect(legacy.classification).toBe("sh output descriptor");
    expect(legacy.rows).toContainEqual({
      label: "Hashlock 1",
      value:
        "SHA-256 digest 9595c9df90075148eb06860365df33584b75bff782a510c6cd4883a419833d50 · spending requires the exact 32-byte preimage",
    });
    expect(() => decodeDescriptor(`wsh(pk(${key}))`, { chain: "dash" })).toThrow(
      /SegWit, Taproot, and MuSig2 are unavailable/u,
    );
    expect(() => decodeDescriptor(`tr(${key})`, { chain: "dash" })).toThrow(
      /SegWit, Taproot, and MuSig2 are unavailable/u,
    );
    expect(pairName("input", 0x1an, "dash")).toBe("Unknown / passthrough Dash field · type 0x1a");
  });

  it("derives staged ranged descriptor keys with Scure BIP32 and preserves the ranged export", () => {
    const primaryExpression = `[deadbeef/48'/0'/0'/2']${BIP390_XPUBS[0]}/<0;1>/*`;
    const recoveryExpression = `[cafebabe/48'/0'/1'/2']${BIP390_XPUBS[1]}/<0;1>/*`;
    const emergencyExpression = `[01020304/48'/0'/2'/2']${HDKey.fromMasterSeed(new Uint8Array(32).fill(9)).publicExtendedKey}/<0;1>/*`;
    const derived = [primaryExpression, recoveryExpression, emergencyExpression].map((key) =>
      materializeDescriptorKey(key, "mainnet", 1, 2),
    );
    expect(derived.slice(0, 2)).toEqual([
      "02cc9fd211dc0a1c8bb7a106ff831be0e253bc992f21d08fb8a6fd43fae51b9b89",
      "03071306d15f4e0df2b9aeaf96a3c857f2de28d6b49ccdc8f8012789fa8f74439b",
    ]);
    expect(derived[2]).not.toBe(derived[0]);
    const policy = buildPolicy({
      chain: "bitcoin",
      network: "mainnet",
      required: 1,
      publicKeys: [derived[0]!],
      keyOrder: "supplied",
      lockKind: "relative-blocks",
      lockValue: 144,
      bitcoinWrapper: "p2wsh",
      mode: "staged-recovery",
      recoveryPublicKeys: [derived[1]!],
      secondLockKind: "relative-blocks",
      secondLockValue: 288,
      emergencyPublicKeys: [derived[2]!],
      stagedDescriptorKeys: {
        primary: primaryExpression,
        recovery: recoveryExpression,
        emergency: emergencyExpression,
        multipathChoice: 1,
        wildcardIndex: 2,
      },
    });
    expect(policy.descriptor).toContain(`${BIP390_XPUBS[0]}/<0;1>/*`);
    expect(policy.descriptor).toMatch(/^wsh\(or_d\(.+\)#[a-z0-9]{8}$/u);
    expect(policyHex(policy).scriptPubKey).toMatch(/^0020[0-9a-f]{64}$/u);
  });

  it("keeps andor path cards from dropping the required condition branch", () => {
    const descriptor = decodeDescriptor(
      "wsh(andor(pk([aaaaaaaa/48h/0h/0h/2h]xpub6ERApfZwUNrhLCkDtcHTcxd75RbzS1ed54G1LkBUHQVHQKqhMkhgbmJbZRkrgZw4koxb5JaHWkY4ALHY2grBGRjaDMzQLcgJvLJuZZvRcEL/0/*),pk([bbbbbbbb/48h/0h/0h/2h]xpub6ERApfZwUNrhLCkDtcHTcxd75RbzS1ed54G1LkBUHQVHQKqhMkhgbmJbZRkrgZw4koxb5JaHWkY4ALHY2grBGRjaDMzQLcgJvLJuZZvRcEL/0/*),pk([cccccccc/48h/0h/0h/2h]xpub6ERApfZwUNrhLCkDtcHTcxd75RbzS1ed54G1LkBUHQVHQKqhMkhgbmJbZRkrgZw4koxb5JaHWkY4ALHY2grBGRjaDMzQLcgJvLJuZZvRcEL/0/*)))",
    );
    expect(descriptor.pathCards).toHaveLength(2);
    expect(descriptor.pathCards[0]?.requirement).toContain("fingerprint aaaaaaaa");
    expect(descriptor.pathCards[0]?.requirement).toContain("fingerprint bbbbbbbb");
    expect(descriptor.pathCards[1]?.requirement).toContain("fingerprint cccccccc");
  });

  it("keeps nested delayed alternatives separate in descriptor path cards", () => {
    const descriptor = decodeDescriptor(
      "wsh(or_d(pk([aaaaaaaa/48h/0h/0h/2h]xpub6ERApfZwUNrhLCkDtcHTcxd75RbzS1ed54G1LkBUHQVHQKqhMkhgbmJbZRkrgZw4koxb5JaHWkY4ALHY2grBGRjaDMzQLcgJvLJuZZvRcEL/0/*),or_i(and_v(v:pk([bbbbbbbb/48h/0h/0h/2h]xpub6ERApfZwUNrhLCkDtcHTcxd75RbzS1ed54G1LkBUHQVHQKqhMkhgbmJbZRkrgZw4koxb5JaHWkY4ALHY2grBGRjaDMzQLcgJvLJuZZvRcEL/0/*),older(144)),and_v(v:pk([cccccccc/48h/0h/0h/2h]xpub6ERApfZwUNrhLCkDtcHTcxd75RbzS1ed54G1LkBUHQVHQKqhMkhgbmJbZRkrgZw4koxb5JaHWkY4ALHY2grBGRjaDMzQLcgJvLJuZZvRcEL/0/*),older(288)))))",
    );
    expect(descriptor.pathCards).toHaveLength(3);
    expect(descriptor.pathCards.map((card) => card.availability)).toEqual([
      "Immediate",
      "After relative 144 = 144 blocks",
      "After relative 288 = 288 blocks",
    ]);
  });

  it("limits descriptor path-card expansion for combinatorial policies", () => {
    const left = "pk(02ff12471208c14bd580709cb2358d98975247d8765f92bc25eab3b2763ed605f8)";
    const right = "pk(02fe6f0a5a297eb38c391581c4413e084773ea23954d93f7753db7dc0adc188b2f)";
    let expression = `or_i(${left},${right})`;
    for (let index = 0; index < 7; index += 1)
      expression = `and_v(v:${expression},or_i(${left},${right}))`;
    const descriptor = decodeDescriptor(`wsh(${expression})`);
    expect(descriptor.pathCards).toHaveLength(1);
    expect(descriptor.pathCards[0]?.availability).toBe("Too many alternatives to enumerate safely");
    expect(descriptor.policyTree.length).toBeGreaterThan(1);
  });
});

describe("Audit regressions: cryptographic context and output limits", () => {
  const generator = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
  it.each([generator, "ff".repeat(32)])(
    "rejects unsafe Tapscript multi_a key %s before emitting an address",
    (key) => {
      expect(() =>
        buildCustomMiniscriptPolicy(`multi_a(1,${key})`, "tapscript", "mainnet"),
      ).toThrow(/public key/iu);
    },
  );
  it("emits a 32-byte CHECKSIG key for a valid Tapscript", () => {
    expect(
      bytesToHex(
        buildCustomMiniscriptPolicy(`multi_a(1,${generator.slice(2)})`, "tapscript", "mainnet")
          .script,
      ),
    ).toBe(`20${generator.slice(2)}ac519c`);
  });
  it("does not offer P2SH for an oversized redeemScript", () => {
    expect(decodeScript("51".repeat(521), "dash", "mainnet", "spending").wrappers).toEqual([]);
  });
  it("rejects a timestamp entered as a block height", () => {
    expect(() =>
      buildPolicy({
        chain: "bitcoin",
        network: "mainnet",
        required: 1,
        publicKeys: [generator],
        lockKind: "height",
        lockValue: 500_000_000,
        bitcoinWrapper: "p2wsh",
      }),
    ).toThrow(/height/iu);
  });
});
