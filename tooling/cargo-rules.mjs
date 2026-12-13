// The rules of Cargo that the license tooling reads crates by, with no crate or file of its own:
// a Cargo.toml as cargo writes it into a package, the cfg expressions of its [target.<cfg>] tables,
// semver's version order and requirements as Cargo resolves them, and the features that turn on a
// crate's optional dependencies. dash-wasm-sdk-licenses.mjs follows the dependencies of the Dash
// WASM SDK's crates by them.

/**
 * The tables of a Cargo.toml as cargo writes it into a package: tables and arrays of tables, dotted
 * and quoted keys, strings, booleans, numbers, arrays and inline tables. Anything else is refused,
 * so that no dependency is passed over unread.
 */
export function readCargoManifest(text) {
  let at = 0;
  const fail = (what) => {
    throw new Error(`Cargo.toml holds ${what} at line ${text.slice(0, at).split("\n").length}.`);
  };
  const space = (lines) => {
    for (;;) {
      if (text[at] === "#") while (at < text.length && text[at] !== "\n") at += 1;
      else if (" \t\r".includes(text[at] ?? "x") || (lines && text[at] === "\n")) at += 1;
      else return;
    }
  };
  const token = (pattern) => {
    pattern.lastIndex = at;
    const found = pattern.exec(text)?.[0];
    if (found !== undefined) at += found.length;
    return found;
  };
  const string = () => {
    const quote = text[at];
    const close = text.startsWith(quote.repeat(3), at) ? quote.repeat(3) : quote;
    at += close.length;
    if (close.length === 3) token(/\r?\n/y);
    let value = "";
    for (;;) {
      // A multi-line string may end in up to two quotes of its own before its closing three.
      if (text.startsWith(close, at) && !(close.length === 3 && text.startsWith(close + quote, at)))
        break;
      if (at >= text.length || (close.length === 1 && text[at] === "\n")) fail("an open string");
      const char = text[at++];
      if (char !== "\\" || quote === "'") value += char;
      else if (text[at] === "u" || text[at] === "U") {
        const digits = text[at] === "u" ? 4 : 8;
        value += String.fromCodePoint(Number.parseInt(text.slice(at + 1, at + 1 + digits), 16));
        at += 1 + digits;
      } else if (close.length === 3 && /\s/u.test(text[at])) token(/\s+/y);
      else if ('btnfr"\\'.includes(text[at])) value += JSON.parse(`"\\${text[at++]}"`);
      else fail("an unknown escape");
    }
    at += close.length;
    return value;
  };
  const keys = () => {
    const path = [];
    for (;;) {
      space(false);
      const key = text[at] === '"' || text[at] === "'" ? string() : token(/[\w-]+/y);
      if (key === undefined) fail("a key it does not read");
      path.push(key);
      space(false);
      if (text[at] !== ".") return path;
      at += 1;
    }
  };
  /** The table at `path` below `table`, made where missing; the last of an array of tables. */
  const tableAt = (table, path, append = false) =>
    path.reduce((parent, key, index) => {
      const last = index === path.length - 1;
      if (last && append) return (parent[key] ??= []).push({}) && parent[key].at(-1);
      parent[key] ??= {};
      if (typeof parent[key] !== "object") fail(`the value ${key} as a table`);
      return Array.isArray(parent[key]) ? parent[key].at(-1) : parent[key];
    }, table);
  const assign = (table, path) => {
    space(false);
    if (text[at] !== "=") fail("a key without a value");
    at += 1;
    const parent = tableAt(table, path.slice(0, -1));
    if (Object.hasOwn(parent, path.at(-1))) fail(`the key ${path.at(-1)} twice`);
    parent[path.at(-1)] = value();
  };
  const value = () => {
    space(false);
    if (text[at] === '"' || text[at] === "'") return string();
    if (text[at] === "[" || text[at] === "{") {
      const [array, end] = text[at] === "[" ? [[], "]"] : [{}, "}"];
      at += 1;
      for (;;) {
        space(true);
        if (text[at] === end) break;
        if (Array.isArray(array)) array.push(value());
        else assign(array, keys());
        space(true);
        if (text[at] === ",") at += 1;
        else if (text[at] !== end) fail(`an open ${end === "]" ? "array" : "inline table"}`);
      }
      at += 1;
      return array;
    }
    const scalar = token(/[\w.:+-]+/y);
    if (scalar === undefined) fail("a value it does not read");
    return scalar === "true" ? true : scalar === "false" ? false : scalar;
  };
  const manifest = {};
  let table = manifest;
  for (;;) {
    space(true);
    if (at >= text.length) return manifest;
    if (text[at] === "[") {
      const append = text[at + 1] === "[";
      at += append ? 2 : 1;
      const path = keys();
      if (!text.startsWith(append ? "]]" : "]", at)) fail("an open table header");
      at += append ? 2 : 1;
      table = tableAt(manifest, path, append);
    } else assign(table, keys());
    space(false);
    if (at < text.length && text[at] !== "\n") fail("text after a value");
  }
}

/**
 * Whether the target `target` of a Cargo.toml's [target.<target>] tables is `platform`: true,
 * false, or undefined where a cfg it asks for is not known. `platform` gives its triple, the values
 * of its cfg keys (`values`) and the cfg names it sets or leaves unset (`names`).
 */
export function targetHolds(target, platform) {
  if (!target.startsWith("cfg(")) return target === platform.triple;
  let at = 0;
  const fail = () => {
    throw new Error(`The target ${target} is not a cfg expression.`);
  };
  const token = (pattern) => {
    pattern.lastIndex = at;
    const found = pattern.exec(target);
    if (found === null) fail();
    at += found[0].length;
    return found;
  };
  const predicate = () => {
    const [, name] = token(/\s*([A-Za-z_]\w*)\s*/y);
    if (target[at] === "(") {
      at += 1;
      const operands = [];
      while (token(/\s*/y) && target[at] !== ")") {
        operands.push(predicate());
        token(/\s*,?/y);
      }
      at += 1;
      if (name === "not" && operands.length === 1)
        return operands[0] === undefined ? undefined : !operands[0];
      if (name === "cfg" && operands.length === 1) return operands[0];
      const [decided, otherwise] = { all: [false, true], any: [true, false] }[name] ?? fail();
      if (operands.includes(decided)) return decided;
      return operands.includes(undefined) ? undefined : otherwise;
    }
    if (target[at] === "=") {
      const [, value] = token(/=\s*"([^"]*)"\s*/y);
      return Object.hasOwn(platform.values, name)
        ? platform.values[name].includes(value)
        : undefined;
    }
    return Object.hasOwn(platform.names, name) ? platform.names[name] : undefined;
  };
  const holds = predicate();
  if (at !== target.length) fail();
  return holds;
}

/** A version's numbers and its pre-release identifiers, without its build metadata. */
export function parseVersion(version) {
  const parts = /^(\d+)\.(\d+)\.(\d+)(?:-([\w.-]+))?(?:\+[\w.-]+)?$/u.exec(version);
  if (parts === null) throw new Error(`${version} is not a version.`);
  return { numbers: parts.slice(1, 4).map(Number), pre: parts[4]?.split(".") ?? [] };
}

/** Semver's order of pre-releases: none is above any, then identifier by identifier. */
function comparePre(a, b) {
  if (a.length === 0 || b.length === 0) return b.length - a.length;
  for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
    const [x, y] = [a[index], b[index]];
    if (x === y) continue;
    const [numericX, numericY] = [/^\d+$/u.test(x), /^\d+$/u.test(y)];
    if (numericX && numericY) return Number(x) - Number(y);
    if (numericX !== numericY) return numericX ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return a.length - b.length;
}

export function compareVersions(a, b) {
  const [x, y] = [parseVersion(a), parseVersion(b)];
  const differs = [0, 1, 2].find((index) => x.numbers[index] !== y.numbers[index]);
  return differs === undefined ? comparePre(x.pre, y.pre) : x.numbers[differs] - y.numbers[differs];
}

/** The comparators of the Cargo requirement `requirement`; a bare version is a caret one. */
function parseRequirement(requirement) {
  return requirement
    .split(",")
    .map((text) => text.trim())
    .filter((text) => text !== "*")
    .map((text) => {
      const parts =
        /^(=|>=|<=|>|<|~|\^)?\s*(\d+)(?:\.(\d+|\*|x|X))?(?:\.(\d+|\*|x|X))?(?:-([\w.-]+))?(?:\+[\w.-]+)?$/u.exec(
          text,
        );
      if (parts === null) throw new Error(`${requirement} is not a Cargo requirement.`);
      const numbers = [parts[2], parts[3], parts[4]].map((part) =>
        part === undefined || /^[*xX]$/u.test(part) ? undefined : Number(part),
      );
      const wildcard = [parts[3], parts[4]].some((part) => /^[*xX]$/u.test(part ?? ""));
      return { op: parts[1] ?? (wildcard ? "=" : "^"), numbers, pre: parts[5]?.split(".") ?? [] };
    });
}

/**
 * The series of versions that Cargo takes as compatible, of which one lock holds one version: by
 * the leftmost number that is not zero. Undefined where the numbers do not fix it.
 */
export function compatibleSeries([major, minor, patch]) {
  if (major > 0) return `${major}`;
  if (minor === undefined) return undefined;
  if (minor > 0) return `0.${minor}`;
  return patch === undefined ? undefined : `0.0.${patch}`;
}

/** The compatible series that `requirement` keeps to, if a caret, tilde or exact comparator fixes one. */
export function requirementSeries(requirement) {
  return parseRequirement(requirement)
    .filter(({ op }) => ["^", "~", "="].includes(op))
    .map(({ numbers }) => compatibleSeries(numbers))
    .find((series) => series !== undefined);
}

/**
 * Whether `version` matches the Cargo requirement `requirement`, by the rules of the semver crate
 * that Cargo resolves with: a pre-release matches only a comparator of the same numbers that names
 * a pre-release.
 */
export function matchesRequirement(requirement, version) {
  const target = parseVersion(version);
  const comparators = parseRequirement(requirement);
  const matches = ({ op, numbers, pre }) => {
    // The first number that differs decides; a number that the comparator leaves out matches all.
    const order = (() => {
      for (let index = 0; index < 3; index += 1) {
        if (numbers[index] === undefined) return { partial: true, sign: 0 };
        const sign = Math.sign(target.numbers[index] - numbers[index]);
        if (sign !== 0) return { index, sign };
      }
      return { sign: Math.sign(comparePre(target.pre, pre)) };
    })();
    const exact = order.sign === 0;
    const [major, minor, patch] = numbers;
    const strict = order.partial ? 0 : order.sign;
    if (op === "=") return exact;
    if (op.startsWith(">")) return strict > 0 || (op === ">=" && exact);
    if (op.startsWith("<")) return strict < 0 || (op === "<=" && exact);
    if (op === "~")
      return order.index === undefined ? order.sign >= 0 : order.index === 2 && order.sign > 0;
    // Caret: the leftmost non-zero number that the comparator gives must stay.
    if (target.numbers[0] !== major) return false;
    if (minor === undefined) return true;
    if (patch === undefined)
      return major > 0 ? target.numbers[1] >= minor : target.numbers[1] === minor;
    if (major > 0) return order.sign >= 0;
    if (minor > 0) return target.numbers[1] === minor && order.sign >= 0;
    return target.numbers[1] === minor && target.numbers[2] === patch && order.sign >= 0;
  };
  if (!comparators.every(matches)) return false;
  return (
    target.pre.length === 0 ||
    comparators.some(
      ({ numbers, pre }) =>
        pre.length > 0 && numbers.every((number, index) => number === target.numbers[index]),
    )
  );
}

/**
 * What the features `asked` of a crate turn on, by its [features] table (`features`) as Cargo reads
 * it, where `optional` holds the names of its optional dependencies: the optional dependencies that
 * `dep:x`, `x/f` or the dependency's own name as a feature turn on (the name is a feature unless a
 * `dep:x` names it), and by dependency name the features asked of it, by `x/f`, or by `x?/f` once x
 * is on. A name that is neither a feature nor an optional dependency asks for nothing.
 */
export function featureClosure(features, asked, optional) {
  const named = new Set(
    Object.values(features)
      .flat()
      .filter((value) => value.startsWith("dep:"))
      .map((value) => value.slice(4)),
  );
  const on = new Set();
  const dependencies = new Set();
  const asks = new Map();
  const weak = [];
  const ask = (dependency, feature) => {
    if (!asks.has(dependency)) asks.set(dependency, new Set());
    asks.get(dependency).add(feature);
  };
  const waiting = [...asked];
  while (waiting.length > 0) {
    const feature = waiting.pop();
    if (on.has(feature)) continue;
    on.add(feature);
    if (!Object.hasOwn(features, feature)) {
      if (optional.has(feature) && !named.has(feature)) dependencies.add(feature);
      continue;
    }
    for (const value of features[feature]) {
      const [dependency, wanted] = value.split("/");
      if (value.startsWith("dep:")) dependencies.add(value.slice(4));
      else if (wanted === undefined) waiting.push(value);
      else if (dependency.endsWith("?")) weak.push([dependency.slice(0, -1), wanted]);
      else {
        if (optional.has(dependency)) dependencies.add(dependency);
        ask(dependency, wanted);
      }
    }
  }
  for (const [dependency, wanted] of weak)
    if (!optional.has(dependency) || dependencies.has(dependency)) ask(dependency, wanted);
  return { dependencies, asks };
}
