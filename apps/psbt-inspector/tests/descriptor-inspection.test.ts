// What the Inspector reads from a descriptor: its scripts and keys, rawtr() and MuSig2 forms, BIP-390
// aggregates, sp(), checksums, and its official vectors.
import { describe, expect, it } from "vitest";
import { decodeDescriptor, descriptorChecksum } from "../src/descriptor.js";
import { analyzeMusigDescriptor } from "../src/musig-descriptor.js";
import { BIP390_XPUBS, DASH_CORE_BIP67_VECTORS } from "./psbt-fixtures.js";
describe("descriptor inspection", () => {
  it("compiles the fixed Bitcoin Core P2WSH descriptor into concrete Bitcoin data", () => {
    const descriptor = decodeDescriptor(
      "wsh(or\\_d(pk(03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd),and\\_v(v:pk(02e8a3647fe4637f85c3f80c101a995803c78e674f8a644281b3ae0bcc8e215833),older(12960))))#80auchz3",
    );
    expect(descriptor.ranged).toBe(false);
    expect(descriptor.compiledOutput).not.toBeNull();
    expect(descriptor.compiledOutput?.asm).toBe(
      "<03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd> OP_CHECKSIG OP_IFDUP OP_NOTIF <02e8a3647fe4637f85c3f80c101a995803c78e674f8a644281b3ae0bcc8e215833> OP_CHECKSIGVERIFY 12960 OP_CHECKSEQUENCEVERIFY OP_ENDIF",
    );
    expect(descriptor.compiledOutput?.rows).toContainEqual({
      label: "Output type",
      value: "P2WSH",
    });
    expect(descriptor.compiledOutput?.rows).toContainEqual({
      label: "Witness version",
      value: "0",
    });
    expect(descriptor.compiledOutput?.rows.find(({ label }) => label === "Address")?.value).toMatch(
      /^bc1q/u,
    );
    expect(descriptor.rows).toContainEqual({ label: "Timelock 1 · BIPs", value: "BIP68 / BIP112" });
  });

  it("preserves multi() key order in the supplied Bitcoin Core HTLC descriptor", () => {
    const descriptor = decodeDescriptor(
      "wsh(andor(multi(2,027101801304e1234cc63f9ae91ea80a9294d7d75698fa91a75aa6e5f53f8e36d8,0363b9c9dfba51eddafa5543c933b95d41a7728bac28092421041e12333d84141e,03823b578b6939d8f5630b47fc926a4ce8509fbf7e316986c01e472ff7c89f73cb,03d48029d1c69b80ab1a64569d5a2f723d199deb5f726430cf87a866e1f483e344),sha256(cd1f86da4707fec85bc96eda89192fef14544ed958c868c6c90d5737defdd03b),and_v(v:older(111),pk(02258412c78be9e41bcce2e55e8deff552809d50da26de805ec052519830da0f86))))#9a5ghnf0",
    );
    expect(descriptor.rows).toContainEqual({
      label: "Multisig 1 · key order",
      value: "Supplied order preserved · multi()",
    });
    expect(descriptor.compiledOutput?.asm).toContain("OP_NOTIF 111 OP_CHECKSEQUENCEVERIFY");
    expect(descriptor.compiledOutput?.asm).toContain("OP_SIZE 32 OP_EQUALVERIFY");
    expect(descriptor.compiledOutput?.rows).toContainEqual({
      label: "Witness script",
      value:
        "5221027101801304e1234cc63f9ae91ea80a9294d7d75698fa91a75aa6e5f53f8e36d8210363b9c9dfba51eddafa5543c933b95d41a7728bac28092421041e12333d84141e2103823b578b6939d8f5630b47fc926a4ce8509fbf7e316986c01e472ff7c89f73cb2103d48029d1c69b80ab1a64569d5a2f723d199deb5f726430cf87a866e1f483e34454ae64016fb2692102258412c78be9e41bcce2e55e8deff552809d50da26de805ec052519830da0f86ac6782012088a820cd1f86da4707fec85bc96eda89192fef14544ed958c868c6c90d5737defdd03b8768",
    });
    expect(descriptor.compiledOutput?.rows).toContainEqual({
      label: "scriptPubKey",
      value: "00209ef2009ca41ef41fb85141aca8b6d3275bd4966fdc20f8624c7568ec152b5337",
    });
    expect(descriptor.compiledOutput?.rows).toContainEqual({
      label: "Address",
      value: "bc1qnmeqp89yrm6plwz3gxk23dknyadaf9n0mss0scjvw45wc9ft2vms4v4hea",
    });
  });

  it.each([
    [
      "BIP-381 compressed pk",
      "pk(03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd)",
      "2103a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bdac",
    ],
    [
      "BIP-381 uncompressed pk",
      "pk(04a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd5b8dec5235a0fa8722476c7709c02559e3aa73aa03918ba2d492eea75abea235)",
      "4104a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd5b8dec5235a0fa8722476c7709c02559e3aa73aa03918ba2d492eea75abea235ac",
    ],
    [
      "BIP-381 origin pkh",
      "pkh([deadbeef/1/2'/3/4']03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd)",
      "76a9149a1c78a507689f6f54b847ad1cef1e614ee23f1e88ac",
    ],
    [
      "BIP-381 sh(pk)",
      "sh(pk(03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd))",
      "a9141857af51a5e516552b3086430fd8ce55f7c1a52487",
    ],
    [
      "BIP-381 sh(pkh)",
      "sh(pkh(03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd))",
      "a9141a31ad23bf49c247dd531a623c2ef57da3c400c587",
    ],
    [
      "BIP-382 wpkh",
      "wpkh(03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd)",
      "00149a1c78a507689f6f54b847ad1cef1e614ee23f1e",
    ],
    [
      "BIP-382 wsh(pk)",
      "wsh(pk(03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd))",
      "00202e271faa2325c199d25d22e1ead982e45b64eeb4f31e73dbdf41bd4b5fec23fa",
    ],
    [
      "BIP-382 wsh(pkh)",
      "wsh(pkh(03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd))",
      "0020338e023079b91c58571b20e602d7805fb808c22473cbc391a41b1bd3a192e75b",
    ],
    [
      "BIP-383 multi",
      "multi(1,03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd,04a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd5b8dec5235a0fa8722476c7709c02559e3aa73aa03918ba2d492eea75abea235)",
      "512103a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd4104a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd5b8dec5235a0fa8722476c7709c02559e3aa73aa03918ba2d492eea75abea23552ae",
    ],
    [
      "BIP-383 sortedmulti",
      "sortedmulti(1,04a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd5b8dec5235a0fa8722476c7709c02559e3aa73aa03918ba2d492eea75abea235,03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd)",
      "512103a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd4104a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd5b8dec5235a0fa8722476c7709c02559e3aa73aa03918ba2d492eea75abea23552ae",
    ],
    ["BIP-385 raw", "raw(deadbeef)", "deadbeef"],
    [
      "Bitcoin Core rawtr",
      "rawtr(a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd)",
      "5120a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd",
    ],
  ])("matches the official %s scriptPubKey vector", (_name, source, expectedScriptPubKey) => {
    const descriptor = decodeDescriptor(source);
    expect(descriptor.compiledOutput?.rows).toContainEqual({
      label: "scriptPubKey",
      value: expectedScriptPubKey,
    });
  });

  it("names rawtr() after BIP-394", () => {
    expect(
      decodeDescriptor("rawtr(a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd)")
        .classification,
    ).toBe("BIP-394 raw Taproot output descriptor");
  });

  it("says that a rawtr() output key may hide a script tree, as BIP-394 recommends (AUD-035-FUN005)", () => {
    const rawtr = decodeDescriptor(
      "rawtr(a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd)",
    );
    expect(rawtr.spendingPaths).toHaveLength(2);
    expect(rawtr.spendingPaths[0]).toMatch(
      /^Taproot key path: one signature .*the output key itself/u,
    );
    expect(rawtr.spendingPaths[1]).toMatch(/^Unknown script paths: .*cannot be ruled out/u);
    expect(rawtr.rows).toContainEqual(
      expect.objectContaining({ label: "Script tree", value: rawtr.spendingPaths[1] }),
    );
    // tr() shows its tree, or has none: neither gets the warning.
    const key = "a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd";
    for (const source of [`tr(${key})`, `tr(${key},pk(${key}))`]) {
      const decoded = decodeDescriptor(source);
      expect(decoded.spendingPaths.join(" ")).not.toContain("Unknown script paths");
      expect(decoded.rows.some((row) => row.label === "Script tree")).toBe(false);
    }
  });

  it.each([
    "raw(deadbeef)#",
    "raw(deadbeef)#89f8spxmx",
    "raw(deadbeef)#89f8spx",
    "raw(deedbeef)#89f8spxm",
    "raw(deedbeef)##9f8spxm",
    "raw(Ü)#00000000",
  ])("rejects the official invalid BIP-380 checksum vector %s", (source) => {
    expect(() => decodeDescriptor(source)).toThrow(
      /(?:Invalid descriptor checksum|unsupported character)/u,
    );
  });

  it("matches the official ranged BIP-382 wpkh outputs", () => {
    const source =
      "wpkh([ffffffff/13']xpub69H7F5d8KSRgmmdJg2KhpAK8SR3DjMwAdkxj3ZuxV27CprR9LgpeyGmXUbC6wb7ERfvrnKZjXoUmmDznezpbZb7ap6r1D3tgFxHmwMkQTPH/1/2/*)";
    const expected = [
      "0014326b2249e3a25d5dc60935f044ee835d090ba859",
      "0014af0bd98abc2f2cae66e36896a39ffe2d32984fb7",
      "00141fa798efd1cbf95cebf912c031b8a4a6e9fb9f27",
    ];
    expected.forEach((scriptPubKey, wildcardIndex) => {
      expect(decodeDescriptor(source, { wildcardIndex }).compiledOutput?.rows).toContainEqual({
        label: "scriptPubKey",
        value: scriptPubKey,
      });
    });
  });

  it("treats descriptor spaces as checksum-significant and rejects whitespace grammar", () => {
    const spaced = "raw( deadbeef )";
    const compactChecksum = descriptorChecksum("raw(deadbeef)");
    const spacedChecksum = descriptorChecksum(spaced);
    expect(spacedChecksum).not.toBe(compactChecksum);
    expect(() => decodeDescriptor(`${spaced}#${compactChecksum}`)).toThrow(/checksum/u);
    expect(() => decodeDescriptor(`${spaced}#${spacedChecksum}`)).toThrow(
      /Whitespace is not permitted/u,
    );
  });

  it("makes an older() value whose BIP68 delay mask is zero explicit", () => {
    const decoded = decodeDescriptor("wsh(older(65536))");
    expect(decoded.rows).toContainEqual({
      label: "Timelock 1 · effective constraint",
      value: "None · BIP68 masks this value to a zero delay; reserved bits do not add a lock.",
    });
  });

  it("validates the BIP380 descriptor checksum vector", () => {
    expect(descriptorChecksum("raw(deadbeef)")).toBe("89f8spxm");
    expect(decodeDescriptor("raw(deadbeef)#89f8spxm").checksum).toBe("valid · 89f8spxm");
  });

  it("explains a checksum mismatch caused by a removed derivation wildcard", () => {
    const payload =
      "wpkh(xpub6ERApfZwUNrhLCkDtcHTcxd75RbzS1ed54G1LkBUHQVHQKqhMkhgbmJbZRkrgZw4koxb5JaHWkY4ALHY2grBGRjaDMzQLcgJvLJuZZvRcEL/0/*)";
    const checksum = descriptorChecksum(payload);
    expect(() => decodeDescriptor(`${payload.replace("/0/*", "/0/")}#${checksum}`)).toThrow(
      /wildcard was removed/u,
    );
  });

  it("summarizes a ranged Taproot Miniscript descriptor and its CSV time lock", () => {
    const xpub =
      "xpub6ERApfZwUNrhLCkDtcHTcxd75RbzS1ed54G1LkBUHQVHQKqhMkhgbmJbZRkrgZw4koxb5JaHWkY4ALHY2grBGRjaDMzQLcgJvLJuZZvRcEL";
    const descriptor = decodeDescriptor(
      `tr(${xpub}/0/*,{multi_a(2,[deadbeef/87h/0h/0h]${xpub}/0/*,[feedface/87h/0h/0h]${xpub}/0/*),and_v(v:multi_a(2,[deadbeef]${xpub}/1/*,[feedface]${xpub}/1/*,[01020304]${xpub}/0/*),older(4194339))})`,
    );
    expect(descriptor.summary).toContain("2 multi_a script-path branches");
    expect(descriptor.ranged).toBe(true);
    expect(descriptor.spendingPaths).toHaveLength(3);
    expect(descriptor.spendingPaths[1]).toContain("2-of-2 signatures");
    expect(descriptor.spendingPaths[1]).toContain("available immediately");
    expect(descriptor.spendingPaths[2]).toContain("2-of-3 signatures");
    expect(descriptor.spendingPaths[2]).toContain("17920 seconds (4:58:40)");
    expect(descriptor.rows).toContainEqual({
      label: "Relative lock 1",
      value: "4194339 = 35 × 512 seconds = 17920 seconds (4:58:40)",
    });
  });

  it("summarizes a Liana-style ranged wsh recovery descriptor with multipath xpubs", () => {
    const source =
      "wsh(or_d(pk([b858ac92/48'/0'/0'/2']xpub6F1ALsbhCSqezWHVcht6PavEiuqdQg3uUv7zqtcBr2zk23Pn71FUaKYkB5QBZtv5jEpnv3RF4nQ2T7HhDg6KdWuZSZQ426y5Fbvx2Gid5uN/<0;1>/*),and_v(v:pkh([b858ac92/48'/0'/0'/2']xpub6F1ALsbhCSqezWHVcht6PavEiuqdQg3uUv7zqtcBr2zk23Pn71FUaKYkB5QBZtv5jEpnv3RF4nQ2T7HhDg6KdWuZSZQ426y5Fbvx2Gid5uN/<2;3>/*),older(52596))))#txcsn82w";
    const descriptor = decodeDescriptor(source);
    expect(descriptor.classification).toBe("wsh output descriptor");
    expect(descriptor.spendingPaths[0]).toContain("wsh wrapper");
    expect(descriptor.spendingPaths[0]).toContain(
      "one signature from xpub6F1A…Gid5uN, fingerprint b858ac92",
    );
    expect(descriptor.spendingPaths[0]).toContain("/<0;1>/*");
    expect(descriptor.spendingPaths[0]).toContain("/<2;3>/*");
    expect(descriptor.spendingPaths[0]).toContain("relative timelock 52596 = 52596 blocks");
    expect(descriptor.pathCards).toHaveLength(2);
    expect(descriptor.pathCards[0]).toMatchObject({ title: "Path 1", availability: "Immediate" });
    expect(descriptor.pathCards[1]?.availability).toContain("52596 blocks");
    expect(descriptor.policyTree.join("\n")).toContain("wsh wrapper");
    expect(descriptor.policyTree.join("\n")).toContain("OR (or_d)");
    expect(descriptor.rows).toContainEqual({
      label: "Relative lock 1",
      value: "52596 = 52596 blocks",
    });
    // The analysis of the compiled script, from the keys derived at branch 0 and index 0.
    expect(descriptor.compiledOutput?.rows).toContainEqual({
      label: "Miniscript analysis",
      value:
        "sane · non-malleable satisfactions available · signature required · compatible timelock units · no duplicate keys",
    });
    expect(descriptor.compiledOutput?.rows).toContainEqual({
      label: "Output type",
      value: "P2WSH",
    });
    const change = decodeDescriptor(source, { multipathChoice: 1, wildcardIndex: 17 });
    expect(change.compiledOutput?.rows.find(({ label }) => label === "Address")?.value).not.toBe(
      descriptor.compiledOutput?.rows.find(({ label }) => label === "Address")?.value,
    );
    expect(change.rows).toContainEqual({
      label: "Key 1 · selected branch / index",
      value: "1 / 17",
    });
  });

  it("summarizes a Bitcoin Core MuSig2 Taproot descriptor", () => {
    const descriptor = decodeDescriptor(
      "tr(musig(xpub6ERApfZwUNrhLCkDtcHTcxd75RbzS1ed54G1LkBUHQVHQKqhMkhgbmJbZRkrgZw4koxb5JaHWkY4ALHY2grBGRjaDMzQLcgJvLJuZZvRcEL,xpub68NZiKmJWnxxS6aaHmn81bvJeTESw724CRDs6HbuccFQN9Ku14VQrADWgqbhhTHBaohPX4CjNLf9fq9MYo6oDaPPLPxSb7gwQN3ih19Zm4Y)/0/*)",
    );
    expect(descriptor.summary).toContain("MuSig2 aggregate key");
    expect(descriptor.spendingPaths[0]).toContain("MuSig2 aggregate key of 2 participant keys");
    expect(descriptor.spendingPaths[0]).toContain("aggregate Schnorr signature");
    expect(descriptor.policyTree.join("\n")).toContain("musig: aggregate 2 keys");
    expect(descriptor.rows).toContainEqual({
      label: "Derived output script",
      value: "51209bdc6ac2e0a7612dfd8d5fbb18e5a3041c5ebb58f3ddfa9a857b77a2f2bc697c",
    });
  });

  it("matches the official BIP-328/BIP-390 synthetic aggregate-xpub vectors", () => {
    const descriptor = `rawtr(musig(${BIP390_XPUBS.join(",")})/0/*)`;
    const expectedScripts = [
      "51209508c08832f3bb9d5e8baf8cb5cfa3669902e2f2da19acea63ff47b93faa9bfc",
      "51205ca1102663025a83dd9b5dbc214762c5a6309af00d48167d2d6483808525a298",
      "51207dbed1b89c338df6a1ae137f133a19cae6e03d481196ee6f1a5c7d1aeb56b166",
    ];
    expectedScripts.forEach((outputScript, wildcardIndex) => {
      expect(analyzeMusigDescriptor(descriptor, "mainnet", wildcardIndex)?.outputScript).toBe(
        outputScript,
      );
      const decoded = decodeDescriptor(descriptor, { wildcardIndex });
      expect(decoded.compiledOutput?.rows).toContainEqual({
        label: "scriptPubKey",
        value: outputScript,
      });
      expect(decoded.spendingPaths[0]).toContain("aggregate Schnorr signature");
      expect(decoded.pathCards[0]?.keys?.length).toBeGreaterThan(0);
    });
  });

  it("rejects invalid BIP-390 placement and mixed derivation modes", () => {
    expect(() => decodeDescriptor(`wsh(pk(musig(${BIP390_XPUBS.join(",")})))`)).toThrow(
      /permitted only inside/u,
    );
    expect(() =>
      decodeDescriptor(`rawtr(musig(${BIP390_XPUBS[0]}/0/*,${BIP390_XPUBS[1]})/0/*)`),
    ).toThrow(/does not allow participant wildcard/u);
    expect(() => decodeDescriptor(`rawtr(musig(${BIP390_XPUBS.join(",")})/0'/0)`)).toThrow(
      /cannot contain hardened/u,
    );
    expect(() => decodeDescriptor(`rawtr(musig(${BIP390_XPUBS.join(",")})/*/*)`)).toThrow(
      /at most one final wildcard/u,
    );
    expect(() => decodeDescriptor(`rawtr(musig(${BIP390_XPUBS.join(",")}):1)`)).toThrow(
      /Unexpected MuSig2 key suffix/u,
    );
  });

  it("supports BIP-390 singleton aggregation and participant-level wildcard derivation", () => {
    const singleton = analyzeMusigDescriptor(
      `rawtr(musig(${DASH_CORE_BIP67_VECTORS[0].keys[0]}))`,
      "mainnet",
      0,
    );
    expect(singleton?.keys[0]?.participantCount).toBe(1);
    const participantDerived = analyzeMusigDescriptor(
      `rawtr(musig(${BIP390_XPUBS[0]}/0/*,${BIP390_XPUBS[1]}/0/*))`,
      "mainnet",
      2,
    );
    expect(participantDerived?.outputScript).toMatch(/^5120[0-9a-f]{64}$/u);
    expect(participantDerived?.keys[0]?.syntheticXpub).toBeNull();
  });

  it("counts a musig() expression as one multi_a signing key", () => {
    const internal = DASH_CORE_BIP67_VECTORS[0].keys[0];
    const descriptor = decodeDescriptor(
      `tr(${internal},multi_a(1,musig(${DASH_CORE_BIP67_VECTORS[0].keys.join(",")})))`,
    );
    expect(descriptor.spendingPaths[1]).toContain("1-of-1 signatures");
    expect(descriptor.spendingPaths[1]).toContain("MuSig2 aggregate key of 2 participant keys");
  });

  it("reads a musig() spend key inside sp() without an address and refuses sp() with a public scan key", () => {
    const analysis = analyzeMusigDescriptor(
      `sp(${BIP390_XPUBS[0]},musig(${BIP390_XPUBS.join(",")}))`,
      "mainnet",
      0,
    );
    expect(analysis?.keys).toHaveLength(1);
    expect(analysis?.outputScript).toBeNull();
    expect(() =>
      decodeDescriptor(`sp(${BIP390_XPUBS[0]},musig(${BIP390_XPUBS.join(",")}))`),
    ).toThrow(/BIP392 sp\(\) descriptor: .*as its scan key is private/u);
  });
});
