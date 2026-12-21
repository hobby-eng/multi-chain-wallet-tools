import { API } from "typescript/unstable/sync";
import * as ts from "typescript/unstable/ast";
import { installedWasmSdkDeclarations, keyMaterialFunctions } from "./evo-sdk-surface.mjs";

// What the read-only and scan-only boundaries may not do with the pinned Evo SDK:
// - import from it any value but the reviewed ones (`import type` stays free);
// - call a facade method that builds and broadcasts a state transition or takes a private key;
// - call, on any receiver, a WasmSdk function that signs or broadcasts a state transition, or
//   one that takes or makes key material (derived from the installed declarations), and call a
//   key-material name bare unless the file binds it only by a non-SDK import or a function of its
//   own.
// verify-evo-read-only.test.mjs reads the installed SDK and fails on a facade method, WasmSdk
// function or facade these lists do not classify.

/** The values the reviewed sources import from the Evo SDK; everything else stays out. */
export const ALLOWED_EVO_SDK_VALUE_IMPORTS = new Set([
  "EvoSDK",
  "StateTransition",
  "IdentityCreateTransition",
]);

/**
 * The WasmSdk functions that sign or broadcast a state transition, but for `masternodeVote`,
 * which has its own rule: the two proposal facades have reads of that name.
 */
export const LOW_LEVEL_WRITE_METHODS = new Set([
  "addressFundsTransfer",
  "addressFundsWithdraw",
  "addressFundingFromAssetLock",
  "identityCreateFromAddresses",
  "identityCreate",
  "identityTopUp",
  "identityCreditTransfer",
  "identityCreditWithdrawal",
  "identityUpdate",
  "identityUpdateKeyLimits",
  "identityTopUpFromAddresses",
  "identityTransferToAddresses",
  "documentCreate",
  "documentReplace",
  "documentDelete",
  "documentErase",
  "documentTransfer",
  "documentPurchase",
  "documentSetPrice",
  "contractPublish",
  "contractUpdate",
  "contractBanUser",
  "contractUnbanUser",
  "contractSuspendUser",
  "contractUnsuspendUser",
  "contractWarnUser",
  "contractClearUserWarnings",
  "contractDeleteDocument",
  "contractDeleteSettledDocument",
  "contractApproveTeamAction",
  "contractRestoreDocument",
  "contractChangeDocumentFields",
  "contractClaimFees",
  "tokenMint",
  "tokenBurn",
  "tokenTransfer",
  "tokenFreeze",
  "tokenUnfreeze",
  "tokenDestroyFrozen",
  "tokenEmergencyAction",
  "tokenSetPrice",
  "tokenDirectPurchase",
  "tokenClaim",
  "tokenConfigUpdate",
  "dpnsRegisterName",
  "dpnsDeleteName",
  "dpnsTombstoneName",
  "decisionProposalVote",
  "multipleChoiceProposalVote",
  "broadcastStateTransition",
  "broadcastAndWait",
  "broadcastAndWaitForAffectedState",
]);

/** The facade methods that build and broadcast a state transition, by facade property name. */
export const FACADE_WRITE_METHODS = new Map([
  [
    "addresses",
    new Set([
      "transfer",
      "withdraw",
      "topUpIdentity",
      "transferFromIdentity",
      "fundFromAssetLock",
      "createIdentity",
    ]),
  ],
  [
    "identities",
    new Set(["create", "creditTransfer", "creditWithdrawal", "topUp", "update", "updateKeyLimits"]),
  ],
  [
    "documents",
    new Set(["create", "replace", "delete", "erase", "transfer", "purchase", "setPrice"]),
  ],
  [
    "contracts",
    new Set([
      "publish",
      "update",
      "banUser",
      "unbanUser",
      "suspendUser",
      "unsuspendUser",
      "warnUser",
      "clearUserWarnings",
      "moderatorDeleteDocument",
      "moderatorDeleteSettledDocument",
      "moderatorApproveTeamAction",
      "moderatorRestoreDocument",
      "moderatorChangeDocumentFields",
      "claimFees",
    ]),
  ],
  [
    "tokens",
    new Set([
      "mint",
      "burn",
      "transfer",
      "freeze",
      "unfreeze",
      "destroyFrozen",
      "emergencyAction",
      "setPrice",
      "directPurchase",
      "claim",
      "configUpdate",
    ]),
  ],
  ["dpns", new Set(["registerName", "deleteName", "tombstoneName"])],
  ["voting", new Set(["masternodeVote"])],
  ["decisionProposals", new Set(["vote"])],
  // decisionProposals.multipleChoice
  ["multipleChoice", new Set(["vote"])],
  [
    "stateTransitions",
    new Set(["broadcastStateTransition", "broadcastAndWait", "broadcastAndWaitForAffectedState"]),
  ],
]);

const MASTERNODE_VOTE = "masternodeVote";

/** Every WasmSdk function that signs or broadcasts a state transition. */
export const WASM_SDK_WRITES = new Set([...LOW_LEVEL_WRITE_METHODS, MASTERNODE_VOTE]);

/** The facades whose `masternodeVote` reads a masternode's recorded vote. */
export const MASTERNODE_VOTE_READ_FACADES = new Set(["decisionProposals", "multipleChoice"]);

/** The facade methods that take a private key, by facade property name. */
export const SECRET_CAPABLE_FACADE_METHODS = new Map([
  ["encryptedFor", new Set(["encrypt", "decrypt"])],
  ["moderationCharters", new Set(["buildJoinRequest", "buildResignationRequest"])],
  ["privateDocuments", new Set(["sealContactRequest", "scanContactRequests"])],
]);

/**
 * The key-material functions besides the writes that the derivation found when the pinned SDK was
 * reviewed. A derivation that misses one has lost track of the SDK's declarations.
 */
export const REVIEWED_KEY_MATERIAL_FUNCTIONS = new Set([
  "buildModerationJoinRequest",
  "buildModerationResignationRequest",
  "decryptDocumentProperty",
  "deriveDashpayContactKey",
  "deriveKeyFromSeedPhrase",
  "deriveKeyFromSeedWithExtendedPath",
  "deriveKeyFromSeedWithPath",
  "encryptDocumentProperty",
  "generateKeyPair",
  "generateKeyPairs",
  "generateMnemonic",
  "generateTestIdentityKeys",
  "keyPairFromHex",
  "keyPairFromWif",
  "mnemonicToSeed",
  "scanPrivateContactRequests",
  "sealPrivateContactRequest",
  "signMessage",
  "validateMnemonic",
  "xprvToXpub",
]);

/** The key-material functions of wasm-sdk declarations; throws when a reviewed one is missing. */
export function checkedKeyMaterialFunctions(declarations) {
  const functions = keyMaterialFunctions(declarations);
  const missing = [...REVIEWED_KEY_MATERIAL_FUNCTIONS].filter((name) => !functions.has(name));
  if (missing.length > 0)
    throw new Error(
      `The key-material derivation no longer finds ${missing.join(", ")} in the Evo SDK's ` +
        "declarations; review how they changed.",
    );
  return functions;
}

const keyMaterialByRoot = new Map();

/** The WasmSdk functions of the installed SDK that take or make key material. */
export function evoKeyMaterialFunctions(root) {
  let functions = keyMaterialByRoot.get(root);
  if (functions === undefined) {
    functions = checkedKeyMaterialFunctions(installedWasmSdkDeclarations(root));
    keyMaterialByRoot.set(root, functions);
  }
  return functions;
}

/**
 * "package" when a literal module name names an Evo SDK package, "path" when it is a path into
 * node_modules/@dashevo (pnpm's store spells it `@dashevo+`), otherwise undefined.
 */
function evoModuleKind(node) {
  if (node === undefined || !(ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)))
    return undefined;
  if (/^@dashevo\/(?:evo|wasm)-sdk(?:\/|$)/u.test(node.text)) return "package";
  if (/(?:^|\/)node_modules\/(?:.*\/)?@dashevo[/+]/u.test(node.text)) return "path";
  return undefined;
}

function isEvoModuleSpecifier(node) {
  return evoModuleKind(node) !== undefined;
}

function staticString(node, strings) {
  node = transparentExpression(node);
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isIdentifier(node)) return strings.get(node.text);
  return undefined;
}

function transparentExpression(node) {
  while (
    ts.isParenthesizedExpression(node) ||
    ts.isNonNullExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isTypeAssertion(node) ||
    ts.isSatisfiesExpression(node)
  ) {
    node = node.expression;
  }
  return node;
}

function expressionPath(node, aliases, strings) {
  node = transparentExpression(node);
  if (ts.isIdentifier(node)) return aliases.get(node.text) ?? [node.text];
  if (ts.isPropertyAccessExpression(node)) {
    const base = expressionPath(node.expression, aliases, strings);
    return base === undefined ? undefined : [...base, node.name.text];
  }
  if (ts.isElementAccessExpression(node)) {
    const base = expressionPath(node.expression, aliases, strings);
    const property =
      node.argumentExpression === undefined
        ? undefined
        : staticString(node.argumentExpression, strings);
    return base === undefined || property === undefined ? undefined : [...base, property];
  }
  return undefined;
}

function recordBinding(binding, path, aliases) {
  if (ts.isIdentifier(binding)) {
    aliases.set(binding.text, path);
    return;
  }
  for (const element of binding.elements) {
    // The pinned TS native API represents array holes as nameless BindingElements.
    if (
      ts.isOmittedExpression(element) ||
      (ts.isArrayBindingPattern(binding) && element.name === undefined)
    )
      continue;
    if (element.dotDotDotToken !== undefined) continue;
    const property =
      element.propertyName === undefined
        ? ts.isIdentifier(element.name)
          ? element.name.text
          : undefined
        : ts.isIdentifier(element.propertyName) ||
            ts.isStringLiteral(element.propertyName) ||
            ts.isNoSubstitutionTemplateLiteral(element.propertyName)
          ? element.propertyName.text
          : undefined;
    if (property !== undefined) recordBinding(element.name, [...path, property], aliases);
  }
}

/** Records the aliases an assignment `target = <path>` makes, destructuring included. */
function recordAssignment(target, path, aliases) {
  target = transparentExpression(target);
  if (ts.isIdentifier(target)) aliases.set(target.text, path);
  if (!ts.isObjectLiteralExpression(target)) return;
  for (const property of target.properties) {
    if (ts.isShorthandPropertyAssignment(property))
      aliases.set(property.name.text, [...path, property.name.text]);
    else if (
      ts.isPropertyAssignment(property) &&
      (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
    )
      recordAssignment(property.initializer, [...path, property.name.text], aliases);
  }
}

/** The names a binding pattern binds. */
function boundNames(name) {
  if (name === undefined || ts.isOmittedExpression(name)) return [];
  if (ts.isIdentifier(name)) return [name.text];
  return name.elements.flatMap((element) =>
    ts.isOmittedExpression(element) ? [] : boundNames(element.name),
  );
}

/** The names an assignment target sets, destructuring included. */
function assignedNames(target) {
  target = transparentExpression(target);
  if (ts.isIdentifier(target)) return [target.text];
  if (ts.isBinaryExpression(target)) return assignedNames(target.left);
  if (ts.isSpreadElement(target) || ts.isSpreadAssignment(target))
    return assignedNames(target.expression);
  if (ts.isArrayLiteralExpression(target)) return target.elements.flatMap(assignedNames);
  if (!ts.isObjectLiteralExpression(target)) return [];
  return target.properties.flatMap((property) => {
    if (ts.isShorthandPropertyAssignment(property)) return [property.name.text];
    if (ts.isPropertyAssignment(property)) return assignedNames(property.initializer);
    return ts.isSpreadAssignment(property) ? assignedNames(property.expression) : [];
  });
}

const isAssignment = (node) =>
  ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken;

/**
 * The names of a source file that it binds only as its own functions: by imports from modules
 * other than the Evo SDK, and by function declarations or function-valued variables. A name also
 * bound another way (a parameter, a loop variable, a destructuring, an assignment) is not one.
 */
function ownFunctionNames(sourceFile) {
  const kinds = new Map();
  const mark = (names, own) => {
    for (const name of names) kinds.set(name, (kinds.get(name) ?? true) && own);
  };
  function visit(node) {
    if (ts.isImportDeclaration(node) && node.importClause !== undefined) {
      const own = !isEvoModuleSpecifier(node.moduleSpecifier);
      const { name, namedBindings } = node.importClause;
      if (name !== undefined) mark([name.text], own);
      if (namedBindings !== undefined && ts.isNamespaceImport(namedBindings))
        mark([namedBindings.name.text], own);
      if (namedBindings !== undefined && ts.isNamedImports(namedBindings))
        mark(
          namedBindings.elements.map((element) => element.name.text),
          own,
        );
    } else if (ts.isImportEqualsDeclaration(node)) {
      mark([node.name.text], !isEvoImportNode(node));
    } else if ((ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) && node.name) {
      mark([node.name.text], true);
    } else if (ts.isVariableDeclaration(node)) {
      const value = node.initializer && transparentExpression(node.initializer);
      const isFunction = value && (ts.isArrowFunction(value) || ts.isFunctionExpression(value));
      mark(boundNames(node.name), ts.isIdentifier(node.name) && isFunction === true);
    } else if (
      ts.isParameterDeclaration(node) ||
      ts.isClassDeclaration(node) ||
      ts.isClassExpression(node)
    ) {
      mark(boundNames(node.name), false);
    } else if (isAssignment(node)) {
      mark(assignedNames(node.left), false);
    } else if (
      (ts.isForOfStatement(node) || ts.isForInStatement(node)) &&
      !ts.isVariableDeclarationList(node.initializer)
    ) {
      mark(assignedNames(node.initializer), false);
    }
    node.forEachChild(visit);
  }
  visit(sourceFile);
  return new Set([...kinds].filter(([, own]) => own).map(([name]) => name));
}

function describeWrite(path, keyMaterial, ownFunctions) {
  const method = path.at(-1);
  if (method === undefined) return undefined;
  const receiver = path.at(-2);
  if (receiver !== undefined && SECRET_CAPABLE_FACADE_METHODS.get(receiver)?.has(method) === true) {
    return `secret-capable ${receiver}.${method} facade`;
  }
  if (LOW_LEVEL_WRITE_METHODS.has(method)) return `low-level state-transition method ${method}`;
  if (receiver !== undefined && FACADE_WRITE_METHODS.get(receiver)?.has(method) === true) {
    return `write-capable ${receiver}.${method} facade`;
  }
  if (method === MASTERNODE_VOTE) {
    return MASTERNODE_VOTE_READ_FACADES.has(receiver)
      ? undefined
      : `low-level state-transition method ${MASTERNODE_VOTE}`;
  }
  // A bare call of such a name may be the file's own function, as the Scanner's mnemonicToSeed.
  if (keyMaterial.has(method) && (receiver !== undefined || !ownFunctions.has(method))) {
    return `key-material WasmSdk function ${method}`;
  }
  return undefined;
}

/**
 * The refused parts of an import, re-export or import-equals declaration of the Evo SDK, each
 * with its reason; none when the declaration is allowed.
 */
function describeEvoImport(node) {
  const specifier = ts.isImportEqualsDeclaration(node)
    ? node.moduleReference.expression
    : node.moduleSpecifier;
  if (evoModuleKind(specifier) === "path") return [[node, "import of the Evo SDK by a file path"]];
  if (ts.isImportDeclaration(node)) {
    const clause = node.importClause;
    if (clause === undefined || clause.phaseModifier === ts.SyntaxKind.TypeKeyword) return [];
    const refused = [];
    if (clause.name !== undefined) refused.push([clause.name, "default import from the Evo SDK"]);
    const bindings = clause.namedBindings;
    if (bindings !== undefined && ts.isNamespaceImport(bindings))
      refused.push([bindings, "namespace import of the Evo SDK"]);
    if (bindings !== undefined && ts.isNamedImports(bindings)) {
      for (const element of bindings.elements) {
        const imported = element.propertyName?.text ?? element.name.text;
        if (!element.isTypeOnly && !ALLOWED_EVO_SDK_VALUE_IMPORTS.has(imported))
          refused.push([
            element,
            `value import of ${imported} from the Evo SDK, outside the reviewed allowlist`,
          ]);
      }
    }
    return refused;
  }
  if (ts.isExportDeclaration(node))
    return node.isTypeOnly ? [] : [[node, "re-export of the Evo SDK"]];
  return node.isTypeOnly ? [] : [[node, "import-equals declaration of the Evo SDK"]];
}

function isEvoImportNode(node) {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
    return isEvoModuleSpecifier(node.moduleSpecifier);
  return (
    ts.isImportEqualsDeclaration(node) &&
    ts.isExternalModuleReference(node.moduleReference) &&
    isEvoModuleSpecifier(node.moduleReference.expression)
  );
}

/** A dynamic `import()` or `require()` of the Evo SDK, which the allowlist cannot read. */
function isDynamicEvoImport(node) {
  const callee = node.expression;
  const loads =
    callee.kind === ts.SyntaxKind.ImportKeyword ||
    (ts.isIdentifier(callee) && callee.text === "require");
  return loads && isEvoModuleSpecifier(node.arguments[0]);
}

/**
 * The paths a call reaches: its callee, the function under `.call`, `.apply` or `.bind`, and the
 * function `Reflect.apply` is given.
 */
function calledPaths(node, aliases, strings) {
  const path = expressionPath(node.expression, aliases, strings);
  if (path === undefined) return [];
  const [first, second] = path;
  if (path.length === 2 && first === "Reflect" && second === "apply") {
    const target = node.arguments[0];
    const targetPath = target === undefined ? undefined : expressionPath(target, aliases, strings);
    return targetPath === undefined ? [] : [targetPath];
  }
  if (path.length > 1 && ["call", "apply", "bind"].includes(path.at(-1)))
    return [path, path.slice(0, -1)];
  return [path];
}

function findInSourceFile(sourceFile, keyMaterial) {
  const ownFunctions = ownFunctionNames(sourceFile);
  const aliases = new Map();
  const strings = new Map();
  const findings = [];

  function report(node, description) {
    const location = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    findings.push({
      path: sourceFile.fileName,
      line: location.line + 1,
      column: location.character + 1,
      description,
    });
  }

  function visit(node) {
    if (isEvoImportNode(node))
      for (const [where, description] of describeEvoImport(node)) report(where, description);
    if (ts.isVariableDeclaration(node) && node.initializer !== undefined) {
      if (ts.isIdentifier(node.name)) {
        const value = staticString(node.initializer, strings);
        if (value !== undefined) strings.set(node.name.text, value);
      }
      const path = expressionPath(node.initializer, aliases, strings);
      if (path !== undefined) recordBinding(node.name, path, aliases);
    }
    if (isAssignment(node)) {
      const path = expressionPath(node.right, aliases, strings);
      if (path !== undefined) recordAssignment(node.left, path, aliases);
    }
    if (ts.isCallExpression(node)) {
      if (isDynamicEvoImport(node)) report(node, "dynamic import of the Evo SDK");
      for (const path of calledPaths(node, aliases, strings)) {
        const description = describeWrite(path, keyMaterial, ownFunctions);
        if (description !== undefined) {
          report(node.expression, description);
          break;
        }
      }
    }
    node.forEachChild(visit);
  }

  visit(sourceFile);
  return findings;
}

/** Every refused Evo SDK import and call in the given sources; `cwd` is the repository root. */
export function findEvoWriteCalls(paths, cwd = process.cwd()) {
  const keyMaterial = evoKeyMaterialFunctions(cwd);
  const api = new API({ cwd });
  try {
    const snapshot = api.updateSnapshot({ openFiles: paths });
    try {
      return paths.flatMap((path) => {
        const project = snapshot.getDefaultProjectForFile(path);
        const sourceFile = project?.program.getSourceFile(path);
        if (sourceFile === undefined)
          throw new Error(`TypeScript could not parse reviewed source ${path}.`);
        return findInSourceFile(sourceFile, keyMaterial);
      });
    } finally {
      snapshot.dispose();
    }
  } finally {
    api.close();
  }
}

/**
 * Refuses the sources at `paths` when one imports an unreviewed value of the Evo SDK or calls an
 * SDK operation that signs, broadcasts or handles key material; the error names `boundaryName` and
 * the place of the first finding.
 */
export function assertEvoSdkReadOnly(paths, boundaryName, cwd = process.cwd()) {
  const finding = findEvoWriteCalls(paths, cwd)[0];
  if (finding !== undefined) {
    throw new Error(
      `${boundaryName} crosses its read-only/scan-only boundary through a ${finding.description} ` +
        `at ${finding.path}:${finding.line}:${finding.column}.`,
    );
  }
}
