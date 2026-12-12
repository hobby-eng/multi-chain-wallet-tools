// The Scanner's vault page of a build, composed as
// apps/discovery-scanner/scripts/build-discovery-scanner-html.mjs composes it before bundling: the
// build profile, the selected coins and features, the profile template, then the feature template.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyProfileTemplate, getToolBuild, parseBuildProfile } from "./build-profiles.mjs";
import { applyDiscoveryFeatureTemplate } from "./discovery-composition.mjs";
import { parseToolFeatureOptions } from "./tool-feature-options.mjs";

const VAULT = readFileSync(
  new URL("../apps/discovery-scanner/src/index.html", import.meta.url),
  "utf8",
);

/** The vault markup that `pnpm build:html -- --tool discovery-scanner ...args` starts from. */
function vaultPage(...args) {
  const command = ["--tool", "discovery-scanner", ...args];
  const profile = parseBuildProfile(command);
  const options = parseToolFeatureOptions("discovery-scanner", profile, command);
  const vault = applyProfileTemplate(
    VAULT,
    profile,
    getToolBuild(profile, "discovery-scanner"),
    options,
  );
  return applyDiscoveryFeatureTemplate(vault, options);
}

describe("the Scanner's Dash instructions follow the build's coins (R66 L-4)", () => {
  /** The public-key placeholder, the notes of the public-key panel and the batch note of a page. */
  function inputText(page) {
    const panel = /<div\s+id="public-input"[\s\S]*?<p id="watch-only-detection"/u.exec(page)?.[0];
    const flat = (text) =>
      text
        .replace(/<[^>]*>/gu, "")
        .replace(/\s+/gu, " ")
        .trim();
    return {
      placeholder: /id="watch-only-keys"[^>]*\splaceholder="([^"]*)"/u.exec(page)?.[1],
      notes: [...(panel ?? "").matchAll(/<p class="field-note[^"]*">([\s\S]*?)<\/p>/gu)].map(
        ([, note]) => flat(note).slice(0, 40),
      ),
      batch: flat(/The selected network and account apply[\s\S]*?<\/p>/u.exec(page)?.[0] ?? ""),
    };
  }
  const BATCH = (dash) =>
    `The selected network and account apply to every coin. Address minimums apply per supported standard branch${dash ? "; Dash component settings below apply only to Dash" : ""}. Zero-balance activity is included. Custom paths are disabled in this mode. Network concurrency is shared across all coins. An empty result covers only the configured paths and ranges.`;

  it("gives no Dash instruction in a build without Dash", () => {
    expect(inputText(vaultPage("--profile", "multi-chain", "--coins", "bitcoin"))).toEqual({
      placeholder: "Paste a public key, account xpub, or descriptor. One key per line.",
      notes: ["Limited search scope. Public keys only c"],
      batch: BATCH(false),
    });
    const ethereum = ["--coins", "ethereum", "--features", "watch-only-discovery"];
    expect(inputText(vaultPage("--profile", "multi-chain", ...ethereum))).toEqual({
      placeholder: "Paste a public key or account xpub. One key per line.",
      notes: ["Limited search scope. Public keys only c"],
      batch: "",
    });
  });

  it("keeps the Dash instructions of the builds with Dash", () => {
    const dashNotes = [
      "Dash Core public descriptors: select Das",
      "Limited search scope. Public keys only c",
      "For Dash legacy mobile keys, use dash-le",
    ];
    for (const args of [[], ["--coins", "dash"]])
      expect(inputText(vaultPage("--profile", "multi-chain", ...args))).toEqual({
        placeholder:
          "Paste a public key, account xpub, descriptor, or Dash Orchard viewing key. One key per line.",
        notes: dashNotes,
        batch: BATCH(true),
      });
    expect(inputText(vaultPage("--profile", "dash-community"))).toEqual({
      placeholder:
        "Paste a public key, account xpub, or Dash Orchard viewing key. One key per line.",
      notes: dashNotes,
      batch: BATCH(true),
    });
  });
});
