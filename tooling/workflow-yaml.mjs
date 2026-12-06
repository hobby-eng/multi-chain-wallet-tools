// A strict reader of the YAML in which this workspace writes its GitHub Actions workflows, for the
// grant gate (verify-workflow-grants.mjs) and the container check (reproducible-container.mjs),
// with the one walk over a workflow's jobs and steps that both use. It reads block mappings with
// plain keys, block sequences, one-line plain, single-quoted and double-quoted scalars, and literal
// block scalars (`|`, `|-`, `|+`), and refuses everything else with its line, so that no form it
// would misread passes: a quoted or spaced key, a flow collection, an anchor, an alias, a tag, a
// byte order mark, an escape in a double-quoted scalar, a folded or multi-line scalar, an empty
// block scalar, a document marker, a key repeated in the same or another case (GitHub refuses
// both), and any line it does not understand. It decodes a workflow's bytes as strict UTF-8: a
// byte that is not UTF-8 is refused with its line, where a replacing decoder would read it as
// U+FFFD.
//
// Lines break at LF alone. YAML 1.1 readers also break them at CR, U+0085, U+2028 and U+2029
// (PyYAML, libyaml, and the ports of libyaml's scanner, the YAML library of GitHub's runner among
// them), so a comment here would be new lines there: each of these is refused wherever it stands.
// Outside the text of a literal block every character must be printable ASCII, so that no tab or
// Unicode space reads otherwise here than in YAML, where only the space and the tab separate.
// Inside it, the control characters that YAML refuses are refused as well, and so is every
// noncharacter (YAML refuses U+FFFE and U+FFFF, and admits the other 64), and a tab right after the
// indentation of its first line, which libyaml refuses; a tab elsewhere and any other character
// are text.
//
// It imports nothing, as the gate, so that the Dash distribution's workflow runs it with Node
// alone.

/** A workflow outside the subset this reader reads. */
export class WorkflowYamlError extends Error {
  /** `line` is the 1-based line number, `reason` what the reader refused there. */
  constructor(line, reason) {
    super(`line ${line}: ${reason}`);
    this.name = "WorkflowYamlError";
    this.line = line;
    this.reason = reason;
  }
}

// A key as workflows write them: letters, digits, `_` and `-`, starting with a letter or `_`.
const KEY = /^[A-Za-z_][A-Za-z0-9_-]*$/u;
// The first characters a plain scalar may not start with, and the forms they start.
const INDICATORS = new Map([
  ["[", "a flow collection"],
  ["{", "a flow collection"],
  ["]", "a flow indicator"],
  ["}", "a flow indicator"],
  [",", "a flow indicator"],
  ["&", "an anchor"],
  ["*", "an alias"],
  ["!", "a tag"],
  ["|", "a block scalar with an indentation indicator"],
  [">", "a folded scalar"],
  ["%", "a directive"],
  ["@", "a reserved indicator"],
  ["`", "a reserved indicator"],
  ["?", "a complex key"],
]);
const LITERAL = new Map([
  ["|", "clip"],
  ["|-", "strip"],
  ["|+", "keep"],
]);
// The line breaks of YAML 1.1 besides LF.
const OTHER_LINE_BREAKS = new Map([
  ["\r", "a carriage return"],
  ["\u0085", "the line break U+0085"],
  ["\u2028", "the line break U+2028"],
  ["\u2029", "the line break U+2029"],
]);
const NOT_PRINTABLE_ASCII = /[^\x20-\x7e]/u;
// What the text of a literal block may not hold: the control characters that YAML refuses (the tab
// is text there), and the noncharacters, U+FFFE and U+FFFF among them.
const REFUSED_IN_LITERAL = /(?!\t)\p{Cc}|\p{Noncharacter_Code_Point}/u;
// Keeps a byte order mark, which the reader refuses, and throws at a byte that is not UTF-8.
const UTF8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
// A trailing comment: a `#` after a space. The tab, which YAML also allows there, is refused.
const TRAILING_COMMENT = / +#.*$/u;

/** How a reason names `character`: "a tab", or by its code point. */
export function characterName(character) {
  if (character === "\t") return "a tab";
  const code = character.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
  return `the character U+${code}`;
}

/** The text of a workflow's `bytes`, or a refusal with the line of the first byte not UTF-8. */
function decoded(bytes) {
  try {
    return UTF8.decode(bytes);
  } catch {
    // LF stands inside no UTF-8 sequence, so the first part between two LF that does not decode
    // holds that byte.
    let line = 1;
    let start = 0;
    for (let index = 0; index <= bytes.length; index += 1) {
      if (index < bytes.length && bytes[index] !== 0x0a) continue;
      try {
        UTF8.decode(bytes.subarray(start, index));
      } catch {
        break;
      }
      line += 1;
      start = index + 1;
    }
    throw new WorkflowYamlError(line, "bytes that are not UTF-8");
  }
}

/**
 * Refuses `key`, written on line `line`, when `mapping` holds it already, in the same or another
 * case: GitHub refuses both, and the gate reads keys in one case.
 */
function refuseTwin(mapping, key, line) {
  const twin = [...mapping.entries.keys()].find(
    (other) => other.toLowerCase() === key.toLowerCase(),
  );
  if (twin === key) throw new WorkflowYamlError(line, `the key ${key} twice`);
  if (twin !== undefined)
    throw new WorkflowYamlError(line, `the keys ${twin} and ${key}, which differ only by case`);
}

/** The number of spaces that `line` starts with. */
const indentOf = (line) => line.length - line.replace(/^ +/u, "").length;
/** Whether `line` holds spaces alone, or nothing. */
const spacesOnly = (line) => /^ *$/u.test(line);

/** Reads the lines of one workflow, keeping the index of the next line to read. */
class WorkflowReader {
  #lines;
  #index = 0;
  // Whether the last line ends with a line break, which a literal block's chomping keeps.
  #endsWithBreak;

  constructor(text) {
    if (text.startsWith("\uFEFF")) throw new WorkflowYamlError(1, "a byte order mark");
    const lines = text.split("\n");
    for (const [index, line] of lines.entries())
      for (const [character, reason] of OTHER_LINE_BREAKS)
        if (line.includes(character)) throw new WorkflowYamlError(index + 1, reason);
    // A text that ends with LF has no line after it.
    this.#endsWithBreak = lines.at(-1) === "";
    if (this.#endsWithBreak) lines.pop();
    this.#lines = lines;
  }

  /** The whole workflow: a mapping at column 0, every line of which is read. */
  document() {
    const first = this.#peek();
    if (first === undefined) throw new WorkflowYamlError(1, "a workflow without content");
    if (first.indent !== 0)
      throw new WorkflowYamlError(first.number, "a first line not at column 0");
    const root = this.#mapping(0, first.number);
    const rest = this.#peek();
    if (rest !== undefined)
      throw new WorkflowYamlError(rest.number, "a line the reader does not understand");
    return root;
  }

  /**
   * The next line that holds YAML, skipping blank and comment lines, as `{ number, indent,
   * content }`, without taking it; undefined at the end. Every line it passes is printable ASCII.
   */
  #peek() {
    for (; this.#index < this.#lines.length; this.#index += 1) {
      const text = this.#lines[this.#index];
      const other = NOT_PRINTABLE_ASCII.exec(text);
      if (other !== null) throw new WorkflowYamlError(this.#index + 1, characterName(other[0]));
      const indent = indentOf(text);
      const content = text.slice(indent).replace(/ +$/u, "");
      if (content === "" || content.startsWith("#")) continue;
      return { number: this.#index + 1, indent, content };
    }
    return undefined;
  }

  /** A block mapping whose keys sit at `indent`, from the next line on. */
  #mapping(indent, number) {
    const node = { kind: "mapping", line: number, entries: new Map() };
    for (
      let line = this.#peek();
      line !== undefined && line.indent >= indent;
      line = this.#peek()
    ) {
      if (line.indent > indent)
        throw new WorkflowYamlError(line.number, "a line deeper than the mapping it is in");
      this.#index += 1;
      this.#entry(node, line.content, line.number, indent);
    }
    return node;
  }

  /** One `key: value` entry of `mapping`, written at `indent` on line `number`. */
  #entry(mapping, content, number, indent) {
    const colon = content.indexOf(":");
    const key = colon === -1 ? content : content.slice(0, colon);
    if (colon === -1 || !KEY.test(key))
      throw new WorkflowYamlError(number, "a line the reader does not understand as `key: value`");
    const rest = content.slice(colon + 1);
    if (rest !== "" && !rest.startsWith(" "))
      throw new WorkflowYamlError(number, "a key not followed by a space or the end of its line");
    refuseTwin(mapping, key, number);
    mapping.entries.set(key, {
      line: number,
      value: this.#value(rest.replace(/^ +/u, ""), number, indent),
    });
  }

  /** The value written after a key or a sequence item's dash on line `number` at `indent`. */
  #value(text, number, indent) {
    if (text === "" || text.startsWith("#")) return this.#block(number, indent);
    const header = text.replace(TRAILING_COMMENT, "");
    if (LITERAL.has(header)) return this.#literal(number, indent, LITERAL.get(header));
    const scalar = inlineScalar(text, number);
    const next = this.#peek();
    if (next !== undefined && next.indent > indent)
      throw new WorkflowYamlError(next.number, "a value continued on another line");
    return scalar;
  }

  /** What a key without an inline value holds: a deeper mapping or sequence, or nothing. */
  #block(number, indent) {
    const next = this.#peek();
    if (next === undefined || next.indent <= indent) return { kind: "null", line: number };
    return next.content === "-" || next.content.startsWith("- ")
      ? this.#sequence(next.indent, next.number)
      : this.#mapping(next.indent, next.number);
  }

  /** A block sequence whose dashes sit at `indent`. */
  #sequence(indent, number) {
    const node = { kind: "sequence", line: number, items: [] };
    for (
      let line = this.#peek();
      line !== undefined && line.indent >= indent;
      line = this.#peek()
    ) {
      if (line.indent > indent || !line.content.startsWith("- "))
        throw new WorkflowYamlError(
          line.number,
          "a line the reader does not understand in a sequence",
        );
      this.#index += 1;
      const item = line.content.slice(2).replace(/^ +/u, "");
      const itemIndent = indent + line.content.length - item.length;
      if (/^[A-Za-z_][A-Za-z0-9_-]*:(?: |$)/u.test(item)) {
        // An item mapping whose first key stands on the dash line; its other keys align with it.
        const mapping = { kind: "mapping", line: line.number, entries: new Map() };
        this.#entry(mapping, item, line.number, itemIndent);
        const rest = this.#mapping(itemIndent, line.number);
        for (const [key, entry] of rest.entries) {
          refuseTwin(mapping, key, entry.line);
          mapping.entries.set(key, entry);
        }
        node.items.push(mapping);
      } else node.items.push(this.#value(item, line.number, itemIndent));
    }
    return node;
  }

  /**
   * A literal block scalar after its header on line `number`, under a key or a dash at `indent`,
   * decoded as YAML decodes one (YAML 1.2 section 8.1, and 1.1 alike):
   * - its indentation is that of its first line with text, which is deeper than `indent`; an empty
   *   line before that one may not be deeper (YAML refuses it);
   * - a line of spaces no deeper than its indentation is an empty line, and a deeper one is text;
   * - it ends before the first line with text that is less deep, or at the end of the workflow;
   * - `clip` keeps the line break after its last line of text, `strip` drops it, and `keep` keeps
   *   it and those of the empty lines after it; a last line without a line break adds none.
   */
  #literal(number, indent, chomp) {
    const lines = this.#lines;
    const start = this.#index;
    let first = start;
    while (first < lines.length && spacesOnly(lines[first])) first += 1;
    if (first === lines.length) throw new WorkflowYamlError(number, "an empty block scalar");
    const depth = indentOf(lines[first]);
    if (depth <= indent)
      throw new WorkflowYamlError(first + 1, "a block scalar not deeper than its key");
    if (lines[first][depth] === "\t")
      throw new WorkflowYamlError(first + 1, "a tab after the indentation of a literal block");
    for (let index = start; index < first; index += 1)
      if (lines[index].length > depth)
        throw new WorkflowYamlError(index + 1, "an empty line deeper than the block scalar's text");
    const texts = [];
    let last = first;
    let end = start;
    for (; end < lines.length; end += 1) {
      const line = lines[end];
      if (!spacesOnly(line) && indentOf(line) < depth) break;
      const empty = spacesOnly(line) && line.length <= depth;
      const refused = REFUSED_IN_LITERAL.exec(line);
      if (refused !== null)
        throw new WorkflowYamlError(end + 1, `${characterName(refused[0])} in a literal block`);
      texts.push(empty ? "" : line.slice(depth));
      if (!empty) last = end;
    }
    this.#index = end;
    const hasBreak = (index) => index < lines.length - 1 || this.#endsWithBreak;
    const body = texts.slice(0, last - start + 1).join("\n");
    const finalBreak = hasBreak(last) ? "\n" : "";
    let trailing = "";
    for (let index = last + 1; index < end; index += 1) if (hasBreak(index)) trailing += "\n";
    const value =
      chomp === "strip"
        ? body
        : chomp === "clip"
          ? `${body}${finalBreak}`
          : `${body}${finalBreak}${trailing}`;
    return { kind: "scalar", line: number, value, style: "literal" };
  }
}

/** A one-line scalar: plain, or quoted (double quotes without escapes), and its trailing comment. */
function inlineScalar(text, number) {
  const quote = text[0];
  if (quote === "'" || quote === '"') {
    let end = 1;
    for (; end < text.length; end += 1) {
      if (text[end] !== quote) continue;
      if (quote === "'" && text[end + 1] === "'") end += 1;
      else break;
    }
    if (end >= text.length)
      throw new WorkflowYamlError(number, "a quoted value continued on another line");
    const after = text.slice(end + 1);
    if (after !== "" && !/^ +#/u.test(after))
      throw new WorkflowYamlError(number, "text after a quoted value");
    const inner = text.slice(1, end);
    if (quote === '"' && inner.includes("\\"))
      throw new WorkflowYamlError(number, "an escape in a double-quoted value");
    return {
      kind: "scalar",
      line: number,
      value: quote === "'" ? inner.replaceAll("''", "'") : inner,
      style: quote === "'" ? "single" : "double",
    };
  }
  if (INDICATORS.has(text[0])) throw new WorkflowYamlError(number, INDICATORS.get(text[0]));
  if (text === "-" || text.startsWith("- "))
    throw new WorkflowYamlError(number, "a sequence where a value stands");
  const value = text.replace(TRAILING_COMMENT, "");
  if (value.includes(": ") || value.endsWith(":"))
    throw new WorkflowYamlError(number, "a plain value holding `: ` or ending in `:`");
  return { kind: "scalar", line: number, value, style: "plain" };
}

/**
 * The workflow `source`, its text or its bytes, as nodes: `{ kind: "mapping", line, entries }`
 * (entries a Map from each key to `{ line, value }`), `{ kind: "sequence", line, items }`, `{ kind:
 * "scalar", line, value, style }` (style `plain`, `single`, `double` or `literal`, the value as
 * YAML decodes it) and `{ kind: "null", line }`. Throws WorkflowYamlError for anything outside the
 * subset.
 */
export function parseWorkflowYaml(source) {
  const text = typeof source === "string" ? source : decoded(source);
  return new WorkflowReader(text).document();
}

// ---- Reading a parsed workflow, for the gate and the container check alike.

/** The value of `key` in the mapping `node`, or undefined. */
export const entry = (node, key) =>
  node?.kind === "mapping" ? node.entries.get(key)?.value : undefined;

/** The text of a scalar node, or undefined for any other node. */
export const text = (node) => (node?.kind === "scalar" ? node.value : undefined);

/**
 * The jobs of a parsed workflow, in order, each `{ id, line, node, steps, stepsReadable }`: `steps`
 * holds the items of a `steps:` sequence, and `stepsReadable` is false where `steps:` is anything
 * else. Undefined where `jobs:` is not a mapping.
 */
export function workflowJobs(workflow) {
  const jobs = entry(workflow, "jobs");
  if (jobs?.kind !== "mapping") return undefined;
  return [...jobs.entries].map(([id, { line, value }]) => {
    const steps = entry(value, "steps");
    return {
      id,
      line,
      node: value,
      steps: steps?.kind === "sequence" ? steps.items : [],
      stepsReadable: steps === undefined || steps.kind === "sequence",
    };
  });
}
