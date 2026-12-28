// The checks that a tool's page reports as passed, read in a browser: each self-test stage that
// passes sends SELF_TEST_PASSED_EVENT to its document with the names of its checks, which the page
// itself no longer lists. The writer of docs/dev/SELF_TESTS.md and the browser checks read them here.
import { SELF_TEST_PASSED_EVENT } from "../packages/shared-ui/src/passport-self-test.ts";

/** Records each event of every frame's document in that frame's `globalThis.__selfTests`. */
function record(event) {
  globalThis.__selfTests = [];
  document.addEventListener(event, ({ detail }) => globalThis.__selfTests.push(detail));
}

/** Makes every page that `context` opens from now on record its passed self-test stages. */
export async function recordSelfTestEvents(context) {
  await context.addInitScript(record, SELF_TEST_PASSED_EVENT);
}

/** The checks of `stage` ("startup" or "full") that the frames of `page` recorded, in frame order. */
export async function passedChecks(page, stage) {
  const checks = [];
  for (const frame of page.frames()) {
    const stages = await frame.evaluate(() => globalThis.__selfTests ?? []).catch(() => []);
    for (const detail of stages) if (detail.stage === stage) checks.push(...detail.checks);
  }
  return checks;
}
