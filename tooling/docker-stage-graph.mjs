// A parser directive on a comment line (`# syntax=`, `# escape=`, `# check=`), which selects
// another frontend, another escape character or other checks.
const PARSER_DIRECTIVE = /^[ \t]*#[ \t]*(?:syntax|escape|check)[ \t]*=/iu;
// A backslash and blanks at the end of a line: the instruction continues on the next one.
const CONTINUATION = /\\[ \t]*$/u;
// Docker takes other white space for blanks as well, such as a form feed or a no-break space.
const NOT_ASCII_OR_TAB = /[^\t\x20-\x7e]/u;

/**
 * The instructions of a Dockerfile, or of a part of one, as Docker's parser reads them with its
 * default escape character:
 * - a line whose first character after blanks is `#` is a comment, dropped also inside a continued
 *   instruction;
 * - a line that ends in a backslash, blanks after it included, continues on the next line: the
 *   backslash and the blanks are removed and the next line is appended as it is;
 * - a line of blanks inside a continued instruction is skipped (BuildKit warns that it will become
 *   an error), and one between instructions separates them;
 * - an instruction's leading blanks are removed.
 * Throws for the forms it does not read: a character other than printable ASCII or a tab, which
 * Docker may take for a blank where this reader does not; a parser directive; and a heredoc
 * (`<<`), whose body BuildKit runs as a script of its own, without the shell's `-e`.
 */
export function dockerInstructions(source) {
  const instructions = [];
  let continued;
  for (const [index, line] of source.split(/\r?\n/u).entries()) {
    const other = NOT_ASCII_OR_TAB.exec(line);
    if (other !== null) {
      const code = other[0].codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
      throw new Error(
        `The Dockerfile holds the character U+${code} on its line ${index + 1}, which this reader does not read.`,
      );
    }
    if (PARSER_DIRECTIVE.test(line))
      throw new Error(
        `The Dockerfile holds a parser directive, ${line.trim()}, which this reader does not read.`,
      );
    if (/^[ \t]*(?:#|$)/u.test(line)) continue;
    const text = continued === undefined ? line.replace(/^[ \t]+/u, "") : `${continued}${line}`;
    const end = CONTINUATION.exec(text);
    if (end === null) {
      instructions.push(text);
      continued = undefined;
    } else continued = text.slice(0, end.index);
  }
  if (continued !== undefined) instructions.push(continued);
  const heredoc = instructions.find((instruction) => instruction.includes("<<"));
  if (heredoc !== undefined)
    throw new Error(`The Dockerfile holds a heredoc, which this reader does not read: ${heredoc}`);
  return instructions;
}

/**
 * The words of `text` as the shell splits them, at blanks outside quotes, each with its quotes. A
 * backslash is no escape here, unlike for Docker and the shell: the ENV and ARG instructions
 * whose names it reads hold none (the pnpm check refuses one there), and the other texts it splits
 * are compared exactly with texts that hold none.
 */
export function shellWords(text) {
  const words = [];
  let word = "";
  let quote;
  for (const char of text) {
    if (quote === undefined && (char === " " || char === "\t")) {
      if (word !== "") words.push(word);
      word = "";
      continue;
    }
    if (quote === undefined && (char === '"' || char === "'")) quote = char;
    else if (char === quote) quote = undefined;
    word += char;
  }
  if (word !== "") words.push(word);
  return words;
}

/** `text` with every run of blanks outside quotes made one space, and none at its ends. */
export const singleSpaced = (text) => shellWords(text).join(" ");

/**
 * The instructions of `expected` that `source` does not hold exactly, blanks outside quotes aside:
 * a gate followed by `|| true` or by another step is not the gate.
 */
export function missingInstructions(source, expected) {
  const held = new Set(dockerInstructions(source).map(singleSpaced));
  return expected.filter((instruction) => !held.has(singleSpaced(instruction)));
}

/** Read the build-stage dependency graph, including COPY --from edges. */
export class DockerStageGraph {
  #stages = new Map();

  constructor(source) {
    const headers = [...source.matchAll(/^FROM\s+(\S+)\s+AS\s+(\S+)\s*$/gimu)];
    for (const [index, header] of headers.entries()) {
      const name = header[2].toLowerCase();
      if (this.#stages.has(name)) throw new Error(`Repeated Docker stage: ${name}`);
      const body = source.slice(header.index + header[0].length, headers[index + 1]?.index);
      const instructions = dockerInstructions(body);
      const copies = instructions.filter((line) => /^\s*COPY\b/iu.test(line)).join("\n");
      this.#stages.set(name, {
        dependencies: [
          header[1].toLowerCase(),
          ...[...copies.matchAll(/--from=(\S+)/gu)].map((match) => match[1].toLowerCase()),
        ],
        commands: instructions.filter((line) => /^\s*RUN\b/iu.test(line)),
      });
    }
  }

  runCommands(target) {
    if (!this.#stages.has(target)) throw new Error(`Unknown Docker stage: ${target}`);
    const active = new Set();
    const complete = new Set();
    const commands = [];
    const visit = (name) => {
      if (active.has(name)) throw new Error(`Docker stage cycle: ${name}`);
      if (complete.has(name) || !this.#stages.has(name)) return;
      active.add(name);
      const stage = this.#stages.get(name);
      for (const dependency of stage.dependencies) visit(dependency);
      commands.push(...stage.commands);
      active.delete(name);
      complete.add(name);
    };
    visit(target);
    return commands;
  }
}
