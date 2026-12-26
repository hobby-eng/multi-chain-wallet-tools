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

/**
 * The vault markup that `pnpm build:html -- --tool discovery-scanner ...args` starts from: the
 * profile builder hands `args`, without `--tool`, to the Scanner's builder.
 */
function vaultPage(...args) {
  const profile = parseBuildProfile(args);
  const options = parseToolFeatureOptions("discovery-scanner", profile, args);
  const vault = applyProfileTemplate(
    VAULT,
    profile,
    getToolBuild(profile, "discovery-scanner"),
    options,
  );
  return applyDiscoveryFeatureTemplate(vault, options);
}

describe("the Scanner's Dash instructions follow the build's coins (R66 L-4)", () => {
  /**
   * The public-key placeholder, the scope warning above the public-key field, the paragraphs of the
   * field's "?" and the batch note of a page.
   */
  function inputText(page) {
    const panel = /<div\s+id="public-input"[\s\S]*?<p\s+id="watch-only-detection"/u.exec(page)?.[0];
    const flat = (text) =>
      text
        .replace(/<[^>]*>/gu, "")
        .replace(/\s+/gu, " ")
        .trim();
    return {
      placeholder: /id="watch-only-keys"[^>]*\splaceholder="([^"]*)"/u.exec(page)?.[1],
      scope: flat(
        /class="warning-callout public-key-scope">([\s\S]*?)<\/p>/u.exec(page)?.[1] ?? "",
      ).slice(0, 40),
      notes: [...(panel ?? "").matchAll(/<p>([\s\S]*?)<\/p>/gu)].map(([, note]) =>
        flat(note).slice(0, 40),
      ),
      batch: flat(/The selected network and account apply[\s\S]*?<\/p>/u.exec(page)?.[0] ?? ""),
    };
  }
  const BATCH = (dash) =>
    `The selected network and account apply to every coin. Address minimums apply per supported standard branch${dash ? "; Dash component settings below apply only to Dash" : ""}. Network concurrency is shared across all coins. An empty result covers only the configured paths and ranges.`;

  const SCOPE = "Limited search scope. Public keys only c";
  const DETECTION = "One key per line. Each line is checked o";

  it("gives no Dash instruction in a build without Dash", () => {
    expect(inputText(vaultPage("--profile", "multi-chain", "--coins", "bitcoin"))).toEqual({
      placeholder: "Paste a public key, account xpub, or descriptor. One key per line.",
      scope: SCOPE,
      notes: [DETECTION],
      batch: BATCH(false),
    });
    const ethereum = ["--coins", "ethereum", "--features", "watch-only-discovery"];
    expect(inputText(vaultPage("--profile", "multi-chain", ...ethereum))).toEqual({
      placeholder: "Paste a public key or account xpub. One key per line.",
      scope: SCOPE,
      notes: [DETECTION],
      batch: "",
    });
  });

  it("keeps the Dash instructions of the builds with Dash", () => {
    const dashNotes = [
      DETECTION,
      "Dash Core public descriptors: select Das",
      "For Dash legacy mobile keys, use dash-le",
    ];
    for (const args of [[], ["--coins", "dash"]])
      expect(inputText(vaultPage("--profile", "multi-chain", ...args))).toEqual({
        placeholder:
          "Paste a public key, account xpub, descriptor, or Dash Orchard viewing key. One key per line.",
        scope: SCOPE,
        notes: dashNotes,
        batch: BATCH(true),
      });
    expect(inputText(vaultPage("--profile", "dash-community"))).toEqual({
      placeholder:
        "Paste a public key, account xpub, or Dash Orchard viewing key. One key per line.",
      scope: SCOPE,
      notes: dashNotes,
      batch: BATCH(true),
    });
  });
});

/** The second workflow step and the footer's privacy text. */
function workflowAndFooter(page) {
  const flat = (text) =>
    text
      .replace(/<[^>]*>/gu, " ")
      .replace(/\s+/gu, " ")
      .trim();
  const footer = flat(/<footer>([\s\S]*?)<\/footer>/u.exec(page)[1]);
  return {
    scan: flat(/<span>02<\/span>([\s\S]*?)<\/article>/u.exec(page)[1]),
    privacy: footer.slice(footer.indexOf("No persistence"), footer.indexOf(" Build —")),
  };
}

const WATCH_ONLY_PRIVACY =
  "No persistence, analytics, cookies, external scripts, or private-key input. Entered public keys remain inside a CSP network-denied Public Input Boundary; only derived public requests cross into the Network Worker.";
const DASH_SCAN = "Scan through isolation Evo SDK receives public query data only";

describe("the Scanner's watch-only pages take no phrase, in their footer too (R67 L-2)", () => {
  it.each([
    ["Bitcoin", "multi-chain", ["--coins", "bitcoin"]],
    ["Dash", "dash-community", []],
  ])("words a %s watch-only page for its public keys", (_, profile, coins) => {
    const page = vaultPage("--profile", profile, ...coins, "--features", "watch-only-discovery");
    expect(workflowAndFooter(page).privacy).toBe(WATCH_ONLY_PRIVACY);
    expect(page).toContain("<strong>Enter locally</strong><small>Public keys only</small>");
    expect(page).not.toMatch(
      /seed-source|single-mnemonic|batch-mnemonics|Secret Vault|recovery phrase or|Mnemonic/u,
    );
    expect(page).not.toMatch(/BIP39 (?:recovery )?phrases/u);
  });

  it("rewrites the footer wherever Prettier breaks its lines", () => {
    // The template as Prettier reflowed it in 88cd8db, and as it might reflow it again.
    const reflowed = VAULT.replace(
      /Mnemonic, seed and\s+Orchard FVK remain/u,
      "Mnemonic,\n          seed and Orchard FVK remain",
    );
    expect(reflowed).not.toBe(VAULT);
    const command = ["--profile", "multi-chain", "--features", "watch-only-discovery"];
    const profile = parseBuildProfile(command);
    const options = parseToolFeatureOptions("discovery-scanner", profile, command);
    const vault = applyProfileTemplate(
      reflowed,
      profile,
      getToolBuild(profile, "discovery-scanner"),
      options,
    );
    expect(workflowAndFooter(applyDiscoveryFeatureTemplate(vault, options)).privacy).toBe(
      WATCH_ONLY_PRIVACY,
    );
  });

  it("fails the build when the template no longer holds a text it rewrites", () => {
    const reworded = VAULT.replace("Evo SDK runs in a separate Worker.", "Evo SDK runs apart.");
    const command = ["--profile", "multi-chain", "--coins", "bitcoin"];
    const profile = parseBuildProfile(command);
    const options = parseToolFeatureOptions("discovery-scanner", profile, command);
    const vault = applyProfileTemplate(
      reworded,
      profile,
      getToolBuild(profile, "discovery-scanner"),
      options,
    );
    expect(() => applyDiscoveryFeatureTemplate(vault, options)).toThrow(
      /^Discovery template no longer holds the text it rewrites: \/No\\s\+persistence,/u,
    );
  });
});

describe("the Scanner's introduction names the input its build takes (AUD-047-DOC004)", () => {
  const introduction = (page) => {
    const flat = (text) => text.replace(/\s+/gu, " ").trim();
    return {
      step: /<strong>Enter locally<\/strong><small>([^<]*)<\/small>/u.exec(page)[1],
      help: flat(/data-help="scanner-overview">[\s\S]*?<p>([\s\S]*?)<\/p>/u.exec(page)[1]),
    };
  };
  const PROFILES = [
    ["--profile", "multi-chain"],
    ["--profile", "multi-chain", "--coins", "bitcoin"],
    ["--profile", "dash-community"],
  ];

  it.each(PROFILES.map((args) => [args.slice(1).join(" "), args]))(
    "in the builds of %s",
    (_, args) => {
      const both = introduction(vaultPage(...args));
      expect(both.step).toBe("BIP39 phrases or a public key");
      expect(both.help).toContain("from a BIP39 phrase, a batch of phrases or public keys, and");
      const seeds = introduction(vaultPage(...args, "--features", "seed-discovery"));
      expect(seeds.step).toBe("BIP39 phrases");
      expect(seeds.help).toContain("from a BIP39 phrase or a batch of phrases, and");
      expect(seeds.help).not.toContain("public key");
      const keys = introduction(vaultPage(...args, "--features", "watch-only-discovery"));
      expect(keys.step).toBe("Public keys only");
      expect(keys.help).toContain("Derives a wallet's addresses from public keys, and");
      expect(keys.help).toContain("The keys stay in a part of the page that cannot reach");
      expect(keys.help).not.toMatch(/phrase/u);
    },
  );
});

describe("the Scanner's workflow and footer follow the build's coins (R67 L-4)", () => {
  it("names no Platform, Orchard or Evo SDK in a seed build without Dash", () => {
    const page = vaultPage("--profile", "multi-chain", "--coins", "bitcoin,ethereum");
    expect(workflowAndFooter(page)).toEqual({
      scan: "Scan through isolation Network Worker receives public query data only",
      privacy:
        "No persistence, analytics, cookies, external scripts, or secret-bearing network requests. Mnemonic and seed remain inside a CSP network-denied Secret Vault; only derived public requests cross into the Network Worker.",
    });
  });

  it("keeps the Dash workflow and footer of the builds with Dash", () => {
    for (const args of [
      ["--profile", "multi-chain"],
      ["--profile", "dash-community"],
    ])
      expect(workflowAndFooter(vaultPage(...args))).toEqual({
        scan: DASH_SCAN,
        privacy:
          "No persistence, analytics, cookies, external scripts, or secret-bearing network requests. Mnemonic, seed and Orchard FVK remain inside a CSP network-denied Secret Vault; Evo SDK runs in a separate Worker.",
      });
    const watchOnly = ["--coins", "dash", "--features", "watch-only-discovery"];
    expect(workflowAndFooter(vaultPage("--profile", "multi-chain", ...watchOnly))).toEqual({
      scan: DASH_SCAN,
      privacy: WATCH_ONLY_PRIVACY,
    });
  });
});
