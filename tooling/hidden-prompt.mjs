// Asks a question on a terminal and reads the answer without showing it: the terminal's echo is
// off while the person types, so that a secret typed in, such as a provider's project ID, shows
// neither on the screen nor in a record of the terminal's output. The answer goes nowhere but to
// the caller.

/** The characters that end or change an answer typed on a terminal in raw mode. */
const KEYS = Object.freeze({
  enter: "\r",
  newline: "\n",
  endOfInput: "\u0004",
  interrupt: "\u0003",
  backspace: "\u007f",
  controlH: "\b",
});

/**
 * Writes `question` to `output` and resolves with what the person then types on the terminal
 * `input` up to Enter (or Ctrl+D), read with the terminal in raw mode, so that nothing typed is
 * echoed; Backspace removes the last character. Only the question and a final line break are
 * written. Resolves with null, asking nothing, when `input` is not a terminal, and rejects with an
 * error named AbortError on Ctrl+C. The terminal leaves raw mode before the promise settles.
 */
export function askHidden(question, input, output) {
  if (input.isTTY !== true) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const decoder = new TextDecoder();
    let answer = "";
    const finish = (settle) => {
      input.removeListener("data", onData);
      input.setRawMode(false);
      input.pause();
      output.write("\n");
      settle();
    };
    function onData(chunk) {
      for (const character of decoder.decode(chunk, { stream: true })) {
        if ([KEYS.enter, KEYS.newline, KEYS.endOfInput].includes(character)) {
          finish(() => resolve(answer));
          return;
        }
        if (character === KEYS.interrupt) {
          const cancelled = new Error("The question was cancelled.");
          cancelled.name = "AbortError";
          finish(() => reject(cancelled));
          return;
        }
        answer =
          character === KEYS.backspace || character === KEYS.controlH
            ? Array.from(answer).slice(0, -1).join("")
            : answer + character;
      }
    }
    // Raw mode first, so that nothing typed once the question shows is echoed.
    input.setRawMode(true);
    output.write(question);
    input.on("data", onData);
    input.resume();
  });
}
