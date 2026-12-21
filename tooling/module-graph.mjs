// The module graph of the repository's sources as the TypeScript compiler resolves it. The
// module-boundary test reads its edges between files; the doc-comment check (CORE-20) reads the
// names each edge imports. Both take their edges from resolveModules, so both see the same graph.
import { readdirSync, readFileSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";
import { API } from "typescript/unstable/sync";
import * as ts from "typescript/unstable/ast";
import { BundledAssets } from "./bundled-assets.mjs";

/** The folders whose modules make up the tools and their build; tests and fixtures stay out. */
export const PRODUCTION_ROOTS = Object.freeze(["apps", "packages", "tooling"]);

/**
 * The `.ts` and `.mjs` modules under `directory`, recursively, as absolute paths when `directory`
 * is absolute: tests, fixtures, installed packages and build output are left out.
 */
export function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (
      entry.isDirectory() &&
      !["node_modules", "dist", "test-results", "fixtures"].includes(entry.name)
    )
      return sourceFiles(path);
    return entry.isFile() &&
      /\.(?:ts|mjs)$/u.test(entry.name) &&
      !/\.test\.(?:ts|mjs)$/u.test(entry.name)
      ? [path]
      : [];
  });
}

/** The name of the package under `packages/` that owns `path` (relative to the root), if any. */
export function packageOwner(path) {
  return /^packages\/([^/]+)\//u.exec(path)?.[1];
}

/**
 * The unit that owns `path` (relative to the root): `packages/<name>` or `apps/<name>`, `tooling`
 * or `test`; undefined for a file outside them, such as an installed package.
 */
export function moduleOwner(path) {
  return /^(?:(?:packages|apps)\/[^/]+|tooling|test)(?=\/)/u.exec(path)?.[0];
}

function isRuntimeSource(path) {
  return (
    /^apps\/[^/]+\/src\//u.test(path) || /^packages\/[^/]+\/(?:src|source|generated)\//u.test(path)
  );
}

/** Each import, export, import call and import type of `sourceFile`, with its module's literal. */
function moduleReferences(sourceFile) {
  const references = [];
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier !== undefined)
        references.push({ node, reference: node.moduleSpecifier });
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      references.push({ node, reference: node.arguments[0] });
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      references.push({ node, reference: node.argument.literal });
    } else if (ts.isExternalModuleReference(node)) {
      references.push({ node, reference: node.expression });
    }
    node.forEachChild(visit);
  }
  visit(sourceFile);
  return references;
}

/**
 * Opens one compiler snapshot of `paths` (absolute) under `cwd`, whose tsconfig.json gives the
 * path aliases, and calls `visit({ file, project, sourceFile, references })` for each file in
 * order. Each reference is `{ node, specifier, target, module }`: the import, export, import call
 * or import type that names a module, the specifier as written, the file it resolves to (undefined
 * for a builtin) and the compiler's symbol of that module (undefined for a bundled resource).
 * Throws on a file that does not parse, a nonliteral import in runtime source and a relative or
 * `@ckd/` import that resolves to nothing. The snapshot closes when this returns, so `visit` makes
 * its compiler queries before it returns.
 */
export function resolveModules(paths, cwd, visit) {
  const config = JSON.parse(readFileSync(join(cwd, "tsconfig.json"), "utf8"));
  const assets = new BundledAssets(cwd, config.compilerOptions.paths ?? {});
  const api = new API({ cwd });
  try {
    const snapshot = api.updateSnapshot({
      openProjects: [join(cwd, "tsconfig.json")],
      openFiles: paths,
    });
    try {
      for (const file of paths) {
        const project = snapshot.getDefaultProjectForFile(file);
        const sourceFile = project?.program.getSourceFile(file);
        if (sourceFile === undefined) throw new Error(`TypeScript could not parse ${file}.`);
        if (project.program.getSyntacticDiagnostics(file).length !== 0)
          throw new Error(`Invalid syntax in module-boundary source ${file}.`);
        const references = [];
        for (const { node, reference } of moduleReferences(sourceFile)) {
          if (
            reference === undefined ||
            !(ts.isStringLiteral(reference) || ts.isNoSubstitutionTemplateLiteral(reference))
          ) {
            // Node build/verification scripts load controlled temporary outputs. Runtime
            // sources, including vendored/generated packages, must have resolvable edges.
            if (isRuntimeSource(relative(cwd, file).replaceAll("\\", "/")))
              throw new Error(`Unresolved dynamic import in module-boundary source ${file}.`);
            continue;
          }
          const specifier = reference.text;
          const symbol = project.checker.getSymbolAtLocation(reference);
          const target = symbol?.declarations
            .map((handle) => handle.resolve(project))
            .find(
              (declaration) => declaration !== undefined && ts.isSourceFile(declaration),
            )?.fileName;
          // The compiler does not resolve bundled resources. Keep their configured alias edges;
          // source-code edges always use the compiler's module resolution above.
          const assetTarget = assets.resolve(file, specifier);
          const resolvedTarget = assetTarget ?? target;
          if (
            resolvedTarget === undefined &&
            (specifier.startsWith(".") || isAbsolute(specifier) || specifier.startsWith("@ckd/"))
          ) {
            throw new Error(`Unresolved module-boundary import: ${file} -> ${specifier}`);
          }
          references.push({
            node,
            specifier,
            target: resolvedTarget,
            module: assetTarget === undefined ? symbol : undefined,
          });
        }
        visit({ file, project, sourceFile, references });
      }
    } finally {
      snapshot.dispose();
    }
  } finally {
    api.close();
  }
}

/** The files of the repository and the modules each one imports, as the compiler resolves them. */
export class ModuleBoundaryGraph {
  #root;
  #edges = new Map();

  /** Resolves every module reference of `paths` (absolute) under the root `cwd` (resolveModules). */
  constructor(paths, cwd) {
    this.#root = cwd;
    resolveModules(paths, cwd, ({ file, references }) => {
      this.#edges.set(
        file,
        references.map(({ specifier, target }) => ({ specifier, target })),
      );
    });
  }

  /** The `{ specifier, target }` edges of `file`, in source order; none for an unknown file. */
  dependencies(file) {
    return this.#edges.get(file) ?? [];
  }

  /**
   * Each edge, as `source -> specifier`, from a package to an application or from one application
   * into another.
   */
  applicationViolations() {
    const violations = [];
    for (const [file, edges] of this.#edges) {
      const source = this.#relative(file);
      for (const { specifier, target } of edges) {
        const destination = target === undefined ? "" : this.#relative(target);
        if (
          destination.startsWith("apps/") &&
          (source.startsWith("packages/") ||
            (source.startsWith("apps/") && destination.split("/")[1] !== source.split("/")[1]))
        )
          violations.push(`${source} -> ${specifier}`);
      }
    }
    return violations;
  }

  /** Throws `Package cycle: a -> b -> a` when the packages' edges form a cycle. */
  assertAcyclic() {
    const graph = new Map();
    for (const [file, dependencies] of this.#edges) {
      const owner = packageOwner(this.#relative(file));
      if (owner === undefined) continue;
      const edges = graph.get(owner) ?? new Set();
      for (const { target } of dependencies) {
        const destination = target === undefined ? undefined : packageOwner(this.#relative(target));
        if (destination !== undefined && destination !== owner) edges.add(destination);
      }
      graph.set(owner, edges);
    }
    const visiting = new Set();
    const visited = new Set();
    const visit = (node, path) => {
      if (visiting.has(node)) throw new Error("Package cycle: " + [...path, node].join(" -> "));
      if (visited.has(node)) return;
      visiting.add(node);
      for (const next of graph.get(node) ?? []) visit(next, [...path, node]);
      visiting.delete(node);
      visited.add(node);
    };
    for (const node of graph.keys()) visit(node, []);
  }

  #relative(file) {
    return relative(this.#root, file).replaceAll("\\", "/");
  }
}
