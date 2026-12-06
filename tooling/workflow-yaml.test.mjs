import { describe, expect, it } from "vitest";
import { parseWorkflowYaml, WorkflowYamlError } from "./workflow-yaml.mjs";

/** The plain JavaScript value of a parsed node, for comparison. */
function plain(node) {
  if (node.kind === "scalar") return node.value;
  if (node.kind === "null") return null;
  if (node.kind === "sequence") return node.items.map(plain);
  return Object.fromEntries([...node.entries].map(([key, { value }]) => [key, plain(value)]));
}

const refusal = (text) => {
  try {
    parseWorkflowYaml(text);
  } catch (cause) {
    if (cause instanceof WorkflowYamlError) return cause.message;
    throw cause;
  }
  return undefined;
};

describe("the strict workflow YAML reader", () => {
  it("reads mappings, sequences, item mappings, scalars and comments as YAML does", () => {
    const text = [
      "name: Release # a comment",
      "on:",
      "  push:",
      "    tags:",
      '      - "v*"',
      "  workflow_dispatch:",
      "jobs:",
      "  publish:",
      "    needs:",
      "      - build",
      "      - test",
      "    steps:",
      "      # A comment between items.",
      "      - name: Take it",
      "        uses: actions/download-artifact@0123456789abcdef0123456789abcdef01234567 # v8",
      "        with:",
      "          cron: '37 4 * * 1'",
      "          quote: 'it''s'",
      "          if: needs.check.outputs.code == '1'",
    ].join("\n");
    expect(plain(parseWorkflowYaml(text))).toEqual({
      name: "Release",
      on: { push: { tags: ["v*"] }, workflow_dispatch: null },
      jobs: {
        publish: {
          needs: ["build", "test"],
          steps: [
            {
              name: "Take it",
              uses: "actions/download-artifact@0123456789abcdef0123456789abcdef01234567",
              with: { cron: "37 4 * * 1", quote: "it's", if: "needs.check.outputs.code == '1'" },
            },
          ],
        },
      },
    });
  });

  it("decodes a literal block scalar with its chomping, as YAML gives it to the runner", () => {
    const block = (indicator) =>
      plain(
        parseWorkflowYaml(
          `run: ${indicator}\n  set -e\n\n  cat <<EOF\n    indented\n  EOF\n\n\nnext: x\n`,
        ),
      ).run;
    expect(block("|")).toBe("set -e\n\ncat <<EOF\n  indented\nEOF\n");
    expect(block("|-")).toBe("set -e\n\ncat <<EOF\n  indented\nEOF");
    expect(block("|+")).toBe("set -e\n\ncat <<EOF\n  indented\nEOF\n\n\n");
    expect(plain(parseWorkflowYaml("run: |\n  a\n  # not a comment\nkey: b\n")).run).toBe(
      "a\n# not a comment\n",
    );
  });

  it("refuses every form outside the plain subset, with its line", () => {
    for (const [text, reason] of [
      ["\uFEFFjobs:\n  a:\n    runs-on: x\n", "line 1: a byte order mark"],
      ["on:\r\n  push:\r\n", "line 1: a carriage return"],
      ["on:\n\tpush:\n", "line 2: a tab"],
      ['"jobs":\n  a:\n', "line 1: a line the reader does not understand as `key: value`"],
      ["jobs :\n  a:\n", "line 1: a line the reader does not understand as `key: value`"],
      ["needs: [a, b]\n", "line 1: a flow collection"],
      ["with: {shell: python}\n", "line 1: a flow collection"],
      [
        '{"on": "push", "jobs": {}}\n',
        "line 1: a line the reader does not understand as `key: value`",
      ],
      ["run: &script echo\n", "line 1: an anchor"],
      ["steps: *steps\n", "line 1: an alias"],
      ["shell: !!str python\n", "line 1: a tag"],
      ["run: >\n  echo a\n  echo b\n", "line 1: a folded scalar"],
      ["run: |2\n  echo\n", "line 1: a block scalar with an indentation indicator"],
      ['run: "a\\nb"\n', "line 1: an escape in a double-quoted value"],
      ["run: echo a\n  echo b\n", "line 2: a value continued on another line"],
      ['run: "echo a\n  b"\n', "line 1: a quoted value continued on another line"],
      ["---\non: push\n", "line 1: a line the reader does not understand as `key: value`"],
      ["on: push\non: pull_request\n", "line 2: the key on twice"],
      ["steps:\n  -\n    run: x\n", "line 2: a line the reader does not understand in a sequence"],
      ["steps:\n- run: x\n", "line 2: a line the reader does not understand as `key: value`"],
      ["? on\n: push\n", "line 1: a line the reader does not understand as `key: value`"],
      ["job:\n  <<: *defaults\n", "line 2: a line the reader does not understand as `key: value`"],
      ["on:\n  push:\n      tags:\n    x: y\n", "line 4: a line deeper than the mapping it is in"],
      ["name: 'a' b\n", "line 1: text after a quoted value"],
      ["run: echo a: b\n", "line 1: a plain value holding `: ` or ending in `:`"],
      ["run: |\nnext: x\n", "line 2: a block scalar not deeper than its key"],
      ["  on: push\n", "line 1: a first line not at column 0"],
      ["", "line 1: a workflow without content"],
    ])
      expect(refusal(text), JSON.stringify(text)).toBe(reason);
  });
});

describe("the strict workflow YAML reader: characters and literal blocks", () => {
  it("refuses each line break of YAML 1.1 besides LF, wherever it stands", () => {
    for (const [character, code] of [
      ["\u0085", "U+0085"],
      ["\u2028", "U+2028"],
      ["\u2029", "U+2029"],
    ]) {
      // PyYAML and libyaml read each of these as a mapping with a `permissions` key.
      for (const [text, line] of [
        [`on: push\n# x${character}permissions: write-all\n`, 2],
        [`on: push # x${character}permissions: write-all\n`, 1],
        [`run: |\n  echo a${character}  echo b\nnext: x\n`, 2],
      ])
        expect(refusal(text), JSON.stringify(text)).toBe(`line ${line}: the line break ${code}`);
    }
  });

  it("refuses every character but printable ASCII outside the text of a literal block", () => {
    for (const [text, reason] of [
      ["run: cat report.md\u00A0#$(id)\n", "line 1: the character U+00A0"],
      ["steps:\n  -\u00A0name: a\n", "line 2: the character U+00A0"],
      ["env:\n  A: x\n  \u3000\n  B: y\n", "line 3: the character U+3000"],
      ["name: a\u000bb\n", "line 1: the character U+000B"],
      ["# A comment \u2014 with a dash.\non: push\n", "line 1: the character U+2014"],
      ["on: push\n\uFEFF# c\n", "line 2: the character U+FEFF"],
      ["name: a\t# c\n", "line 1: a tab"],
    ])
      expect(refusal(text), JSON.stringify(text)).toBe(reason);
  });

  it("reads a tab and other characters as the text of a literal block, but no control character", () => {
    expect(plain(parseWorkflowYaml("run: |\n  echo '\u2014'\n  \tindented\nnext: x\n")).run).toBe(
      "echo '\u2014'\n\tindented\n",
    );
    expect(refusal("run: |\n  echo \u0007\nnext: x\n")).toBe(
      "line 2: the character U+0007 in a literal block",
    );
  });

  it("decodes the end of a literal block as YAML does", () => {
    // Each value is PyYAML 6.0.3's, with its pure and its libyaml loader alike.
    for (const [text, value] of [
      ["next: x\nrun: |\n  a", "a"],
      ["next: x\nrun: |\n  a\n   \n", "a\n \n"],
      ["next: x\nrun: |-\n  a\n   \n", "a\n "],
      ["next: x\nrun: |+\n  a\n", "a\n"],
      ["next: x\nrun: |+\n  a", "a"],
      ["next: x\nrun: |+\n  a\n\n", "a\n\n"],
      ["next: x\nrun: |+\n  a\n   \n", "a\n \n"],
      ["next: x\nrun: |+\n  a\n\n  ", "a\n\n"],
      ["run: |\n  a\n  \t\nnext: x\n", "a\n\t\n"],
      ["run: |+\n  a\n  \t\nnext: x\n", "a\n\t\n"],
      ["run: |\n  a\n  \u00A0\nnext: x\n", "a\n\u00A0\n"],
      ["run: |\n\n  \n  a\nnext: x\n", "\n\na\n"],
      ["run: |\n  a\n      \n  b\nnext: x\n", "a\n    \nb\n"],
      ["run: |+\n  a\n\n\nnext: x\n", "a\n\n\n"],
    ])
      expect(plain(parseWorkflowYaml(text)).run, JSON.stringify(text)).toBe(value);
  });

  it("refuses an empty literal block and an empty line deeper than the block's text", () => {
    for (const [text, reason] of [
      ["next: x\nrun: |\n", "line 2: an empty block scalar"],
      ["next: x\nrun: |+\n\n\n", "line 2: an empty block scalar"],
      [
        "run: |\n      \n  a\nnext: x\n",
        "line 2: an empty line deeper than the block scalar's text",
      ],
    ])
      expect(refusal(text), JSON.stringify(text)).toBe(reason);
  });

  it("refuses noncharacters in a literal block, and a tab right after its first indentation", () => {
    for (const [text, reason] of [
      [
        `run: |\n  echo ${String.fromCodePoint(0xfffe)}\nnext: x\n`,
        "line 2: the character U+FFFE in a literal block",
      ],
      [
        `run: |\n  echo ${String.fromCodePoint(0xffff)}\nnext: x\n`,
        "line 2: the character U+FFFF in a literal block",
      ],
      ["run: |\n  \tindented\nnext: x\n", "line 2: a tab after the indentation of a literal block"],
      [
        "run: |\n\n  \tindented\nnext: x\n",
        "line 3: a tab after the indentation of a literal block",
      ],
    ])
      expect(refusal(text), JSON.stringify(text)).toBe(reason);
  });
});

describe("the strict workflow YAML reader: keys and bytes", () => {
  it("refuses a key repeated in another case, as GitHub does", () => {
    for (const [text, reason] of [
      ["run: a\nRun: b\n", "line 2: the keys run and Run, which differ only by case"],
      [
        "steps:\n  - run: a\n    RUN: b\n",
        "line 3: the keys run and RUN, which differ only by case",
      ],
      ["on: push\non: pull_request\n", "line 2: the key on twice"],
    ])
      expect(refusal(text), JSON.stringify(text)).toBe(reason);
  });

  it("reads bytes as strict UTF-8, keeping a byte order mark for its refusal", () => {
    const e = String.fromCodePoint(0xe9);
    const text = `on: push\nrun: |\n  echo caf${e}\nnext: x\n`;
    expect(plain(parseWorkflowYaml(Buffer.from(text, "utf8"))).run).toBe(`echo caf${e}\n`);
    // As Latin-1 the letter is one byte, 0xE9, which starts no complete UTF-8 sequence here.
    expect(refusal(Buffer.from(text, "latin1"))).toBe("line 3: bytes that are not UTF-8");
    expect(refusal(Buffer.from([0x6f, 0x6e, 0x3a, 0x20, 0xc3]))).toBe(
      "line 1: bytes that are not UTF-8",
    );
    expect(refusal(Buffer.from([0xef, 0xbb, 0xbf, ...Buffer.from("on: push\n")]))).toBe(
      "line 1: a byte order mark",
    );
  });
});
