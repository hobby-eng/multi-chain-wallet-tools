// CORE-20: every declaration that another package, application or program imports has a doc
// comment. The check follows each import that crosses from one unit (moduleOwner) into another,
// through re-exports, to the declaration it names, and asks the compiler for that declaration's
// documentation: a `/** … */` comment with text, not only tags.
import { relative } from "node:path";
import { SymbolFlags } from "typescript/unstable/sync";
import * as ts from "typescript/unstable/ast";
import { moduleOwner, resolveModules } from "./module-graph.mjs";
import { VendoredMhfePackage } from "./vendored-mhfe-package.mjs";

/** Stands for every export of a module, where the importing code does not name the ones it uses. */
const EVERY_EXPORT = Symbol("every export");
/** Tests and their helpers, which import what they check; they are not the API's callers. */
const TEST_SOURCE = /(?:^|\/)(?:tests?|browser-cases|browser-regressions)\//u;
/**
 * The MHFE browser package, vendored byte for byte under its pinned hashes: its documentation is
 * MHFE's own, like that of an installed package.
 */
const VENDORED = [`${VendoredMhfePackage.DIRECTORY}/`];

/**
 * The declarations that `paths` (absolute) import across units under the root `cwd` and that have
 * no doc comment, sorted by place: `{ declaration, name, importers }`, where `declaration` is
 * `path:line` relative to `cwd`, `name` the declared name (`default` for an anonymous default
 * export) and `importers` the `path:line` of each import that reaches it. An import of a name the
 * module does not export is left to the compiler.
 */
export function undocumentedImports(paths, cwd) {
  const found = new Map();
  const exportsByProject = new Map();
  resolveModules(paths, cwd, ({ file, project, sourceFile, references }) => {
    const importer = relativePath(cwd, file);
    if (TEST_SOURCE.test(importer)) return;
    const exports = exportsByProject.get(project.id) ?? new ModuleExports(project.checker);
    exportsByProject.set(project.id, exports);
    for (const { node, target, module } of references) {
      if (target === undefined || module === undefined) continue;
      const owner = moduleOwner(relativePath(cwd, target));
      if (owner === undefined || owner === moduleOwner(importer)) continue;
      const place = `${importer}:${lineOf(sourceFile, node.getStart(sourceFile))}`;
      for (const symbol of exports.named(module, importedNames(node, sourceFile))) {
        const declaration = undocumented(project, symbol, cwd);
        if (declaration === undefined) continue;
        const key = `${declaration.declaration} ${declaration.name}`;
        const entry = found.get(key) ?? { ...declaration, importers: [] };
        if (!entry.importers.includes(place)) entry.importers.push(place);
        found.set(key, entry);
      }
    }
  });
  return [...found.values()].sort((a, b) =>
    a.declaration.localeCompare(b.declaration, "en", { numeric: true }),
  );
}

/** The exports of the modules a project imports, each followed through its re-exports. */
class ModuleExports {
  #checker;
  #tables = new Map();

  constructor(checker) {
    this.#checker = checker;
  }

  /** The declared symbols that `names` (or EVERY_EXPORT) of `module` name, without duplicates. */
  named(module, names) {
    const table = this.#table(module);
    const symbols =
      names === EVERY_EXPORT ? [...table.values()] : names.map((name) => table.get(name));
    return [...new Set(symbols.filter((symbol) => symbol !== undefined))];
  }

  #table(module) {
    let table = this.#tables.get(module.id);
    if (table === undefined) {
      table = new Map();
      for (const symbol of this.#checker.getExportsOfModule(module)) {
        const declared =
          (symbol.flags & SymbolFlags.Alias) === 0
            ? symbol
            : this.#checker.getAliasedSymbol(symbol);
        if (!this.#checker.isUnknownSymbol(declared)) table.set(symbol.name, declared);
      }
      this.#tables.set(module.id, table);
    }
    return table;
  }
}

/**
 * The names that the module reference `node` of `sourceFile` imports: those of an import, an
 * export from, an import type's qualifier and a destructured import call; the members read
 * through a namespace import. EVERY_EXPORT where the code does not name them.
 */
function importedNames(node, sourceFile) {
  if (ts.isImportDeclaration(node)) {
    const clause = node.importClause;
    if (clause === undefined) return [];
    const names = clause.name === undefined ? [] : ["default"];
    const bindings = clause.namedBindings;
    if (bindings === undefined) return names;
    if (ts.isNamespaceImport(bindings))
      return [...names, ...namespaceMembers(sourceFile, bindings.name.text)];
    return [...names, ...bindings.elements.map((element) => exportedName(element))];
  }
  if (ts.isExportDeclaration(node)) {
    const clause = node.exportClause;
    if (clause === undefined || ts.isNamespaceExport(clause)) return EVERY_EXPORT;
    return clause.elements.map((element) => exportedName(element));
  }
  if (ts.isImportTypeNode(node)) {
    if (node.qualifier === undefined) return EVERY_EXPORT;
    let name = node.qualifier;
    while (ts.isQualifiedName(name)) name = name.left;
    return [name.text];
  }
  if (ts.isCallExpression(node)) return destructuredNames(node) ?? EVERY_EXPORT;
  return EVERY_EXPORT;
}

/** The name an import or export specifier takes from its module. */
function exportedName(specifier) {
  return (specifier.propertyName ?? specifier.name).text;
}

/**
 * The names a `const { … } = await import(…)` takes from its module, or undefined when the call's
 * result is used another way.
 */
function destructuredNames(call) {
  const awaited = ts.isAwaitExpression(call.parent) ? call.parent : call;
  const declaration = awaited.parent;
  if (!ts.isVariableDeclaration(declaration) || !ts.isObjectBindingPattern(declaration.name))
    return undefined;
  const names = [];
  for (const element of declaration.name.elements) {
    const name = element.propertyName ?? element.name;
    if (element.dotDotDotToken !== undefined || name === undefined || !ts.isIdentifier(name))
      return undefined;
    names.push(name.text);
  }
  return names;
}

/** The members that `sourceFile` reads as `local.member`, in values and in types. */
function namespaceMembers(sourceFile, local) {
  const members = new Set();
  function visit(node) {
    if (
      ts.isPropertyAccessExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === local
    )
      members.add(node.name.text);
    else if (ts.isQualifiedName(node) && ts.isIdentifier(node.left) && node.left.text === local)
      members.add(node.right.text);
    node.forEachChild(visit);
  }
  visit(sourceFile);
  return [...members];
}

/**
 * `{ declaration, name }` of `symbol` when none of its declarations carries documentation text;
 * undefined when one does, or when it is declared outside the repository's units.
 */
function undocumented(project, symbol, cwd) {
  const [handle] = symbol.declarations;
  if (handle === undefined) return undefined;
  const sourceFile = project.program.getSourceFile(handle.path);
  const node = handle.resolve(project);
  if (sourceFile === undefined || node === undefined) return undefined;
  const path = relativePath(cwd, sourceFile.fileName);
  if (moduleOwner(path) === undefined || VENDORED.some((folder) => path.startsWith(folder)))
    return undefined;
  if (project.checker.getDocumentationCommentOfSymbol(symbol).trim() !== "") return undefined;
  return {
    declaration: `${path}:${lineOf(sourceFile, node.getStart(sourceFile))}`,
    name: symbol.name,
  };
}

function relativePath(cwd, file) {
  return relative(cwd, file).replaceAll("\\", "/");
}

/** The 1-based line of `position` in `sourceFile`. */
function lineOf(sourceFile, position) {
  return sourceFile.text.slice(0, position).split("\n").length;
}
