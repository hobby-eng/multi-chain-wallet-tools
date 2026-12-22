// The modules and known answers that a coin brings to a selective Deriver build: its message
// signers, its startup and full self-tests, and its own page modules (TON's phrase, Cardano's seed
// readers).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyProfileTemplate, BUILD_PROFILES, getToolBuild } from "./build-profiles.mjs";
import { selectedWorkerEntry } from "./key-derivation-composition.mjs";
import {
  applyKeyDerivationFeatureTemplate,
  derivationFeatureModules,
  parseKeyDerivationFeatures,
} from "./key-derivation-features.mjs";
import { options } from "./composition-test-helpers.mjs";

describe("coin-owned modules and known answers in selective builds", () => {
  it("selects signing workers from coins rather than visual edition", () => {
    const profile = { id: "multi-chain" };
    const signing = ["message-signing"];
    const dashWorker = selectedWorkerEntry("/workspace", profile, options(["dash"], signing));
    expect(dashWorker).toContain("new MessageSigners([DASH_MESSAGE_SIGNING])");
    expect(dashWorker).not.toContain("bitcoin");
    const bitcoinWorker = selectedWorkerEntry("/workspace", profile, options(["bitcoin"], signing));
    expect(bitcoinWorker).toContain("new MessageSigners([BITCOIN_MESSAGE_SIGNING])");
  });

  it("brings each feature's known answers with the feature, quick ones at startup", () => {
    const profile = { id: "multi-chain" };
    const all = ["bip85", "silent-payments", "bip38-encrypt", "message-signing"];
    const bitcoinWorker = selectedWorkerEntry("/workspace", profile, options(["bitcoin"], all));
    expect(bitcoinWorker).toContain(
      "startupSelfTests: [runSilentPaymentSelfTest, runBip85SelfTest, runBitcoinMessageSigningSelfTest]",
    );
    expect(bitcoinWorker).toContain("fullSelfTests: [runBip322FullSelfTest, runBip38FullSelfTest]");
    expect(bitcoinWorker).toContain('new Bip38Encrypter([[BITCOIN_BIP38, ["bitcoin-legacy"]]])');
    // A coin's vectors come only with the coin (AUD-023-BLD001).
    expect(bitcoinWorker).not.toContain("-dash.ts");
    const dashWorker = selectedWorkerEntry("/workspace", profile, options(["dash"], all));
    expect(dashWorker).toContain("message-signer-self-test-dash.ts");
    expect(dashWorker).toContain("bip38-dash.ts");
    expect(dashWorker).toContain("masternode-self-test-dash.ts");
    expect(dashWorker).not.toContain("-bitcoin.ts");
    expect(dashWorker).not.toContain("runBip322FullSelfTest");
    const both = selectedWorkerEntry("/workspace", profile, options(["bitcoin", "dash"], all));
    expect(both).toContain(
      "fullSelfTests: [runBip322FullSelfTest, runDashMasternodeFullSelfTest, runBip38FullSelfTest]",
    );
    // Litecoin, Dogecoin and Bitcoin Cash bring their own BIP38 bindings, and nothing of Bitcoin's.
    const p2pkh = selectedWorkerEntry(
      "/workspace",
      profile,
      options(["litecoin", "dogecoin", "bitcoin-cash"], ["bip38-encrypt"]),
    );
    expect(p2pkh).toContain(
      'new Bip38Encrypter([[LITECOIN_BIP38, ["litecoin-legacy"]], [DOGECOIN_BIP38, ["dogecoin"]], [BITCOIN_CASH_BIP38, ["bitcoin-cash","bitcoin-cash-coin-type-0"]]])',
    );
    expect(p2pkh).not.toContain("bip38-bitcoin.ts");
    // The masternode keys are Dash's own protocol: they come with the coin, without a feature.
    const bare = selectedWorkerEntry("/workspace", profile, options(["dash"], []));
    expect(bare).toContain("startupSelfTests: [], fullSelfTests: [runDashMasternodeFullSelfTest]");
    expect(selectedWorkerEntry("/workspace", profile, options(["bitcoin"], []))).toContain(
      "startupSelfTests: [], fullSelfTests: []",
    );
    // TON's 100,000-round key check comes with TON alone.
    expect(selectedWorkerEntry("/workspace", profile, options(["ton"], []))).toContain(
      "startupSelfTests: [], fullSelfTests: [runTonKeyFullSelfTest]",
    );
    expect(both).not.toContain("ton-key-self-test.ts");
    // Cardano's slower vectors come with Cardano alone.
    expect(selectedWorkerEntry("/workspace", profile, options(["cardano"], []))).toContain(
      "startupSelfTests: [], fullSelfTests: [runCardanoKeyFullSelfTest]",
    );
    expect(both).not.toContain("cardano-key-self-test.ts");
  });

  it("brings the page's TON phrase feature with TON alone, and Cardano's seed readers with Cardano", () => {
    const installers = (coins, features) =>
      derivationFeatureModules(options(coins, features)).map(([, , symbol]) => symbol);
    expect(installers(["ton"], [])).toEqual(["installTonPhraseFeature"]);
    expect(installers(["bitcoin", "ton"], ["mhfe", "bip85"])).toEqual([
      "installBip85Feature",
      "installCheckedMnemonicFeature",
      "installTonPhraseFeature",
    ]);
    expect(installers(["bitcoin", "tron"], ["mhfe"])).toEqual(["installCheckedMnemonicFeature"]);
    // Cardano's phrase seed readers come with Cardano alone, beside TON's phrase.
    expect(installers(["cardano"], [])).toEqual(["phraseSeedReaders"]);
    expect(installers(["ton", "cardano"], [])).toEqual([
      "installTonPhraseFeature",
      "phraseSeedReaders",
    ]);
    expect(installers(["solana"], [])).toEqual([]);
    const template = '<div id="ton-generation"><input id="ton-generation-enabled" /></div>';
    expect(applyKeyDerivationFeatureTemplate(template, options(["ton"]))).toContain(
      "ton-generation-enabled",
    );
    expect(applyKeyDerivationFeatureTemplate(template, options(["tron"]))).not.toContain(
      "ton-generation",
    );
    // The child wallet's note on its one Cardano tab comes with Cardano.
    const child =
      '<section id="bip85-wallet-workspace"><p id="bip85-wallet-cardano-note" data-coin-family-note="cardano" hidden>Cardano has only its Ledger tab here.</p></section>';
    expect(applyKeyDerivationFeatureTemplate(child, options(["cardano"]))).toContain(
      "bip85-wallet-cardano-note",
    );
    expect(applyKeyDerivationFeatureTemplate(child, options(["bitcoin", "ton"]))).toBe(
      '<section id="bip85-wallet-workspace"></section>',
    );
    // So does the Matcher's note on Cardano's roles.
    const matcher = '<p>Payment addresses.<span id="matcher-cardano-note"> For Cardano…</span></p>';
    expect(applyKeyDerivationFeatureTemplate(matcher, options(["cardano"]))).toBe(matcher);
    expect(applyKeyDerivationFeatureTemplate(matcher, options(["dash"]))).toBe(
      "<p>Payment addresses.</p>",
    );
    // And the Matcher's note on Zcash's shielded addresses comes with Zcash.
    const zcash = '<p>Payment addresses.<span id="matcher-zcash-note"> For Zcash…</span></p>';
    expect(applyKeyDerivationFeatureTemplate(zcash, options(["zcash"]))).toBe(zcash);
    expect(applyKeyDerivationFeatureTemplate(zcash, options(["dash"]))).toBe(
      "<p>Payment addresses.</p>",
    );
  });
});

describe("coin- and feature-named page text in selective builds (R65 L-4, R66 L-3)", () => {
  const template = readFileSync("apps/key-derivation/src/index.html", "utf8");
  /** The Deriver's page as build-key-derivation-html.mjs composes it, before bundling. */
  function page(profileId, args = []) {
    const profile = BUILD_PROFILES[profileId];
    const features = parseKeyDerivationFeatures(profile, args);
    const featureProfile = {
      ...profile,
      capabilities: {
        ...profile.capabilities,
        bip85: features.has("bip85"),
        bitcoinSilentPayments: features.has("silent-payments"),
      },
    };
    const tool = getToolBuild(profile, "key-derivation");
    return applyKeyDerivationFeatureTemplate(
      applyProfileTemplate(template, featureProfile, tool, features),
      features,
    );
  }
  /** The visible text of the first match of `pattern`, tags removed and spaces collapsed. */
  const text = (html, pattern) =>
    (pattern.exec(html)?.[0] ?? "")
      .replace(/<[^>]*>/gu, "")
      .replace(/\s+/gu, " ")
      .trim();
  const matcherLabel = /<label for="matcher-addresses"[\s\S]*?<\/label\s*>/u;
  const changeNote = /Also search the selected coin's[\s\S]*?<\/p\s*>/u;
  const matcherNote = /<p id="matcher-scope-note"[^>]*>[\s\S]*?<\/p>/u;
  const matcherDashNote = /<p id="matcher-dash-note">[\s\S]*?<\/p>/u;
  const wifOption = /<option value="wif">[^<]*<\/option>/u;

  it("names Dash in the Wallet Matcher only in builds with Dash", () => {
    for (const html of [
      page("multi-chain"),
      page("dash-community"),
      page("multi-chain", ["--coins", "dash"]),
    ]) {
      expect(text(html, matcherLabel)).toBe(
        "Known payment address or Dash Identity MASTER-key HASH160",
      );
      expect(text(html, changeNote)).toBe(
        "Also search the selected coin's internal/change branches, including Dash Core, CoinJoin, and Platform where supported.",
      );
      // The note under the fields is empty until a token is chosen; the coin notes are in a "?".
      expect(text(html, matcherNote)).toBe("");
      expect(text(html, matcherDashNote)).toBe(
        "Dash: identity funding addresses too. For a Dash Identity, enter the HASH160 of its MASTER authentication public key.",
      );
    }
    for (const coins of ["solana", "bitcoin"]) {
      const html = page("multi-chain", ["--coins", coins]);
      expect(text(html, matcherLabel)).toBe("Known payment address");
      expect(/id="matcher-addresses"[^>]*\splaceholder="([^"]*)"/u.exec(html)?.[1]).toBe(
        "One entry per numbered line, at most 1,000 lines",
      );
      expect(text(html, changeNote)).toBe(
        "Also search the selected coin's internal/change branches where supported.",
      );
      expect(text(html, matcherNote)).toBe("");
      // Without Dash, Cardano or Zcash the "?" of the addresses has no coin notes.
      expect(html).not.toContain('id="matcher-dash-note"');
      expect(html).not.toContain('id="matcher-cardano-note"');
      expect(html).not.toContain('id="matcher-zcash-note"');
    }
  });

  it("names on the BIP85 WIF application only the coins whose encodings the build keeps", () => {
    const wif = (profileId, args) => wifOption.exec(page(profileId, args))?.[0];
    expect(wif("multi-chain", [])).toBe(
      '<option value="wif">WIF private key · Bitcoin / Dash</option>',
    );
    expect(wif("multi-chain", ["--coins", "bitcoin"])).toBe(
      '<option value="wif">WIF private key · Bitcoin</option>',
    );
    expect(wif("multi-chain", ["--coins", "dash"])).toBe(
      '<option value="wif">WIF private key · Dash</option>',
    );
    expect(wif("dash-community", [])).toBe('<option value="wif">WIF private key · Dash</option>');
    const ethereum = page("multi-chain", ["--coins", "ethereum", "--features", "derive,bip85"]);
    expect(ethereum).toContain(
      '<select form="bip85-form" id="bip85-application" data-doc="deriver-bip85-application">',
    );
    expect(wifOption.exec(ethereum)).toBeNull();
  });

  // The recovery notes that name another panel: SSKR's, the hidden SeedQR's and MnemoCode's.
  const sskrHelp = /Splits BIP39 entropy into Shamir shares[\s\S]*?<\/p>/u;
  const hiddenSeedQr = /Protect\s+the\s+phrase\s+first[^.]*\./u;
  const encodeDates = /<p>\s*[^<]*above uses? these dates too\.\s*<\/p>/u;
  const reencode = /Make a new backup from an existing one[\s\S]*?<\/p>/u;
  const maskedWords = /Off by default; it applies to [^.]*/u;
  /** The five notes of `page`, as the person reads them. */
  const recoveryNotes = (html) =>
    [sskrHelp, hiddenSeedQr, encodeDates, reencode, maskedWords].map((note) => text(html, note));

  it("names in recovery notes only the panels the build has", () => {
    const features = "derive,seedqr,mnemocode,sskr";
    expect(
      recoveryNotes(page("multi-chain", ["--coins", "bitcoin", "--features", features])),
    ).toEqual([
      "Splits BIP39 entropy into Shamir shares in the Blockchain Commons SSKR format, separate from SLIP-39. Shares split the secret but do not encrypt it.",
      "Protect the phrase first.",
      "The split and the pattern above use these dates too.",
      "Make a new backup from an existing one without typing its seed phrase. First read the old backup and confirm its phrase; then use the same Encode, share and backup-check options as a new backup.",
      "Off by default; it applies to one copy, shares and Embroidery alike",
    ]);
    const cards = ["--coins", "bitcoin", "--features", "derive,mnemocode,mnemocode-cards"];
    expect(recoveryNotes(page("multi-chain", cards)).slice(2)).toEqual([
      "The cards, the pattern and the sheet for heirs above use these dates too.",
      "Make a new backup from an existing one without typing its seed phrase. First read the old backup and confirm its phrase; then use the same Encode, card and backup-check options as a new backup.",
      "Off by default; it applies to one copy and Embroidery alike",
    ]);
    const alone = ["--coins", "bitcoin", "--features", "derive,mnemocode"];
    expect(recoveryNotes(page("multi-chain", alone)).slice(2, 4)).toEqual([
      "The pattern above uses these dates too.",
      "Make a new backup from an existing one without typing its seed phrase. First read the old backup and confirm its phrase; then use the same Encode and backup-check options as a new backup.",
    ]);
  });

  it("keeps the canonical recovery notes where every panel is built", () => {
    expect(recoveryNotes(page("multi-chain"))).toEqual([
      "Splits BIP39 entropy into Shamir shares in the Blockchain Commons SSKR format, separate from SLIP-39. Shares split the secret but do not encrypt it; to protect the passphrase too, use Seed Envelope with an SSKR permit.",
      "Protect the phrase first, for example by putting the container phrase of an MHFE backup here instead of the seed phrase.",
      "The split, the cards, the pattern and the sheet for heirs above use these dates too.",
      "Make a new backup from an existing one without typing its seed phrase. First read the old backup and confirm its phrase; then use the same Encode, share, card and backup-check options as a new backup.",
      "Off by default; it applies to one copy, shares and Embroidery alike",
    ]);
  });
});
