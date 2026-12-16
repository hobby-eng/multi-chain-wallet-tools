// The owner of the two processes the launcher acceptance check starts: a browser and the launcher.

/**
 * Runs `body` with a browser and a started launcher and ends both on every path. The browser is
 * launched first, so that a browser that fails to start leaves no launcher process listening behind
 * (AUD-035-SEC009); the launcher is killed before the browser closes, and a browser that fails to
 * close still leaves the launcher killed.
 */
export async function withBrowserAndLauncher(launchBrowser, startLauncher, body) {
  const browser = await launchBrowser();
  let launcher;
  try {
    launcher = startLauncher();
    return await body(browser, launcher);
  } finally {
    try {
      launcher?.child.kill();
    } finally {
      await browser.close();
    }
  }
}

/**
 * The header lines of an HTTP head, without its status line: a header is asserted as a whole line,
 * the last one too, which no line break follows once the head is cut at its blank line
 * (AUD-035-BLD009).
 */
export function headerLines(head) {
  return head.split("\r\n").slice(1);
}
