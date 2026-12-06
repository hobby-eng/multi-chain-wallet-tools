// The entry module of every browser bundle the tool builds make, and what its place requires
// (CORE-55):
//
// - A top-level page starts its tool only behind the framing guard
//   (packages/shared-ui/src/top-level-guard.ts), which it imports under its own name and in the
//   exact spellings the entries use: its last statement is `if (startsOnlyAtTopLevel()) …`,
//   no other statement names startsOnlyAtTopLevel, and every statement before it is an import of
//   names, a function declaration or a declaration of one constant whose value is a literal value: a
//   string, a number, true, false or null, or an array or object of such values with plain keys, the
//   forms the entries use. Any other form is refused, since one that calls nothing can still act (an
//   assignment, a class's static block, a getter, a spread, a template's coercion). Any other import
//   is a bare one (`import "…";`), which loads a module for what it does, and is the fetch
//   allowlist's or the transport removal's alone. Every imported module is evaluated before the
//   guard, so none may act when it is imported: start a tool, open a worker, add a listener. This
//   gate reads the entry only; review holds the modules to it.
// - In a build with Dash, whose CSP keeps `connect-src https:`, an entry that can fetch imports
//   packages/network-boundary/src/build-fetch-allowlist.ts first, so that the build's fetch
//   allowlist holds, and the other transports are gone, before any other module is evaluated.
//   The import's specifier, read as the string it spells, is compared with the exact spellings the
//   entries use: the module's path under the build's root, or its package alias.
// - A page or frame that holds secrets (`holdsSecrets`: the Deriver's and the Inspector's pages,
//   the Scanner's vault, the Viewer's Orchard boundary), whose CSP is `connect-src 'none'`, imports
//   packages/network-boundary/src/remove-transports.ts first, so that WebRTC, which no directive
//   covers, and the other transports are gone before any other module is evaluated.
// - A frame that a page builds itself (the Scanner's vault, the Viewer's Orchard boundary) is
//   framed on purpose and connects nowhere; a worker has no document. Neither takes the guard.
//
// Build scripts take every bundle's entry from browserEntry, which refuses an entry that lacks what
// its place requires; entry-modules.test.mjs checks the entries of both editions and that no script
// spreading BROWSER_BUNDLE names an entry of its own.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { transformSync } from "esbuild";
import { activityViewerEntry, orchardBoundaryEntry } from "./activity-viewer-composition.mjs";
import { getToolBuild } from "./build-profiles.mjs";
import { discoveryAppEntry, discoveryNetworkWorkerEntry } from "./discovery-composition.mjs";
import { selectedUiEntry, selectedWorkerEntry } from "./key-derivation-composition.mjs";

const WORKERS = "apps/key-derivation/src/workers";
/** The framing guard's module, in its source path under the build's root, and its package alias. */
const GUARD_FILE = "packages/shared-ui/src/top-level-guard.ts";
const GUARD_ALIAS = "@ckd/ui/top-level-guard.js";
const GUARD_NAME = "startsOnlyAtTopLevel";
/** The fetch allowlist's module, in its source path under the build's root. */
const ALLOWLIST_FILE = "packages/network-boundary/src/build-fetch-allowlist.ts";
/** The same module as the Scanner shell's own source names it, through its package alias. */
const ALLOWLIST_ALIAS = "@ckd/network-boundary/build-fetch-allowlist.js";
/** The transport removal of the pages and frames that hold secrets, and its package alias. */
const REMOVAL_FILE = "packages/network-boundary/src/remove-transports.ts";
const REMOVAL_ALIAS = "@ckd/network-boundary/remove-transports.js";
const GUARDED_START = `if (${GUARD_NAME}())`;
/** A string literal as esbuild prints one, in double or single quotes, with its escapes. */
const STRING_LITERAL = String.raw`"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'`;
/**
 * An import of names: a default, a namespace or a list of names (captured), then its `from` clause
 * and specifier (captured), with or without an attributes clause. Every other import statement is a
 * bare import, whatever its spelling.
 */
const NAMES_IMPORT = new RegExp(
  String.raw`^import\s+(?:[\w$]+\s*,\s*)?(?:\{([^}]*)\}|\*\s*as\s+[\w$]+|[\w$]+)\s*from\s*(${STRING_LITERAL})\s*(?:(?:with|assert)\s*\{(?:[^{}"']|${STRING_LITERAL})*\}\s*)?;$`,
  "su",
);
/** A bare import without an attributes clause, its specifier captured. */
const BARE_IMPORT = new RegExp(String.raw`^import\s*(${STRING_LITERAL})\s*;$`, "su");
/** An identifier as esbuild prints one, any letter of an identifier included (café). */
const IDENTIFIER = String.raw`[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D]*`;
/** The start of a declaration of one constant, up to its `=`. */
const DECLARATION_HEAD = new RegExp(String.raw`^const\s+${IDENTIFIER}\s*=`, "u");
/** A literal at the start of a text: a string, a number as esbuild prints one, true, false, null. */
const LITERAL = new RegExp(
  String.raw`^(?:${STRING_LITERAL}|-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|true\b|false\b|null\b)`,
  "u",
);
/** A plain key of an object at the start of a text, an identifier or a string, and its colon. */
const PLAIN_KEY = new RegExp(String.raw`^(?:${STRING_LITERAL}|${IDENTIFIER})\s*:`, "u");

/**
 * Every bundle of each tool build: where it runs (`page`, `frame` or `worker`), whether it can
 * fetch under the build's CSP (`fetches`), and its entry for a build context `{ root, profile,
 * options }`: a generated `source`, or a `file` from the repository root.
 */
export const TOOL_ENTRIES = Object.freeze({
  "key-derivation": {
    "derivation-worker": {
      place: "worker",
      entry: ({ root, profile, options }) => ({
        source: selectedWorkerEntry(root, profile, options),
      }),
    },
    "mnemocode-search-worker": {
      place: "worker",
      entry: () => ({ file: `${WORKERS}/mnemocode-search-worker.ts` }),
    },
    "wallet-check-draw-worker": {
      place: "worker",
      entry: () => ({ file: `${WORKERS}/wallet-check-draw-worker.ts` }),
    },
    "slip39-worker": { place: "worker", entry: () => ({ file: `${WORKERS}/slip39-worker.ts` }) },
    page: {
      place: "page",
      holdsSecrets: true,
      entry: ({ root }) => ({ source: selectedUiEntry(root) }),
    },
  },
  "psbt-inspector": {
    page: {
      place: "page",
      holdsSecrets: true,
      entry: ({ profile }) => ({ file: getToolBuild(profile, "psbt-inspector").entryPoint }),
    },
  },
  "activity-viewer": {
    page: {
      place: "page",
      fetches: true,
      entry: ({ root, options }) => ({ source: activityViewerEntry(root, options) }),
    },
    "orchard-boundary": {
      place: "frame",
      holdsSecrets: true,
      entry: ({ root }) => ({ source: orchardBoundaryEntry(root) }),
    },
  },
  "discovery-scanner": {
    "network-worker": {
      place: "worker",
      fetches: true,
      entry: ({ root, options }) => ({ source: discoveryNetworkWorkerEntry(root, options) }),
    },
    vault: {
      place: "frame",
      holdsSecrets: true,
      entry: ({ root, options }) => ({ source: discoveryAppEntry(root, options) }),
    },
    shell: {
      place: "page",
      fetches: true,
      entry: () => ({ file: "apps/discovery-scanner/src/shell.ts" }),
    },
  },
});

/**
 * esbuild's entry settings for the bundle `name` of `toolId` in `context` ({ root, profile,
 * options }): `{ stdin }` for a generated entry, `{ entryPoints }` for a file. Refuses an entry
 * that is not declared in TOOL_ENTRIES or lacks what its place requires.
 */
export function browserEntry(context, toolId, name) {
  const declared = TOOL_ENTRIES[toolId]?.[name];
  if (declared === undefined) throw new Error(`${toolId} declares no entry module named ${name}.`);
  const entry = declared.entry(context);
  const source = entry.source ?? readFileSync(resolve(context.root, entry.file), "utf8");
  assertEntryModule(source, declared, context, `${toolId} ${name}`);
  return entry.file === undefined
    ? { stdin: { contents: source, loader: "ts", resolveDir: context.root } }
    : { entryPoints: [entry.file] };
}

/**
 * Refuses the entry module `source` when it lacks what `declared` ({ place, fetches, holdsSecrets })
 * requires in the build `context` ({ root, options }), with or without Dash. `label` names the entry
 * in a refusal.
 */
export function assertEntryModule(source, declared, context, label) {
  // esbuild prints a non-ASCII character of a specifier as itself, which stringValue reads; its
  // default escapes Latin-1 and astral characters in forms that JSON does not read.
  const statements = topLevelStatements(
    transformSync(source, { loader: "ts", format: "esm", charset: "utf8" }).code,
  );
  const allowlist = (statement) => isAllowlistImport(statement, context.root);
  if (declared.fetches && context.options.hasCoin("dash") && !allowlist(statements[0] ?? ""))
    throw new Error(
      `${label} does not install the build's fetch allowlist with its first import (${ALLOWLIST_FILE}).`,
    );
  if (declared.holdsSecrets === true && !isRemovalImport(statements[0] ?? "", context.root))
    throw new Error(
      `${label} does not remove the other transports with its first import (${REMOVAL_FILE}).`,
    );
  if (declared.place === "page") assertGuardedStart(statements, context.root, label);
}

function assertGuardedStart(statements, root, label) {
  const guard = (statement) => isGuardImport(statement, root);
  if (!statements.some(guard))
    throw new Error(
      `${label} does not import ${GUARD_NAME} from ${GUARD_FILE} under its own name.`,
    );
  const start = statements.at(-1) ?? "";
  if (!start.startsWith(GUARDED_START) || statements.join("\n").split(GUARDED_START).length !== 2)
    throw new Error(
      `${label} does not start its tool once, as its last statement, ${GUARDED_START}.`,
    );
  if (/^(?:\}\s*)?else\b/mu.test(start))
    throw new Error(`${label} starts something inside a frame too: its guard has an else branch.`);
  const before = statements.slice(0, -1);
  // Another binding of the name, or a use of the guard's, could answer the guard's call itself.
  // The name is looked for in the whole statement, its strings included.
  const shadow = before.find(
    (statement) =>
      !guard(statement) && new RegExp(String.raw`\b${GUARD_NAME}\b`, "u").test(statement),
  );
  if (shadow !== undefined)
    throw new Error(
      `${label} names ${GUARD_NAME} outside its import and its guarded start: ${shadow.split("\n")[0]}`,
    );
  const early = before.find(
    (statement) =>
      !declaresOnly(statement) &&
      !isAllowlistImport(statement, root) &&
      !isRemovalImport(statement, root),
  );
  if (early !== undefined)
    throw new Error(
      `${label} runs code before its framing guard: ${early.split("\n")[0]} (a page entry declares only functions and constants of literal values before ${GUARDED_START}).`,
    );
}

/**
 * Whether `statement` declares something without running code: an import of names, a function, a
 * constant whose value is a literal value (declaresLiteral). Any other import, a bare one with or
 * without an attributes clause, runs its module.
 */
function declaresOnly(statement) {
  if (/^import\b/u.test(statement)) return NAMES_IMPORT.test(statement);
  if (/^(?:async\s+)?function[\s*]/u.test(statement)) return true;
  return declaresLiteral(statement);
}

/** Whether `statement` declares one constant whose value is a literal value (literalValueEnd). */
function declaresLiteral(statement) {
  const head = DECLARATION_HEAD.exec(statement)?.[0];
  if (head === undefined) return false;
  const end = literalValueEnd(statement, head.length);
  return end >= 0 && /^\s*;$/u.test(statement.slice(end));
}

/** The index after the white space of `text` from `at`. */
function afterSpace(text, at) {
  let next = at;
  while (/\s/u.test(text[next] ?? "")) next += 1;
  return next;
}

/**
 * Where the literal value at `start` of `text` ends: a literal (LITERAL), or an array or object of
 * literal values whose keys are plain (PLAIN_KEY); -1 for any other form.
 */
function literalValueEnd(text, start) {
  const at = afterSpace(text, start);
  if (text[at] === "[") return literalListEnd(text, at + 1, "]");
  if (text[at] === "{") return literalListEnd(text, at + 1, "}");
  const literal = LITERAL.exec(text.slice(at))?.[0];
  return literal === undefined ? -1 : at + literal.length;
}

/** Where the elements (or, up to `}`, the properties) from `start` and their `close` end, or -1. */
function literalListEnd(text, start, close) {
  let at = afterSpace(text, start);
  while (text[at] !== close) {
    if (close === "}") {
      const key = PLAIN_KEY.exec(text.slice(at))?.[0];
      if (key === undefined) return -1;
      at += key.length;
    }
    at = literalValueEnd(text, at);
    if (at < 0) return -1;
    at = afterSpace(text, at);
    if (text[at] === ",") at = afterSpace(text, at + 1);
    else if (text[at] !== close) return -1;
  }
  return at + 1;
}

/**
 * The string that `literal`, a string literal as esbuild prints it, spells: its escapes read, a
 * non-ASCII character and a backslash included. A single-quoted literal is read as JSON once its
 * quotes are swapped. An escape that JSON does not read gives undefined, which matches no spelling.
 */
function stringValue(literal) {
  const body = literal.slice(1, -1);
  const json = literal.startsWith("'")
    ? body.replace(/\\'|"/gu, (match) => (match === '"' ? '\\"' : "'"))
    : body;
  try {
    return JSON.parse(`"${json}"`);
  } catch {
    return undefined;
  }
}

/** Whether `specifier` spells `file` under `root` or `alias`, exactly. */
function spells(specifier, root, file, alias) {
  return specifier === resolve(root, file) || specifier === alias;
}

/**
 * Whether `statement` is the fetch allowlist's bare import, without an attributes clause and
 * spelled exactly as the entries spell it: its source path under `root`, or its package alias.
 */
function isAllowlistImport(statement, root) {
  const literal = BARE_IMPORT.exec(statement)?.[1];
  return (
    literal !== undefined && spells(stringValue(literal), root, ALLOWLIST_FILE, ALLOWLIST_ALIAS)
  );
}

/**
 * Whether `statement` is the transport removal's bare import, without an attributes clause and
 * spelled exactly as the entries spell it: its source path under `root`, or its package alias.
 */
function isRemovalImport(statement, root) {
  const literal = BARE_IMPORT.exec(statement)?.[1];
  return literal !== undefined && spells(stringValue(literal), root, REMOVAL_FILE, REMOVAL_ALIAS);
}

/**
 * Whether `statement` imports startsOnlyAtTopLevel under its own name from the framing guard's
 * module, spelled exactly as the entries spell it: its source path under `root`, or its alias.
 */
function isGuardImport(statement, root) {
  const [, names, literal] = NAMES_IMPORT.exec(statement) ?? [];
  return (
    names !== undefined &&
    literal !== undefined &&
    spells(stringValue(literal), root, GUARD_FILE, GUARD_ALIAS) &&
    names.split(",").some((name) => name.trim() === GUARD_NAME)
  );
}

/**
 * The top-level statements of esbuild's printed JavaScript, which starts each of them in the first
 * column and indents, closes with a bracket or starts with the keyword `else` every line that
 * continues one. An identifier that begins with those letters (`else$`, `elseé`) starts a statement.
 */
function topLevelStatements(javascript) {
  const statements = [];
  for (const line of javascript.split("\n")) {
    if (line.trim() === "") continue;
    if (/^(?:[\s})\]]|else(?![\p{ID_Continue}$\u200C\u200D]))/u.test(line) && statements.length > 0)
      statements.push(`${statements.pop()}\n${line}`);
    else statements.push(line);
  }
  return statements;
}
