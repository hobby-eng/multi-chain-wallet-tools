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

/** The hero's trust items, capabilities and second workflow step, and the footer's privacy text. */
function heroAndFooter(page) {
  const flat = (text) =>
    text
      .replace(/<[^>]*>/gu, " ")
      .replace(/\s+/gu, " ")
      .trim();
  const items = (pattern) =>
    [...pattern.exec(page)[1].matchAll(/<span>([^<]*)<\/span\s*>/gu)].map(([, item]) => item);
  const footer = flat(/<footer>([\s\S]*?)<\/footer>/u.exec(page)[1]);
  return {
    trust: items(/<div class="recovery-trust-row"[^>]*>([\s\S]*?)<\/div>/u),
    capabilities: items(/<div class="capability-list">([\s\S]*?)<\/aside>/u),
    scan: flat(/<span>02<\/span>([\s\S]*?)<\/article>/u.exec(page)[1]),
    privacy: footer.slice(footer.indexOf("No persistence"), footer.indexOf(" Build —")),
  };
}

const WATCH_ONLY_PRIVACY =
  "No persistence, analytics, cookies, external scripts, or private-key input. Entered public keys remain inside a CSP network-denied Public Input Boundary; only derived public requests cross into the Network Worker.";
const DASH_HERO = {
  capabilities: [
    "Core receive + change",
    "Platform addresses + identities",
    "Orchard account pool",
  ],
  scan: "Scan through isolation Evo SDK receives public query data only",
};

describe("the Scanner's watch-only pages take no phrase, in their footer too (R67 L-2)", () => {
  it.each([
    ["Bitcoin", "multi-chain", ["--coins", "bitcoin"]],
    ["Dash", "dash-community", []],
  ])("words a %s watch-only page for its public keys", (_, profile, coins) => {
    const page = vaultPage("--profile", profile, ...coins, "--features", "watch-only-discovery");
    expect(heroAndFooter(page).privacy).toBe(WATCH_ONLY_PRIVACY);
    expect(page).toContain("<strong>Enter locally</strong><small>Public keys only</small>");
    expect(page).not.toMatch(
      /seed-source|single-mnemonic|batch-mnemonics|Secret Vault|recovery phrase or|Mnemonic/u,
    );
  });

  /** The paragraph under the hero's heading. */
  const introduction = (page) => /<h1>[\s\S]*?<\/h1>\s*<p>([^<]*)<\/p>/u.exec(page)?.[1];

  it.each([
    [
      "multi-chain",
      ["--coins", "bitcoin"],
      "Search supported wallet account structures from public keys and account xpubs, without a recovery phrase, then review and export discovery findings.",
    ],
    [
      "multi-chain",
      ["--coins", "dash"],
      "Search supported wallet account structures from public keys and account xpubs, without a recovery phrase, then review and export discovery findings.",
    ],
    [
      "dash-community",
      [],
      "Scan Dash Core receive and change chains, Platform payment addresses, identities, and the Orchard pool from public keys, account xpubs, and Orchard viewing keys.",
    ],
  ])(
    "introduces a %s %j watch-only page by its public keys, not by phrases (R68 build-text)",
    (profile, coins, expected) => {
      const page = vaultPage("--profile", profile, ...coins, "--features", "watch-only-discovery");
      expect(introduction(page)).toBe(expected);
      expect(page).not.toMatch(/BIP39 (?:recovery )?phrases/u);
    },
  );

  it("keeps the phrase introduction of the seed pages", () => {
    expect(introduction(vaultPage("--profile", "multi-chain", "--coins", "bitcoin"))).toBe(
      "Search supported wallet account structures from one or several BIP39 recovery phrases, then review and export discovery findings.",
    );
    expect(introduction(vaultPage("--profile", "dash-community"))).toBe(
      "Scan Dash Core receive and change chains, Platform payment addresses, identities, and the complete Orchard pool from one or several BIP39 phrases.",
    );
  });

  it("fails a watch-only build whose page holds no edition's introduction", () => {
    const command = ["--profile", "multi-chain", "--features", "watch-only-discovery"];
    const profile = parseBuildProfile(command);
    const options = parseToolFeatureOptions("discovery-scanner", profile, command);
    const vault = applyProfileTemplate(
      VAULT,
      profile,
      getToolBuild(profile, "discovery-scanner"),
      options,
    ).replace("from one or several BIP39 recovery phrases", "from phrases");
    expect(() => applyDiscoveryFeatureTemplate(vault, options)).toThrow(
      "Discovery template no longer holds an edition's introduction.",
    );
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
    expect(heroAndFooter(applyDiscoveryFeatureTemplate(vault, options)).privacy).toBe(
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

describe("the Scanner's hero and footer follow the build's coins (R67 L-4)", () => {
  it("names no Platform, Orchard or Evo SDK in a seed build without Dash", () => {
    const page = vaultPage("--profile", "multi-chain", "--coins", "bitcoin,ethereum");
    expect(heroAndFooter(page)).toEqual({
      trust: ["Opaque-origin Secret Vault", "Vault network disabled by CSP"],
      capabilities: ["Standard wallet paths and address formats", "Balances by address or account"],
      scan: "Scan through isolation Network Worker receives public query data only",
      privacy:
        "No persistence, analytics, cookies, external scripts, or secret-bearing network requests. Mnemonic and seed remain inside a CSP network-denied Secret Vault; only derived public requests cross into the Network Worker.",
    });
  });

  it("keeps the Dash hero and footer of the builds with Dash", () => {
    for (const args of [
      ["--profile", "multi-chain"],
      ["--profile", "dash-community"],
    ])
      expect(heroAndFooter(vaultPage(...args))).toEqual({
        trust: [
          "Opaque-origin Secret Vault",
          "Vault network disabled by CSP",
          "Proof-verified Platform state",
        ],
        ...DASH_HERO,
        privacy:
          "No persistence, analytics, cookies, external scripts, or secret-bearing network requests. Mnemonic, seed and Orchard FVK remain inside a CSP network-denied Secret Vault; Evo SDK runs in a separate Worker.",
      });
    const watchOnly = ["--coins", "dash", "--features", "watch-only-discovery"];
    expect(heroAndFooter(vaultPage("--profile", "multi-chain", ...watchOnly))).toEqual({
      trust: [
        "Opaque-origin Public Input Boundary",
        "Vault network disabled by CSP",
        "Proof-verified Platform state",
      ],
      ...DASH_HERO,
      privacy: WATCH_ONLY_PRIVACY,
    });
  });
});
