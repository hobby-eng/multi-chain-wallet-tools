import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { BrowserHarness } from "../browser-regressions/host.mjs";

const { open, artifact } = BrowserHarness;
const EXPORT_REQUEST = "ckd-recovery-export-request-v1";
const VAULT = "#recovery-secret-vault";

/**
 * The Scanner shell trusts only the vault document it loaded: a window message from the frame,
 * which any document there could send, exports nothing and gets no answer. In Chromium the shell's
 * `frame-src 'none'` also refuses to load any other document into a frame; Firefox loads a local
 * file into a frame of a local page whatever the meta policy says, so there the shell link alone
 * keeps another document from exporting, and the case records what Firefox loaded.
 */
export class ScannerShellLinkCase {
  static async run(context, profile, run) {
    const page = await open(context, profile, "discovery-scanner", run);
    const downloads = [];
    page.on("download", (download) => downloads.push(download.suggestedFilename()));
    const vault = page.frameLocator(VAULT);

    // The old shell exported whatever the frame's window posted, so a document that replaced the
    // vault could save any text; the shell link's port is held by the loaded vault alone.
    const answers = await vault.locator("body").evaluate(async (_body, type) => {
      const received = [];
      window.addEventListener("message", (event) => received.push(event.data));
      window.parent.postMessage({ type, id: "forged", format: "csv", text: "forged,report" }, "*");
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return received;
    }, EXPORT_REQUEST);
    assert.deepEqual(answers, [], "The shell answered a window message from the frame");
    assert.deepEqual(downloads, [], "A window message from the frame started a download");

    // Chromium refuses any document but the vault's srcdoc, so a frame can hold no other one.
    const engine = context.browser()?.browserType().name();
    const violations = await page.evaluate(async (selector) => {
      const seen = [];
      document.addEventListener("securitypolicyviolation", (event) =>
        seen.push(event.effectiveDirective),
      );
      return new Promise((resolve) => {
        const frame = document.createElement("iframe");
        frame.src = document.location.href;
        document.body.append(frame);
        setTimeout(() => {
          frame.remove();
          resolve({ seen, vault: document.querySelector(selector) !== null });
        }, 1500);
      });
    }, VAULT);
    if (engine === "chromium")
      assert.ok(violations.seen.includes("frame-src"), "The shell loaded another document");
    else run.frameSrcUnderFile = { engine, violations: violations.seen };
    assert.equal(violations.vault, true);
    assert.equal(
      await vault.locator("#recovery-crypto-self-test-status.passed").count(),
      1,
      "The vault stopped working",
    );
    assert.equal(page.url(), pathToFileURL(artifact(profile, "discovery-scanner")).href);
    // AUD-035-SEC007: the vault's realm keeps no way to write the clipboard; the shell keeps its own.
    const vaultFrame = page.frames().find((frame) => frame.parentFrame() === page.mainFrame());
    assert.deepEqual(
      await vaultFrame.evaluate(() => [typeof document.execCommand, "clipboard" in navigator]),
      ["undefined", false],
      "The vault keeps a way to write the clipboard",
    );
    assert.equal(await page.evaluate(() => "clipboard" in navigator), true);
    const clipboard = "the vault's realm has neither the Clipboard API nor execCommand";
    return engine === "chromium"
      ? `Scanner shell: a window message from the frame exports nothing and gets no answer; frame-src 'none' refuses any document but the vault; ${clipboard}`
      : `Scanner shell: a window message from the frame exports nothing and gets no answer; ${engine} loads a local file into a frame despite frame-src 'none'; ${clipboard}`;
  }
}
