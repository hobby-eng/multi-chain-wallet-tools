// CORE-15's limit of lines of code per function, for test files. oxlint's max-lines-per-function
// cannot leave out the callback of a describe() group, which only gathers tests and is no test
// function itself, so .oxlintrc.json turns that rule off for test files and this one on. It counts
// every other function of a test file (each it() or test() callback, each hook, each helper) as the
// built-in rule counts it with skipComments and skipBlankLines: from the function's first line to
// its last, without the blank lines and the lines that hold only comments. An exception is written
// at the place, as for the built-in rule:
//
//   // oxlint-disable-next-line ckd/max-lines-per-test-function -- <reason>
//
// oxlint loads this file through its JS plugin interface, which is still in alpha; the version is
// pinned, and tooling/oxlint-test-function-lines.test.mjs runs oxlint on fixtures, so an upgrade
// that changes the interface fails there first.

/** Callees whose callback is a group of tests, also as describe.skip, describe.each(rows) and so on. */
const GROUP_CALLEES = new Set(["describe", "suite"]);
/** The test framework, whose describe or suite a file may import under another name. */
const TEST_FRAMEWORK = "vitest";
/** What ends a line: the line terminators of ECMAScript, as the linter numbers lines. */
const LINE_END = /\r\n|[\r\n\u2028\u2029]/u;

/** The identifier at the root of a callee: `describe` of describe.skip(…) or describe.each(rows)(…). */
function calleeRoot(callee) {
  let node = callee;
  while (node.type === "MemberExpression" || node.type === "CallExpression")
    node = node.type === "MemberExpression" ? node.object : node.callee;
  return node.type === "Identifier" ? node.name : undefined;
}

/** The names a group of tests is called by in `program`: describe, suite, and their imported aliases. */
function groupNames(program) {
  const names = new Set(GROUP_CALLEES);
  for (const statement of program.body) {
    if (statement.type !== "ImportDeclaration" || statement.source.value !== TEST_FRAMEWORK)
      continue;
    for (const specifier of statement.specifiers) {
      if (specifier.type === "ImportSpecifier" && GROUP_CALLEES.has(specifier.imported.name))
        names.add(specifier.local.name);
    }
  }
  return names;
}

/**
 * Whether each line of `text` holds code, by line number less one: the comments are blanked out
 * first, so that a line holding nothing but comments counts as blank.
 */
function codeLines(text, comments) {
  const characters = text.split("");
  for (const { range } of comments) {
    for (let at = range[0]; at < range[1]; at += 1) {
      if (!LINE_END.test(characters[at])) characters[at] = " ";
    }
  }
  return characters
    .join("")
    .split(LINE_END)
    .map((line) => line.trim() !== "");
}

/** The node whose lines a function's length counts: a method's definition, as the built-in rule. */
function measured(fn) {
  const parent = fn.parent;
  const method =
    parent?.type === "MethodDefinition" ||
    (parent?.type === "Property" && (parent.method || parent.kind !== "init"));
  return method ? parent : fn;
}

/** The function as a message names it: an it() callback, or a function by its name. */
function described(fn) {
  const parent = fn.parent;
  if (parent?.type === "CallExpression" && parent.arguments.includes(fn))
    return `The ${calleeRoot(parent.callee) ?? "call"}() callback`;
  return fn.id?.name === undefined ? "The function" : `The function ${fn.id.name}`;
}

const maxLinesPerTestFunction = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Limit the lines of code of every function in a test file but a describe() group's callback (CORE-15).",
    },
    schema: [
      {
        type: "object",
        properties: { max: { type: "integer", minimum: 1 } },
        required: ["max"],
        additionalProperties: false,
      },
    ],
    messages: {
      tooLong:
        "{{name}} has too many lines of code ({{count}}). Maximum allowed is {{max}} (CORE-15).",
    },
  },
  create(context) {
    const max = context.options[0]?.max;
    if (!Number.isInteger(max) || max < 1)
      throw new Error("ckd/max-lines-per-test-function needs its option { max }.");
    let groups = new Set(GROUP_CALLEES);
    /** Whether each line holds code; read once per file, and only when a function may be too long. */
    let lines;
    const check = (fn) => {
      const parent = fn.parent;
      if (
        parent?.type === "CallExpression" &&
        parent.arguments.includes(fn) &&
        groups.has(calleeRoot(parent.callee))
      )
        return;
      const node = measured(fn);
      const { start, end } = node.loc;
      if (end.line - start.line + 1 <= max) return;
      lines ??= codeLines(context.sourceCode.text, context.sourceCode.getAllComments());
      let count = 0;
      for (let line = start.line; line <= end.line; line += 1) if (lines[line - 1]) count += 1;
      if (count > max)
        context.report({ node, messageId: "tooLong", data: { name: described(fn), count, max } });
    };
    return {
      Program(program) {
        groups = groupNames(program);
        lines = undefined;
      },
      FunctionDeclaration: check,
      FunctionExpression: check,
      ArrowFunctionExpression: check,
    };
  },
};

/** The repository's oxlint rules; .oxlintrc.json loads them under the name ckd. */
export default {
  meta: { name: "ckd" },
  rules: { "max-lines-per-test-function": maxLinesPerTestFunction },
};
