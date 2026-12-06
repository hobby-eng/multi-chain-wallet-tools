import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { askHidden } from "./hidden-prompt.mjs";

const QUESTION = "Blockfrost Cardano mainnet project ID (not shown): ";
/** A visibly fake answer of the mainnet shape. */
const FAKE_KEY = "mainnetTESTONLYTESTONLYTESTONLYTESTONLY";

/**
 * A fake terminal: an input stream that says it is a terminal and records its raw-mode changes,
 * and an output that records everything written to it.
 */
function fakeTerminal({ terminal = true } = {}) {
  const input = new PassThrough();
  const modes = [];
  if (terminal) {
    input.isTTY = true;
    input.setRawMode = (mode) => {
      modes.push(mode);
      return input;
    };
  }
  const written = [];
  const output = { write: (text) => written.push(text) };
  return { input, output, modes, shown: () => written.join("") };
}

describe("a question asked without echo", () => {
  it("reads the answer typed up to Enter and shows only the question and a line break", async () => {
    const terminal = fakeTerminal();
    const answer = askHidden(QUESTION, terminal.input, terminal.output);
    terminal.input.write(`${FAKE_KEY.slice(0, 10)}`);
    terminal.input.write(`${FAKE_KEY.slice(10)}\r`);
    expect(await answer).toBe(FAKE_KEY);
    expect(terminal.shown()).toBe(`${QUESTION}\n`);
    expect(terminal.modes).toEqual([true, false]);
  });

  it("gives an empty answer when Enter or Ctrl+D comes first", async () => {
    for (const key of ["\r", "\u0004"]) {
      const terminal = fakeTerminal();
      const answer = askHidden(QUESTION, terminal.input, terminal.output);
      terminal.input.write(key);
      expect(await answer).toBe("");
      expect(terminal.modes).toEqual([true, false]);
    }
  });

  it("asks nothing and gives null when the input is not a terminal", async () => {
    const terminal = fakeTerminal({ terminal: false });
    expect(await askHidden(QUESTION, terminal.input, terminal.output)).toBeNull();
    expect(terminal.shown()).toBe("");
  });

  it("removes the last character typed on Backspace", async () => {
    const terminal = fakeTerminal();
    const answer = askHidden(QUESTION, terminal.input, terminal.output);
    terminal.input.write("mainnetX\u007f\bT\r");
    expect(await answer).toBe("mainneT");
  });

  it("rejects as cancelled on Ctrl+C, and leaves raw mode", async () => {
    const terminal = fakeTerminal();
    const answer = askHidden(QUESTION, terminal.input, terminal.output);
    terminal.input.write("main\u0003");
    await expect(answer).rejects.toMatchObject({ name: "AbortError" });
    expect(terminal.modes).toEqual([true, false]);
    expect(terminal.shown()).toBe(`${QUESTION}\n`);
  });
});
