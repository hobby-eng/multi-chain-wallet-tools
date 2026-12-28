import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, it } from "vitest";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

it("names the pinned Playwright and the engines it bundles (AUD-035-DOC003)", () => {
  const version = JSON.parse(read("package.json")).devDependencies.playwright;
  const require = createRequire(import.meta.url);
  const core = require.resolve("playwright-core/package.json", {
    paths: [require.resolve("playwright/package.json")],
  });
  const browsers = JSON.parse(
    readFileSync(new URL("browsers.json", `file://${core}`), "utf8"),
  ).browsers;
  const major = (name) =>
    browsers.find((browser) => browser.name === name).browserVersion.split(".")[0];
  const checks = read("docs/dev/VERIFICATION.md")
    .split("\n## Browser checks\n")[1]
    ?.split("\n## ")[0];
  expect(checks?.replaceAll(/\s+/gu, " ")).toContain(
    `pinned Playwright ${version} bundles Chromium ${major("chromium")} and Firefox ${major("firefox")}.`,
  );
});
