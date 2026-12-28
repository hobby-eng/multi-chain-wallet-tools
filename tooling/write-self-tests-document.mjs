// Writes docs/dev/SELF_TESTS.md from the built pages of both editions in dist/ (pnpm build:html):
// each page runs its startup self-test in Chromium, then its full one, and every page tells its
// document which checks passed (self-test-events.mjs). A page
// built from other sources than the checkout's is refused, so the document matches the code.
// CHROMIUM_EXECUTABLE_PATH names a Chromium other than Playwright's own.
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { format, resolveConfig } from "prettier";

import { BUILD_PROFILES, getToolBuild } from "./build-profiles.mjs";
import { createBuildInfo } from "./build-metadata.mjs";
import { replaceFile } from "./replace-file.mjs";
import { loadPlaywright } from "./playwright-loader.mjs";
import {
  SELF_TESTS_DOCUMENT_PATH,
  SELF_TEST_TOOLS,
  renderSelfTestsDocument,
  selfTestSourceFingerprint,
} from "./self-tests-document.mjs";
import { passedChecks, recordSelfTestEvents } from "./self-test-events.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const TIMEOUT = 180_000;

/** Where each tool shows its passport, its badge and fingerprint, and its full self-test. */
const PAGES = Object.freeze({
  "key-derivation": {
    badge: "#crypto-self-test-status",
    fingerprint: "#build-fingerprint",
    full: { button: "#full-self-test", status: "#full-self-test-status" },
  },
  "discovery-scanner": {
    frame: "#recovery-secret-vault",
    badge: "#recovery-crypto-self-test-status",
    fingerprint: "#recovery-build-fingerprint",
    full: { button: "#recovery-full-self-test", status: "#recovery-full-self-test-status" },
  },
  "activity-viewer": {
    badge: "#viewer-crypto-self-test-status",
    fingerprint: "#viewer-build-fingerprint",
    full: { button: "#viewer-full-self-test", status: "#viewer-full-self-test-status" },
  },
  "psbt-inspector": {
    badge: "#psbt-self-test-status",
    fingerprint: "#psbt-build-fingerprint",
    full: { button: "#psbt-full-self-test", status: "#psbt-full-self-test-status" },
  },
});

async function waitText(scope, selector, pattern) {
  await scope.locator(selector).filter({ hasText: pattern }).waitFor({ timeout: TIMEOUT });
}

/** The startup and full checks of `tool`'s page in `profile`, refused unless every check passed. */
async function pageChecks(browser, profile, tool, expectedFingerprint) {
  const settings = PAGES[tool];
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    await recordSelfTestEvents(context);
    const page = await context.newPage();
    const path = resolve(root, "dist", getToolBuild(profile, tool).artifactRelativePath);
    await page.goto(pathToFileURL(path).href);
    const scope = settings.frame === undefined ? page : page.frameLocator(settings.frame);
    await scope.locator(`${settings.badge}.passed, ${settings.badge}.failed`).waitFor({
      timeout: TIMEOUT,
    });
    if ((await scope.locator(`${settings.badge}.passed`).count()) !== 1)
      throw new Error(`${path}: the startup self-test failed.`);
    const fingerprint = (await scope.locator(settings.fingerprint).textContent())?.trim();
    if (fingerprint !== expectedFingerprint)
      throw new Error(`${path} was built from other sources; run pnpm build:html first.`);
    if (settings.full !== undefined) {
      await scope.locator(settings.full.button).click();
      await waitText(scope, settings.full.status, /^(Every check passed|Failed: )/u);
      const status = (await scope.locator(settings.full.status).textContent()) ?? "";
      if (!status.startsWith("Every check passed"))
        throw new Error(`${path}: the full self-test failed.`);
    }
    const startup = await passedChecks(page, "startup");
    const full = settings.full === undefined ? undefined : await passedChecks(page, "full");
    if (startup.length === 0) throw new Error(`${path} announced no startup checks.`);
    return { editionName: profile.editionName, startup, full };
  } finally {
    await context.close();
  }
}

const { chromium } = await loadPlaywright();
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
});
const tools = {};
try {
  for (const { id } of SELF_TEST_TOOLS) {
    tools[id] = [];
    for (const profile of [BUILD_PROFILES["multi-chain"], BUILD_PROFILES["dash-community"]]) {
      const { fingerprint } = createBuildInfo(root, profile);
      tools[id].push(await pageChecks(browser, profile, id, fingerprint));
      console.log(`Read the self-tests of ${id} (${profile.id}).`);
    }
  }
} finally {
  await browser.close();
}
const path = resolve(root, SELF_TESTS_DOCUMENT_PATH);
const markdown = renderSelfTestsDocument(selfTestSourceFingerprint(root), tools);
replaceFile(path, await format(markdown, { ...(await resolveConfig(path)), filepath: path }));
console.log(`Wrote ${SELF_TESTS_DOCUMENT_PATH}.`);
