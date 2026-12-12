import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  classifyWasmSdkFunction,
  evoSdkClassCalls,
  evoSdkFacades,
  installedEvoSdkSources,
  installedWasmSdkDeclarations,
  keyMaterialFunctions,
  REVIEWED_WASM_SDK_READS,
  wasmSdkMethods,
} from "./evo-sdk-surface.mjs";
import {
  assertEvoSdkReadOnly,
  checkedKeyMaterialFunctions,
  evoKeyMaterialFunctions,
  FACADE_WRITE_METHODS,
  findEvoWriteCalls,
  LOW_LEVEL_WRITE_METHODS,
  MASTERNODE_VOTE_READ_FACADES,
  REVIEWED_KEY_MATERIAL_FUNCTIONS,
  SECRET_CAPABLE_FACADE_METHODS,
  WASM_SDK_WRITES,
} from "./verify-evo-read-only.mjs";
import { byCodeUnits } from "./code-unit-order.mjs";

const root = resolve(import.meta.dirname, "..");
const fixture = (name) => resolve(import.meta.dirname, "fixtures/evo-read-only", name);
const installed = {
  sources: installedEvoSdkSources(root),
  wasmSdkDeclarations: installedWasmSdkDeclarations(root),
};

/** Each WasmSdk function of a declaration file, with "write", "key", "read" or undefined. */
function classify(declarations, writes = WASM_SDK_WRITES) {
  const keyMaterial = keyMaterialFunctions(declarations);
  return new Map(
    wasmSdkMethods(declarations).map(({ name }) => [
      name,
      classifyWasmSdkFunction(name, { writes, keyMaterial }),
    ]),
  );
}

const unclassified = (kinds) => [...kinds].filter(([, kind]) => kind === undefined).map(([n]) => n);

/** A facade-method list as sorted "property.method" names. */
const listed = (lists) =>
  [...lists].flatMap(([property, methods]) => [...methods].map((m) => `${property}.${m}`)).sort();

/**
 * The facade lists the verifier should hold for the given facades: a method that reaches a
 * write is write-capable, one that reaches only reads and key material is secret-capable, and a
 * `masternodeVote` that reaches only reads exempts its facade.
 */
function expectedFacadeLists(facades, kinds) {
  const writes = [];
  const secrets = [];
  const voteReads = [];
  const unknown = [];
  for (const [property, methods] of facades) {
    for (const { method, calls } of methods) {
      const reached = calls.map((call) => kinds.get(call));
      if (reached.includes(undefined)) unknown.push(`${property}.${method}`);
      if (reached.includes("write")) writes.push(`${property}.${method}`);
      else if (reached.includes("key")) secrets.push(`${property}.${method}`);
      else if (method === "masternodeVote") voteReads.push(property);
    }
  }
  return {
    writes: writes.sort(byCodeUnits),
    secrets: secrets.sort(byCodeUnits),
    voteReads: voteReads.sort(byCodeUnits),
    unknown,
  };
}

function withSource(path, change) {
  const source = installed.sources.get(path);
  const changed = change(source);
  if (changed === source) throw new Error(`The mutation of ${path} changed nothing.`);
  return new Map([...installed.sources, [path, changed]]);
}

function withDeclarations(change) {
  const changed = change(installed.wasmSdkDeclarations);
  if (changed === installed.wasmSdkDeclarations)
    throw new Error("The mutation of the WasmSdk declarations changed nothing.");
  return changed;
}

/** Adds members at the top of the WasmSdk class, and type declarations before the class. */
const addToWasmSdk = (members, declarations = "") =>
  withDeclarations((source) =>
    source.replace(
      "\nexport class WasmSdk {\n",
      `\n${declarations}export class WasmSdk {\n${members.map((m) => `    ${m}\n`).join("")}`,
    ),
  );

describe("Evo SDK read-only verifier: facade and WasmSdk calls", () => {
  it("accepts reviewed read-only facade calls and imports", () => {
    expect(() =>
      assertEvoSdkReadOnly(
        [
          fixture("read-only.ts"),
          fixture("local-mnemonic-validator.ts"),
          fixture("asserted-read-only.ts"),
          fixture("allowed-imports.ts"),
        ],
        "Fixture",
        root,
      ),
    ).not.toThrow();
  });

  it.each([
    ["direct property access", "direct-write.ts"],
    ["computed, optional, and aliased access", "computed-write.ts"],
    ["transparent TypeScript assertions", "asserted-writes.ts"],
    ["secret-capable wallet calls", "secret-wallet-calls.ts"],
    ["secret-capable wallet imports", "secret-wallet-import.ts"],
    ["combined SDK namespace imports", "secret-wallet-namespace-import.ts"],
  ])("rejects %s", (_label, name) => {
    expect(() => assertEvoSdkReadOnly([fixture(name)], "Fixture", root)).toThrow(
      /crosses its read-only\/scan-only boundary/u,
    );
  });

  it("accepts omitted array bindings without losing subsequent write-call detection", () => {
    const findings = findEvoWriteCalls([fixture("omitted-bindings.ts")], root);
    expect(findings).toHaveLength(1);
    expect(findings[0].description).toBe("write-capable tokens.transfer facade");
  });

  it("reports source locations for rejected calls", () => {
    expect(findEvoWriteCalls([fixture("direct-write.ts")], root)).toEqual([
      expect.objectContaining({ path: fixture("direct-write.ts"), line: 2, column: 1 }),
      expect.objectContaining({ path: fixture("direct-write.ts"), line: 3, column: 1 }),
    ]);
  });

  it("detects every asserted receiver, callee, alias and computed property", () => {
    const findings = findEvoWriteCalls([fixture("asserted-writes.ts")], root);
    expect(findings.map(({ description }) => description)).toEqual([
      ...Array(6).fill("write-capable addresses.transfer facade"),
      "low-level state-transition method broadcastStateTransition",
    ]);
    expect(findings.map(({ line }) => line)).toEqual([2, 3, 4, 5, 7, 9, 10]);
  });

  it("covers every write-capable pinned Evo SDK facade", () => {
    const findings = findEvoWriteCalls([fixture("facade-writes.ts")], root);
    expect(findings.map(({ description }) => description)).toEqual([
      "write-capable documents.create facade",
      "write-capable contracts.publish facade",
      "write-capable tokens.transfer facade",
      "write-capable dpns.registerName facade",
      "write-capable voting.masternodeVote facade",
      "low-level state-transition method broadcastStateTransition",
      "low-level state-transition method broadcastAndWaitForAffectedState",
      "write-capable identities.updateKeyLimits facade",
      "write-capable documents.erase facade",
      "write-capable contracts.banUser facade",
      "write-capable contracts.claimFees facade",
      "write-capable dpns.deleteName facade",
      "write-capable dpns.tombstoneName facade",
      "write-capable decisionProposals.vote facade",
      "write-capable multipleChoice.vote facade",
    ]);
  });

  it("covers the Evo SDK facade methods that take a private key", () => {
    const findings = findEvoWriteCalls([fixture("secret-facade-calls.ts")], root);
    expect(findings.map(({ description }) => description)).toEqual([
      "secret-capable encryptedFor.encrypt facade",
      "secret-capable encryptedFor.decrypt facade",
      "secret-capable privateDocuments.sealContactRequest facade",
      "secret-capable privateDocuments.scanContactRequests facade",
      "secret-capable moderationCharters.buildJoinRequest facade",
      "secret-capable moderationCharters.buildResignationRequest facade",
    ]);
  });

  it("refuses the WasmSdk functions behind the facades on any receiver", () => {
    const findings = findEvoWriteCalls([fixture("below-facades.ts")], root);
    expect(findings.map(({ line, description }) => `${line} ${description}`)).toEqual([
      "4 low-level state-transition method masternodeVote",
      "6 low-level state-transition method masternodeVote",
      "7 key-material WasmSdk function sealPrivateContactRequest",
      "8 key-material WasmSdk function scanPrivateContactRequests",
      "9 key-material WasmSdk function encryptDocumentProperty",
      "10 key-material WasmSdk function decryptDocumentProperty",
      "11 key-material WasmSdk function mnemonicToSeed",
      "12 key-material WasmSdk function deriveKeyFromSeedPhrase",
      "13 key-material WasmSdk function signMessage",
      "14 key-material WasmSdk function keyPairFromWif",
      "15 key-material WasmSdk function generateKeyPair",
      "16 write-capable documents.erase facade",
      "17 write-capable documents.erase facade",
    ]);
  });
});

describe("Evo SDK read-only verifier: imports, bindings and key material", () => {
  it("refuses every Evo SDK value import, re-export and load outside the allowlist", () => {
    const findings = findEvoWriteCalls([fixture("refused-imports.ts")], root);
    expect(findings.map(({ line, description }) => `${line} ${description}`)).toEqual([
      "1 value import of WasmSdk from the Evo SDK, outside the reviewed allowlist",
      "2 value import of PrivateKey from the Evo SDK, outside the reviewed allowlist",
      "2 value import of IdentitySigner from the Evo SDK, outside the reviewed allowlist",
      "2 value import of DocumentsFacade from the Evo SDK, outside the reviewed allowlist",
      "3 default import from the Evo SDK",
      "4 namespace import of the Evo SDK",
      "5 re-export of the Evo SDK",
      "6 re-export of the Evo SDK",
      "7 dynamic import of the Evo SDK",
      "8 import of the Evo SDK by a file path",
    ]);
  });

  it("refuses a key-material name that the file does not bind as its own function", () => {
    const findings = findEvoWriteCalls([fixture("unbound-key-material.ts")], root);
    expect(findings.map(({ line, description }) => `${line} ${description}`)).toEqual([
      // A destructured parameter, an assigned alias, a loop binding, a destructuring assignment.
      "4 key-material WasmSdk function signMessage",
      "9 key-material WasmSdk function keyPairFromWif",
      "10 key-material WasmSdk function generateKeyPair",
      "13 key-material WasmSdk function deriveKeyFromSeedPhrase",
      // An assigned alias of a facade write.
      "16 write-capable documents.erase facade",
      // A name the file does not bind, and an imported name that a parameter shadows.
      "17 key-material WasmSdk function mnemonicToSeed",
      "20 key-material WasmSdk function validateMnemonic",
      // A function of the file's own that an assignment replaces.
      "28 key-material WasmSdk function generateMnemonic",
    ]);
  });

  it("covers the reviewed secret-capable Evo SDK wallet methods", () => {
    const findings = findEvoWriteCalls([fixture("secret-wallet-calls.ts")], root);
    expect(findings.map(({ description }) => description)).toEqual([
      "key-material WasmSdk function generateMnemonic",
      "key-material WasmSdk function mnemonicToSeed",
      "key-material WasmSdk function deriveKeyFromSeedPhrase",
      "key-material WasmSdk function validateMnemonic",
    ]);
  });

  it("refuses every key-material WasmSdk function of the installed SDK on a receiver", () => {
    const keyMaterial = [...evoKeyMaterialFunctions(root)].filter(
      (name) => !WASM_SDK_WRITES.has(name),
    );
    const directory = mkdtempSync(join(tmpdir(), "evo-key-material-"));
    try {
      const path = join(directory, "key-material.ts");
      writeFileSync(
        path,
        ["declare const sdk: any;", ...keyMaterial.map((name) => `sdk.wasm.${name}();`)].join("\n"),
      );
      expect(findEvoWriteCalls([path], root).map(({ description }) => description)).toEqual(
        keyMaterial.map((name) => `key-material WasmSdk function ${name}`),
      );
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe("the installed Evo SDK against the verifier's lists", () => {
  const kinds = classify(installed.wasmSdkDeclarations);
  const facades = evoSdkFacades(installed.sources);

  it("classifies every WasmSdk function as a reviewed read, a write or key material", () => {
    expect(kinds.size).toBeGreaterThan(0);
    expect(unclassified(kinds)).toEqual([]);
    const names = new Set(kinds.keys());
    expect(
      [...LOW_LEVEL_WRITE_METHODS, ...REVIEWED_WASM_SDK_READS].filter((n) => !names.has(n)),
    ).toEqual([]);
  });

  it("derives the key-material functions from their parameter and result types", () => {
    const keyMaterial = [...keyMaterialFunctions(installed.wasmSdkDeclarations)];
    // Every signing write takes a signer; the reviewed ones take or make key material only.
    expect(keyMaterial.filter((name) => !WASM_SDK_WRITES.has(name)).sort()).toEqual(
      [...REVIEWED_KEY_MATERIAL_FUNCTIONS].sort(),
    );
    expect([...LOW_LEVEL_WRITE_METHODS].filter((name) => !keyMaterial.includes(name))).toEqual([
      "broadcastStateTransition",
      "broadcastAndWait",
      "broadcastAndWaitForAffectedState",
    ]);
    // The queries for a group action's signers name identities, not keys.
    expect(kinds.get("getGroupActionSigners")).toBe("read");
    expect(kinds.get("getContractTeamActionSigners")).toBe("read");
  });

  it("lists every write-capable and key-taking method of the installed facades", () => {
    expect(facades.size).toBeGreaterThan(0);
    const expected = expectedFacadeLists(facades, kinds);
    expect(expected.unknown).toEqual([]);
    expect(listed(FACADE_WRITE_METHODS)).toEqual(expected.writes);
    expect(listed(SECRET_CAPABLE_FACADE_METHODS)).toEqual(expected.secrets);
    expect([...MASTERNODE_VOTE_READ_FACADES].sort()).toEqual(expected.voteReads);
  });

  it("calls only reviewed reads from EvoSDK's own methods", () => {
    const calls = evoSdkClassCalls(installed.sources);
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.filter((call) => kinds.get(call) !== "read")).toEqual([]);
  });

  it("reads a write that an EvoSDK method makes through its handle", () => {
    const sources = withSource("sdk.js", (s) =>
      s.replace(
        "    get isConnected()",
        "    async eraseDocument(options) {\n        const w = await this.getWasmSdkConnected();\n" +
          "        return w.documentErase(options);\n    }\n    get isConnected()",
      ),
    );
    expect(evoSdkClassCalls(sources).filter((call) => kinds.get(call) !== "read")).toEqual([
      "documentErase",
    ]);
  });
});

describe("the facade walk fails closed", () => {
  const facadesFile = "documents/facade.js";
  const eraseFacade = (change) => () => withSource(facadesFile, change);

  it.each([
    [
      "a dist without facade modules",
      () => new Map([["sdk.js", installed.sources.get("sdk.js")]]),
      /0 classes read/u,
    ],
    [
      "a facade module that is gone",
      () => new Map([...installed.sources].filter(([path]) => path !== facadesFile)),
      /assigned but unread \[DocumentsFacade\]/u,
    ],
    [
      "a facade the SDK no longer assigns",
      () =>
        withSource("sdk.js", (s) => s.replace("this.documents = new DocumentsFacade(this);", "")),
      /unassigned \[DocumentsFacade\]/u,
    ],
    [
      "a method emitted as a class field",
      eraseFacade((s) =>
        s.replace("    async erase(options) {", "    erase = async (options) => {"),
      ),
      /Unread member of DocumentsFacade/u,
    ],
    [
      "a method at another indentation",
      eraseFacade((s) => s.replace("    async erase(options) {", "  async erase(options) {")),
      /Unread line in DocumentsFacade/u,
    ],
    [
      "a method that calls nothing on its WasmSdk handle",
      eraseFacade((s) => s.replace("return w.documentErase(options);", "return options;")),
      /DocumentsFacade\.erase calls no WasmSdk function/u,
    ],
    [
      "a method without a WasmSdk call",
      eraseFacade((s) =>
        s.replace(
          /const w = await this\.sdk\.getWasmSdkConnected\(\);\n\s*return w\.documentErase\(options\);/u,
          "return options;",
        ),
      ),
      /DocumentsFacade\.erase calls no WasmSdk function/u,
    ],
    [
      "a method that reaches the WasmSdk by another route",
      eraseFacade((s) =>
        s.replace(
          /const w = await this\.sdk\.getWasmSdkConnected\(\);\n\s*return w\.documentErase\(/u,
          "return this.sdk.wasm.documentErase(",
        ),
      ),
      /DocumentsFacade\.erase reaches the SDK by an unread route/u,
    ],
    [
      "a method that passes its WasmSdk handle on",
      eraseFacade((s) => s.replace("return w.documentErase(", "return eraseWith(w, ")),
      /DocumentsFacade\.erase passes its WasmSdk handle w on/u,
    ],
    [
      "a facade module with another import from the wasm module",
      eraseFacade((s) => `import { PrivateKey } from '../wasm.js';\n${s}`),
      /documents\/facade\.js has an unread import/u,
    ],
    [
      "a facade property built by a factory",
      () =>
        withSource("sdk.js", (s) =>
          s.replace(
            "this.documents = new DocumentsFacade(this);",
            "this.documents = new DocumentsFacade(this);\n        this.extra = makeExtra(this);",
          ),
        ),
      /sdk\.js sets the unread property extra/u,
    ],
    [
      "a computed property",
      () =>
        withSource("sdk.js", (s) =>
          s.replace(
            "this.documents = new DocumentsFacade(this);",
            "this.documents = new DocumentsFacade(this);\n        this[name] = value;",
          ),
        ),
      /sdk\.js sets a computed property/u,
    ],
  ])("rejects %s", (_label, mutate, reason) => {
    // The mutation runs outside the assertion, so a mutation that misses fails the test.
    const sources = mutate();
    expect(() => evoSdkFacades(sources)).toThrow(reason);
  });
});

describe("the EvoSDK class reader fails closed", () => {
  const evoSdkMethod = (body) => () =>
    withSource("sdk.js", (s) =>
      s.replace(
        "    get isConnected()",
        `    async probe(options) {\n${body}\n    }\n    get isConnected()`,
      ),
    );

  it.each([
    [
      "a handle passed on",
      evoSdkMethod(
        "        const w = await this.getWasmSdkConnected();\n        return eraseWith(w, options);",
      ),
      /EvoSDK passes its WasmSdk handle w on/u,
    ],
    [
      "a connection outside a handle",
      evoSdkMethod("        return (await this.getWasmSdkConnected()).documentErase(options);"),
      /EvoSDK reaches its WasmSdk by an unread route/u,
    ],
    [
      "the connected WasmSdk passed on",
      evoSdkMethod("        return eraseWith(this.wasm, options);"),
      /EvoSDK passes its connected WasmSdk on/u,
    ],
    [
      "another use of the wasm module",
      evoSdkMethod(
        "        const statics = wasm.WasmSdk;\n        return statics.documentErase(options);",
      ),
      /EvoSDK reaches the wasm module by an unread route/u,
    ],
  ])("rejects an EvoSDK method with %s", (_label, mutate, reason) => {
    const sources = mutate();
    expect(() => evoSdkClassCalls(sources)).toThrow(reason);
  });
});

describe("the WasmSdk classification fails closed", () => {
  it("stops when the key-material derivation misses a reviewed function", () => {
    const declarations = withDeclarations((source) =>
      source.replaceAll("writerEncryptionKey: PrivateKey;", "writerEncryptionKey: Uint8Array;"),
    );
    expect(() => checkedKeyMaterialFunctions(declarations)).toThrow(
      /no longer finds buildModerationJoinRequest, buildModerationResignationRequest/u,
    );
    expect(() => checkedKeyMaterialFunctions(installed.wasmSdkDeclarations)).not.toThrow();
  });

  it("rejects a WasmSdk member it cannot read", () => {
    expect(() => wasmSdkMethods(addToWasmSdk(["get network(): string;"]))).toThrow(
      /Unread WasmSdk member/u,
    );
    expect(() => wasmSdkMethods("export class Other {\n}\n")).toThrow(/no WasmSdk class/u);
  });

  it("leaves a new WasmSdk function without a read name unclassified", () => {
    const kinds = classify(
      addToWasmSdk([
        "issueTokens(options: object): Promise<void>;",
        "countersignAction(options: object): Promise<void>;",
        "getterReset(): void;",
      ]),
    );
    expect(unclassified(kinds)).toEqual(["issueTokens", "countersignAction", "getterReset"]);
  });

  it("classifies a read-named function that takes key material as key material", () => {
    const kinds = classify(
      addToWasmSdk(
        ["getAccountKey(query: AccountKeyQuery): Promise<string>;"],
        "export interface AccountKeyQuery {\n    owner: AccountOwner;\n}\n\nexport interface AccountOwner {\n    signer: IdentitySigner;\n}\n\n",
      ),
    );
    expect(kinds.get("getAccountKey")).toBe("key");
  });

  it("keeps the group-action-signers exclusion to the signers' identities", () => {
    const declarations = withDeclarations((source) =>
      source.replace(
        "getGroupActionSigners(query: GroupActionSignersQuery)",
        "getGroupActionSigners(query: GroupActionSignersQuery, key: PrivateKey)",
      ),
    );
    expect(classify(declarations).get("getGroupActionSigners")).toBe("key");
  });

  it("notices a write missing from the low-level list or from a facade list", () => {
    const facades = evoSdkFacades(installed.sources);
    // documentErase takes a signer, so without its write entry it counts as key material.
    const writes = new Set([...WASM_SDK_WRITES].filter((name) => name !== "documentErase"));
    const withoutLowLevel = expectedFacadeLists(
      facades,
      classify(installed.wasmSdkDeclarations, writes),
    );
    expect(withoutLowLevel.secrets).toContain("documents.erase");
    expect(listed(FACADE_WRITE_METHODS)).not.toEqual(withoutLowLevel.writes);

    const documents = [...FACADE_WRITE_METHODS.get("documents")].filter((m) => m !== "erase");
    const withoutFacade = new Map([...FACADE_WRITE_METHODS, ["documents", new Set(documents)]]);
    const expected = expectedFacadeLists(facades, classify(installed.wasmSdkDeclarations));
    expect(listed(withoutFacade)).not.toEqual(expected.writes);
  });
});
