import { readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, relative } from "node:path";

// The surface of the installed Evo SDK, read from its published files: the WasmSdk functions of
// @dashevo/wasm-sdk with the ones that take or make key material, and the facade methods of
// @dashevo/evo-sdk with the WasmSdk functions each one calls. The readers throw on a shape they do
// not know, so a changed SDK stops the check instead of leaving part of the SDK unread.

/** The installed @dashevo/evo-sdk and the @dashevo/wasm-sdk build it pins, with their manifests. */
function installedPackages(root) {
  const evoSdk = realpathSync(join(root, "node_modules/@dashevo/evo-sdk"));
  const evoManifest = JSON.parse(readFileSync(join(evoSdk, "package.json"), "utf8"));
  // pnpm links a package's dependencies next to it, as a flat node_modules does.
  const wasmSdk = join(dirname(evoSdk), "wasm-sdk");
  const wasmManifest = JSON.parse(readFileSync(join(wasmSdk, "package.json"), "utf8"));
  if (wasmManifest.version !== evoManifest.dependencies?.["@dashevo/wasm-sdk"]) {
    throw new Error(
      `@dashevo/evo-sdk ${evoManifest.version} pins @dashevo/wasm-sdk ` +
        `${evoManifest.dependencies?.["@dashevo/wasm-sdk"]}, but ${wasmManifest.version} is installed.`,
    );
  }
  return { evoSdk, evoManifest, wasmSdk, wasmManifest };
}

/** The type declarations of the installed wasm-sdk build, where the WasmSdk class lives. */
export function installedWasmSdkDeclarations(root) {
  const { wasmSdk, wasmManifest } = installedPackages(root);
  return readFileSync(join(wasmSdk, wasmManifest.types), "utf8");
}

/** The JavaScript modules of the installed Evo SDK, by path under `dist/`. */
export function installedEvoSdkSources(root) {
  const { evoSdk, evoManifest } = installedPackages(root);
  const dist = join(evoSdk, "dist");
  return new Map(
    readdirSync(dist, { withFileTypes: true, recursive: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".js"))
      .map((entry) => join(entry.parentPath, entry.name))
      // The bundle repeats every module; the walk reads the modules it was built from.
      .filter((path) => path !== join(evoSdk, evoManifest.main))
      .map((path) => [relative(dist, path), readFileSync(path, "utf8")]),
  );
}

const DOC_COMMENT_LINE = /^\s*(?:\/\*\*|\*|\*\/|\/\/)/u;

function withoutComments(text) {
  return text
    .split("\n")
    .filter((line) => !DOC_COMMENT_LINE.test(line))
    .join("\n");
}

/** Every method of the WasmSdk class, static or not, with its signature text. */
export function wasmSdkMethods(declarations) {
  const start = declarations.indexOf("\nexport class WasmSdk {\n");
  if (start < 0) throw new Error("The wasm-sdk declarations have no WasmSdk class.");
  const end = declarations.indexOf("\n}\n", start + 1);
  const body = withoutComments(declarations.slice(start + 1, end));
  const methods = [];
  // A member starts at four spaces; a signature that wraps continues deeper.
  for (const member of body.split(/\n(?= {4}\S)/u).slice(1)) {
    const text = member.trimEnd();
    if (text === "    private constructor();" || text === "    [Symbol.dispose](): void;") continue;
    const match = /^ {4}(static )?(\w+)\(([\s\S]*);$/u.exec(text);
    if (match === null) throw new Error(`Unread WasmSdk member: ${text.trim().split("\n")[0]}`);
    methods.push({ name: match[2], signature: match[3] });
  }
  if (methods.length === 0) throw new Error("The WasmSdk class has no methods.");
  return methods;
}

/**
 * The interfaces, type aliases and class properties of a declaration file, by name. A name
 * declared more than once (declaration merging) gets all its declarations.
 */
function typeDeclarations(declarations) {
  const found = new Map();
  const lines = withoutComments(declarations).split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const heading = /^export (?:declare )?(interface|type|class) (\w+)\b/u.exec(lines[index]);
    if (heading === null) continue;
    const text = [lines[index]];
    // A declaration runs on while its lines are indented, blank, or close a bracket.
    while (index + 1 < lines.length && /^(?:\s|[}\])>]|$)/u.test(lines[index + 1])) {
      index += 1;
      // A class contributes its properties, not the parameters of its methods.
      if (
        heading[1] !== "class" ||
        /^ {4}(?:readonly )?(?:get )?\w+\??(?:\(\))?: /u.test(lines[index])
      )
        text.push(lines[index]);
    }
    found.set(heading[2], `${found.get(heading[2]) ?? ""}\n${text.join("\n")}`);
  }
  return found;
}

/** Key material by name: a private key, a signer, a WIF, a mnemonic, a seed, an xprv, a secret. */
const KEY_MATERIAL = /privatekey|signer|wif\b|mnemonic|seed|xprv|secret/iu;
// The queries for the identities that signed a group action name their result "signers".
const ACTION_SIGNERS_QUERY = /^get\w*ActionSigners/u;
const ACTION_SIGNERS_WORD = /ActionSigners|^signerIds$/u;
const EXPANSION_DEPTH = 3;

function expandTypes(text, declarations, depth, seen) {
  if (depth === 0) return text;
  let expanded = text;
  for (const [name] of text.matchAll(/\b[A-Z]\w*\b/gu)) {
    if (seen.has(name) || !declarations.has(name)) continue;
    seen.add(name);
    expanded += `\n${expandTypes(declarations.get(name), declarations, depth - 1, seen)}`;
  }
  return expanded;
}

/**
 * The words of a WasmSdk method's signature, expanded through the types it names, that name key
 * material.
 */
function keyMaterialWords(method, declarations) {
  const words = new Set(
    [
      ...expandTypes(method.signature, declarations, EXPANSION_DEPTH, new Set()).matchAll(
        /[A-Za-z_$][\w$]*/gu,
      ),
    ]
      .map(([word]) => word)
      .filter((word) => KEY_MATERIAL.test(word)),
  );
  if (ACTION_SIGNERS_QUERY.test(method.name))
    for (const word of words) if (ACTION_SIGNERS_WORD.test(word)) words.delete(word);
  return words;
}

/**
 * The WasmSdk functions that take or make key material: their parameters or result reach it
 * through the interfaces, type aliases and class properties they name, three levels deep.
 */
export function keyMaterialFunctions(declarationSource) {
  const declarations = typeDeclarations(declarationSource);
  return new Set(
    wasmSdkMethods(declarationSource)
      .filter((method) => keyMaterialWords(method, declarations).size > 0)
      .map(({ name }) => name),
  );
}

/** Read prefixes, each followed by a capital letter: a query, a proof check, a wait, a test. */
const READ_PREFIX = /^(?:get|fetch|query|verify|is|calculate|convert|count|wait)(?=[A-Z])/u;

/**
 * The WasmSdk functions without a read prefix that were reviewed as reads: local builders of
 * unsigned documents, path and address helpers, DPNS name checks, cache and log settings.
 */
export const REVIEWED_WASM_SDK_READS = new Set([
  "addKnownContract",
  "buildDecisionProposal",
  "buildDecisionProposalEdit",
  "buildMultipleChoiceProposal",
  "buildMultipleChoiceProposalChoice",
  "buildMultipleChoiceProposalEdit",
  "derivationPathBip44Mainnet",
  "derivationPathBip44Testnet",
  "derivationPathDip13Mainnet",
  "derivationPathDip13Testnet",
  "derivationPathDip9Mainnet",
  "derivationPathDip9Testnet",
  "deriveChildPublicKey",
  "dpnsConvertToHomographSafe",
  "dpnsIsContestedUsername",
  "dpnsIsNameAvailable",
  "dpnsIsNameTombstoned",
  "dpnsIsValidUsername",
  "dpnsResolveName",
  "encryptedPropertyEnvelope",
  "free",
  "maxPrefixInBranches",
  "maxRankedLimit",
  "pubkeyToAddress",
  "rankedAverageScale",
  "refreshIdentityNonce",
  "removeCachedContract",
  "setLogLevel",
  "validateAddress",
  "version",
]);

/**
 * "write", "key" or "read" for a WasmSdk function, or undefined when it is none of these and
 * needs a review. Key material wins over a read name.
 */
export function classifyWasmSdkFunction(name, { writes, keyMaterial }) {
  if (writes.has(name)) return "write";
  if (keyMaterial.has(name)) return "key";
  if (READ_PREFIX.test(name) || REVIEWED_WASM_SDK_READS.has(name)) return "read";
  return undefined;
}

const FACADE_CLASS = /^export class (\w+Facade) \{\n([\s\S]*?)\n\}$/gmu;
const PROPERTY_ASSIGNMENT = /\bthis\.(\w+) = (.*)$/gmu;
const FACADE_INSTANCE = /^new (\w+Facade)\(/u;
// The SDK's own state: its options, its connected WasmSdk and verified context, a facade's SDK.
const STATE_PROPERTIES = new Set(["options", "wasmSdk", "verifiedContext", "sdk"]);
const METHOD_HEAD = /^ {4}(?:async )?(\w+)\(([^()]*)\) \{$/u;
const CONSTRUCTOR = /^ {4}constructor\(sdk\) \{(?: this\.sdk = sdk; \})?$/u;
const FACADE_IMPORT =
  /^import (?:\* as wasm from '\.\.?\/wasm\.js'|\{ \w+Facade \} from '\.\/[\w-]+\.js');$/u;
// EvoSDK's connection setup: the builder and the trusted and verified contexts, no WasmSdk call.
const EVO_SDK_SETUP_CALL =
  /^wasm\.(?:WasmSdkBuilder|WasmTrustedContext|WasmVerifiedContext)\.\w+\($/u;

/**
 * The WasmSdk functions `code` calls through its handles, the names that `handleDeclaration`
 * binds. Each use of a handle but its declaration must call a WasmSdk function on it; a handle
 * passed on or stored throws.
 */
function handleCalls(where, code, handleDeclaration) {
  const handles = [...code.matchAll(handleDeclaration)].map(([, name]) => name);
  const calls = [];
  for (const handle of new Set(handles)) {
    const declarations = handles.filter((name) => name === handle).length;
    const uses = code.match(new RegExp(`(?<![\\w$.])${handle}\\b`, "gu"))?.length ?? 0;
    const found = [...code.matchAll(new RegExp(`(?<![\\w$.])${handle}\\.(\\w+)\\(`, "gu"))];
    if (uses !== found.length + declarations)
      throw new Error(`${where} passes its WasmSdk handle ${handle} on.`);
    calls.push(...found.map(([, name]) => name));
  }
  return { handles: handles.length, calls };
}

/**
 * The WasmSdk statics `code` calls on the `wasm` module. Any other use of the module throws,
 * unless `allowed` accepts it.
 */
function wasmModuleCalls(where, code, allowed) {
  const calls = [];
  for (const [use] of code.matchAll(/(?<![\w$.])wasm\.[\w$.]+(?:\()?/gu)) {
    const statics = /^wasm\.WasmSdk\.(\w+)\($/u.exec(use);
    if (statics !== null) calls.push(statics[1]);
    else if (!allowed(use))
      throw new Error(`${where} reaches the wasm module by an unread route: ${use}`);
  }
  return calls;
}

/**
 * The WasmSdk functions a facade method calls: through the handle that
 * `await this.sdk.getWasmSdkConnected()` returns, or as `wasm.WasmSdk` statics. Any other use of
 * the SDK, the handle or the wasm module is an unread route and throws.
 */
function facadeMethodCalls(where, body) {
  const code = withoutComments(body);
  const { handles, calls } = handleCalls(
    where,
    code,
    /^ {8}const (\w+) = await this\.sdk\.getWasmSdkConnected\(\);$/gmu,
  );
  const sdkUses = code.match(/\bthis\.sdk\b/gu)?.length ?? 0;
  if (sdkUses !== handles) throw new Error(`${where} reaches the SDK by an unread route.`);
  calls.push(...wasmModuleCalls(where, code, (use) => use === "wasm.ensureInitialized("));
  if (calls.length === 0) throw new Error(`${where} calls no WasmSdk function the walk can read.`);
  return calls;
}

function facadeMethods(className, path, body) {
  const methods = [];
  const lines = body.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line !== "" && !line.startsWith("    "))
      throw new Error(`Unread line in ${className} (${path}): ${line.trim()}`);
    // Members start at four spaces; their bodies and comments run deeper.
    if (!/^ {4}\S/u.test(line) || DOC_COMMENT_LINE.test(line)) continue;
    if (CONSTRUCTOR.test(line)) {
      if (!line.endsWith("}")) index = lines.indexOf("    }", index);
      if (index < 0) throw new Error(`The constructor of ${className} (${path}) has no end.`);
      continue;
    }
    const head = METHOD_HEAD.exec(line);
    if (head === null) throw new Error(`Unread member of ${className} (${path}): ${line.trim()}`);
    const end = lines.indexOf("    }", index);
    if (end < 0) throw new Error(`${className}.${head[1]} (${path}) has no end.`);
    methods.push({
      method: head[1],
      calls: facadeMethodCalls(`${className}.${head[1]}`, lines.slice(index + 1, end).join("\n")),
    });
    index = end;
  }
  if (methods.length === 0) throw new Error(`${className} (${path}) has no methods.`);
  return methods;
}

/**
 * Every facade of the Evo SDK, by the property that holds it (`sdk.<property>` or, for a nested
 * facade, `sdk.<parent>.<property>`), with each method's WasmSdk calls. The facade classes must
 * be exactly the classes the SDK and its facades assign to properties.
 */
export function evoSdkFacades(sources) {
  const classes = new Map();
  const properties = new Map();
  for (const [path, source] of sources) {
    for (const [, className, body] of source.matchAll(FACADE_CLASS)) {
      if (classes.has(className)) throw new Error(`Facade class ${className} is defined twice.`);
      classes.set(className, facadeMethods(className, path, body));
      // A facade reaches the wasm module only as the `wasm` namespace the walk reads.
      for (const [line] of source.matchAll(/^import .*$/gmu))
        if (!FACADE_IMPORT.test(line)) throw new Error(`${path} has an unread import: ${line}`);
    }
    if (source.includes("this[")) throw new Error(`${path} sets a computed property.`);
    // A property is the SDK's own state or a facade; a facade built otherwise is unread.
    for (const [, property, value] of source.matchAll(PROPERTY_ASSIGNMENT)) {
      if (STATE_PROPERTIES.has(property)) continue;
      const facade = FACADE_INSTANCE.exec(value)?.[1];
      if (facade === undefined)
        throw new Error(`${path} sets the unread property ${property}: ${value}`);
      if (properties.has(property))
        throw new Error(`Facade property ${property} is assigned twice.`);
      properties.set(property, facade);
    }
  }
  const assigned = new Set(properties.values());
  const unassigned = [...classes.keys()].filter((className) => !assigned.has(className));
  const unread = [...assigned].filter((className) => !classes.has(className));
  if (classes.size === 0 || unassigned.length > 0 || unread.length > 0) {
    throw new Error(
      `The Evo SDK facades do not match their assignments: ${classes.size} classes read, ` +
        `unassigned [${unassigned.join(", ")}], assigned but unread [${unread.join(", ")}].`,
    );
  }
  return new Map(
    [...properties].map(([property, className]) => [property, classes.get(className)]),
  );
}

/**
 * The WasmSdk functions that EvoSDK's own methods call: through a handle that
 * `await this.getWasmSdkConnected()` returns, on `this.wasm` or `this.wasmSdk`, or as
 * `wasm.WasmSdk` statics. Another route to a WasmSdk, a handle passed on or stored, and any use of
 * the wasm module but the connection setup throw.
 */
export function evoSdkClassCalls(sources) {
  const source = sources.get("sdk.js");
  const body =
    source === undefined ? undefined : /^export class EvoSDK \{\n[\s\S]*?\n\}$/mu.exec(source)?.[0];
  if (body === undefined) throw new Error("The Evo SDK has no EvoSDK class in sdk.js.");
  const code = withoutComments(body);
  const { handles, calls } = handleCalls(
    "EvoSDK",
    code,
    /^ +const (\w+) = await this\.getWasmSdkConnected\(\);$/gmu,
  );
  if ((code.match(/\bthis\.getWasmSdkConnected\(/gu)?.length ?? 0) !== handles)
    throw new Error("EvoSDK reaches its WasmSdk by an unread route.");
  // `this.wasm` is the connected WasmSdk: every use calls it. `this.wasmSdk` is also the state.
  const getterUses = code.match(/\bthis\.wasm\b/gu)?.length ?? 0;
  const getterCalls = [...code.matchAll(/\bthis\.wasm\.(\w+)\(/gu)].map(([, name]) => name);
  if (getterUses !== getterCalls.length) throw new Error("EvoSDK passes its connected WasmSdk on.");
  calls.push(...getterCalls);
  calls.push(...[...code.matchAll(/\bthis\.wasmSdk\.(\w+)\(/gu)].map(([, name]) => name));
  calls.push(...wasmModuleCalls("EvoSDK", code, (use) => EVO_SDK_SETUP_CALL.test(use)));
  return calls;
}
