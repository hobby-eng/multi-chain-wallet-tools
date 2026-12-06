import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { profileToolIds } from "../build-profiles.mjs";
import { BrowserHarness } from "../browser-regressions/host.mjs";

const { artifact, output } = BrowserHarness;
// The message of packages/shared-ui/src/top-level-guard.ts, written out as the page shows it.
const FRAMED_PAGE_MESSAGE =
  "This tool does not run inside another page, which could cover or imitate its controls. Open the file directly in your browser.";
// The frames a tool builds itself, which a framed page must not load either.
const OWN_FRAMES = "#recovery-secret-vault, #viewer-orchard-boundary";

/**
 * Every tool page of the edition, loaded in an iframe of another local page, starts nothing and
 * shows only a short message: no control, no frame of its own, no worker of its own.
 */
export class FramedPagesCase {
  static async run(context, profile, run) {
    const folder = resolve(output, "framed-pages");
    mkdirSync(folder, { recursive: true });
    const framed = [];
    for (const tool of profileToolIds(profile)) {
      const toolUrl = pathToFileURL(artifact(profile, tool)).href;
      const wrapper = resolve(folder, `${profile.id}-${tool}.html`);
      writeFileSync(
        wrapper,
        `<!doctype html><html lang="en"><title>Framing page</title><iframe src="${toolUrl}" width="900" height="700"></iframe></html>`,
      );
      const page = await context.newPage();
      page.on("pageerror", (error) => run.pageErrors.push(String(error)));
      const workers = [];
      page.on("worker", (worker) => workers.push(worker.url()));
      await page.goto(pathToFileURL(wrapper).href);
      const frame = page.frames().find((candidate) => candidate.url() === toolUrl);
      assert.ok(frame !== undefined, `${tool} did not load in the framing page`);
      await frame.locator("#framed-page-message").waitFor();
      const state = await frame.evaluate(
        (selector) => ({
          message: document.querySelector("#framed-page-message")?.textContent,
          bodyElements: document.body.children.length,
          controls: document.querySelectorAll("button, input, select, textarea").length,
          frames: document.querySelectorAll(selector).length,
        }),
        OWN_FRAMES,
      );
      assert.deepEqual(
        state,
        { message: FRAMED_PAGE_MESSAGE, bodyElements: 1, controls: 0, frames: 0 },
        `${tool} started inside another page`,
      );
      // The tool started no worker; a worker of the wrapper would not exist either.
      await page.waitForTimeout(500);
      assert.deepEqual(workers, [], `${tool} started a worker inside another page`);
      await page.close();
      framed.push(tool);
    }
    return `Framed pages start nothing and show only the message: ${framed.join(", ")}`;
  }
}
