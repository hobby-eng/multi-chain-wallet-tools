// The documents state what the code does (AUD-036-DOC002): the Inspector's coins, the EVM networks,
// the Network Worker's operations, the MnemoCode version and record, MHFE's lack of a QR route, the
// support matrix, the table of derivation paths, and the Deriver's path guide and watch-only exports.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HELP_PATHS, helpSections } from "./help-document.mjs";
import { githubSlug } from "./markdown-anchors.mjs";
import { PSBT_INSPECTOR_COIN_IDS } from "./psbt-inspector-coins.mjs";
import { PublicActivityReport } from "../apps/activity-viewer/src/export-public.ts";
import { deriveDashMultisig } from "../packages/coin-protocols/src/coins/dash/multisig.ts";
import { DerivationInput } from "../packages/coin-protocols/src/coins/derivation-input.ts";
import { COIN_ADAPTERS, COIN_FAMILIES } from "../packages/coin-protocols/src/coins/registry.ts";
import { clearDerivationResult } from "../packages/crypto-core/src/secrets.ts";
import ACCOUNT_COINS from "../packages/public-data-providers/src/account-coins.json" with { type: "json" };
import EVM_NETWORKS from "../packages/public-data-providers/src/evm-networks.json" with { type: "json" };

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const allHelp = HELP_PATHS.map(read).join("\n\n");

/** The sections of all help files by their anchor. */
const helpByAnchor = () =>
  new Map(helpSections(allHelp).map((section) => [section.anchor, section]));

/** The coin section of each Deriver tab whose path leaves BIP44's layout, in the registry's order. */
const PATH_SECTIONS = {
  "dash-multisig-p2sh": "coin-dash-multisig-purpose48",
  "dash-legacy-mobile": "coin-dash-legacy-mobile",
  "dash-platform": "coin-dash-platform",
  "dash-identity": "coin-dash-identity",
  "dash-identity-funding": "coin-dash-identity-funding",
  "dash-dashpay": "coin-dash-dashpay",
  "dash-masternode": "coin-dash-masternode",
  "dash-shielded": "coin-dash-shielded",
  "zcash-shielded": "coin-zcash-shielded",
  solana: "coin-solana-phantom",
  "solana-ledger": "coin-solana-ledger",
  stellar: "coin-stellar",
  near: "coin-near",
  "near-ledger": "coin-near-ledger",
  hedera: "coin-hedera-ed25519",
  ton: "coin-ton-telegram",
  "ton-trust": "coin-ton-trust-wallet",
  "ton-ledger": "coin-ton-ledger",
};

describe("the documented capabilities", () => {
  // AUD-042-DOC004: the README called included_in the last column, and the token columns followed.
  it("describe the Viewer's public-activity columns as its export writes them, at no position", async () => {
    // A stablecoin batch, whose rows hold the token columns; the CSV and the workbook share them.
    const state = { coin: "usdc", asset: "USDC", decimals: 6, network: "mainnet", mode: "batch" };
    const header = PublicActivityReport.rows({ ...state, results: [] })[0];
    const csv = await (
      await PublicActivityReport.create({ ...state, results: [] }, "csv")
    ).blob.text();
    expect(csv.split(/\r?\n/u)[0]).toBe(header.map((name) => `"${name}"`).join(","));
    const guide = read("apps/activity-viewer/docs/EXPORT_SCHEMA.md");
    for (const column of [
      "nonce",
      "account_ids",
      "assets",
      "included_in",
      "token_network",
      "token_id",
      "deleted_account_ids",
    ]) {
      expect(header).toContain(column);
      expect(guide).toContain(`\`${column}\``);
    }
    expect(guide).not.toMatch(/\blast column\b/u);
  });

  it("list the Inspector's coins in BUILD_MODULES", () => {
    const section = read("docs/BUILD_MODULES.md").split("## PSBT Inspector")[1] ?? "";
    const line = section.split("\n").find((text) => text.startsWith("Coins:")) ?? "";
    expect([...line.matchAll(/`([a-z-]+)`/gu)].map(([, id]) => id)).toEqual([
      ...PSBT_INSPECTOR_COIN_IDS,
    ]);
  });

  it("name no EVM network the table leaves out", () => {
    expect(Object.keys(EVM_NETWORKS)).not.toContain("hyperevm");
    for (const path of [
      "apps/key-derivation/README.md",
      "apps/key-derivation/docs/GUIDE.md",
      "README.md",
    ])
      expect(read(path)).not.toMatch(/HyperEVM/u);
  });

  it("count the Network Worker's operations", () => {
    const protocol = readdirSync(new URL("../packages/network-boundary/src/", import.meta.url))
      .filter((file) => file.endsWith(".ts"))
      .map((file) => read(`packages/network-boundary/src/${file}`))
      .join("\n");
    const operations = new Set(
      [...protocol.matchAll(/operation: "([a-z][a-z0-9.-]*)"/gu)].map(([, name]) => name),
    );
    const notes = read("docs/releases/v0.2.0.md").replaceAll(/\s+/gu, " ");
    expect(notes).toContain(`(${operations.size} operations in all)`);
  });

  it("give the Dash edition's README the vendored MnemoCode version and MHFE's routes", () => {
    const version = /\*\*MnemoCode (\d+\.\d+\.\d+)\*\*/u.exec(read("README.md"))?.[1];
    const dash = read("docs/distributions/dash-community/README.md");
    expect(dash).toContain(`**MnemoCode ${version}**`);
    expect(dash).toContain("MNC1, or MNC2 with repair words");
    expect(dash).not.toMatch(/QR transfer, cancellation/u);
  });

  // The README's overview named three coins, and its derivation table Bitcoin, Dash and Ethereum alone.
  it("name every coin in the support matrix and every path of the Deriver in the table of paths", () => {
    // Each coin has one header spanning all its wallet variants.
    const paths = read("docs/DERIVATION_PATHS.md");
    const groups = new Map();
    for (const [, body] of paths.matchAll(/<tbody>(.*?)<\/tbody>/gsu)) {
      const header = /rowspan="(\d+)"><a href="HELP\.md#[^"]+">([^<]+)<\/a>/u.exec(body);
      expect(header, body).toBeTruthy();
      const [, span, coin] = header;
      expect(body.match(/<tr>/gu)).toHaveLength(Number(span));
      expect(groups.has(coin)).toBe(false);
      groups.set(coin, body.replaceAll(/account|branch|role|index/gu, "0"));
    }
    const coins = COIN_ADAPTERS.filter(({ token }) => token === undefined);
    const missing = coins.filter(({ group, pathPreview }) => {
      const [path] = pathPreview({
        network: "mainnet",
        account: 0,
        branch: 0,
        start: 0,
        count: 1,
      }).split(" · ");
      // A type of several keys a row, or of none, has its path in words; its coin must be there.
      const table = groups.get(group);
      if (!table) return true;
      return /^m(?:\/\d+'?)+$/u.test(path) && !table.includes("<code>" + path + "</code>");
    });
    expect(missing.map(({ id }) => id)).toEqual([]);
    const heading = "## Supported coins and networks\n";
    const overview = read("README.md").split(heading)[1]?.split(/\n#+ /u)[0] ?? "";
    const names = [
      ...COIN_FAMILIES.map(({ label }) => label),
      ...Object.values(ACCOUNT_COINS).map(({ label }) => label),
      ...Object.values(EVM_NETWORKS).map(({ label }) => label),
    ];
    // The Deriver's "BNB Smart Chain" is the connected tools' "BNB Chain".
    expect(names.filter((name) => name !== "BNB Chain" && !overview.includes(name))).toEqual([]);
  });

  // AUD-043-DOC002: the guide put every index at the third level and later called it the last
  // level, and it compared start plus number with an inclusive maximum.
  it("link every tab whose path leaves BIP44's layout from the Deriver's path guide", () => {
    const help = helpByAnchor();
    const text = (anchor) => help.get(anchor)?.text.replaceAll(/\s+/gu, " ") ?? "";
    const guide = ["deriver-account", "deriver-branch", "deriver-start-index"].map(text).join("\n");
    const coins = COIN_ADAPTERS.filter(({ token }) => token === undefined);
    // BIP44's layout: account 3 at the third level, then a branch and index 7, both normal.
    const bip44 = /^m\/\d+'\/\d+'\/3'\/\d\/7$/u;
    const leaving = coins.filter(
      (adapter) =>
        adapter.rangeControl === false ||
        !bip44.test(
          adapter.pathPreview({
            network: "mainnet",
            account: 3,
            branch: adapter.defaults.branch,
            start: 7,
            count: 1,
          }),
        ),
    );
    expect(leaving.map(({ id }) => id)).toEqual(Object.keys(PATH_SECTIONS));
    for (const [id, anchor] of Object.entries(PATH_SECTIONS))
      expect(guide, id).toContain(
        `(../../../docs/HELP.md#${githubSlug(help.get(anchor)?.heading ?? anchor)})`,
      );
    // Change against an Address branch or a Role: the guide names the coins of every branch level.
    for (const { id, group } of coins.filter(
      ({ addressBranches, branchControl }) =>
        addressBranches !== undefined || branchControl !== undefined,
    ))
      expect(text("deriver-branch"), id).toContain(group);
    // The last index derived and each highest index there is, as the form admits them.
    const range = text("deriver-start-index");
    expect(range).toContain("start + number − 1");
    const highest = coins
      .filter(({ rangeControl }) => rangeControl !== false)
      .map((adapter) => DerivationInput.limits(adapter).start);
    for (const max of new Set(highest)) expect(range).toContain(max.toLocaleString("en-US"));
  });

  // AUD-043-DOC003: the help gave Bitcoin, legacy mobile and the Dash multisig tabs a checksummed
  // branch descriptor in a Watch-only export panel, which no result showed and which is now gone.
  // AUD-044-DOC002: Encode has one button for codes, shares and a pattern alike.
  it("name MnemoCode Encode's one button, for a cross-stitch pattern and its split too", () => {
    const page = read("apps/key-derivation/src/index.html");
    const button = /<button\s+id="mnemocode-create-backup"[^>]*>\s*([^<]+?)\s*<\/button>/u.exec(
      page,
    );
    expect(button?.[1]).toBe("Encode");
    const pattern = helpByAnchor().get("deriver-mnemocode-stitch")?.text ?? "";
    expect(pattern).toContain(`**${button?.[1]}** makes`);
    expect(pattern).toContain("chosen in **Shamir shares** makes one pattern per share");
    const documents = [
      ...HELP_PATHS,
      "apps/key-derivation/README.md",
      "README.md",
      "apps/key-derivation/docs/GUIDE.md",
    ].map(read);
    // Codex32's section has a "Create records" button of its own.
    for (const text of [page, ...documents])
      expect(text).not.toMatch(/Make pattern|Create record\b/u);
  });

  // AUD-044-DOC003: only an export that holds a private value waits for Show private keys.
  it("say which selected-row exports need the private keys shown", () => {
    const guide = read("apps/key-derivation/docs/GUIDE.md");
    const paragraph = guide.split("\n\n").find((text) => text.includes("Copy addresses"));
    expect(paragraph).toContain(
      "**Copy addresses** and **Copy public keys** work while they stay hidden",
    );
    expect(paragraph).toMatch(
      /Only an export that holds a private value needs \*\*Show private keys\*\*/u,
    );
    expect(guide).not.toContain("Selected-row exports require sensitive values to be shown");
    expect(helpByAnchor().get("deriver-export")?.text).toContain(
      "private values need private keys shown",
    );
  });

  it("name the Deriver's watch-only exports as the page shows them", () => {
    const help = helpByAnchor();
    const guide = read("apps/key-derivation/docs/GUIDE.md");
    // The Account export button and its dialog's formats and commands, as the template writes them.
    const page = read("apps/key-derivation/src/index.html");
    const start = page.indexOf('<div id="account-descriptor-export"');
    const dialog = page.slice(start, page.indexOf("</dialog>", start));
    const names = [...dialog.matchAll(/<(button|option)\b[^>]*>([^<]+)<\/\1>/gu)]
      .map(([, , name]) => name.trim().replaceAll(/\s+/gu, " "))
      .filter((name) => name !== "Close");
    expect(names).toContain("Raw descriptors · Scanner / other wallets");
    for (const name of names) expect(help.get("deriver-account-export")?.text).toContain(name);
    // The multisig tabs' export is a field of the account card, named as the card names it.
    // Synthetic seed bytes: only the field's label is read.
    const seed = new Uint8Array(64).fill(1);
    const cosigner = deriveDashMultisig({
      seed,
      network: "mainnet",
      account: 0,
      branch: 0,
      start: 0,
      count: 1,
    });
    try {
      const field = cosigner.basicSummary.find(({ key }) => key === cosigner.watchOnly?.fieldKey);
      expect(help.get("deriver-account-summary")?.text).toContain(field?.label);
      expect(guide).toContain(field?.label);
    } finally {
      clearDerivationResult(cosigner);
      seed.fill(0);
    }
    // The removed panel and the branch exports only it showed stay out of the documents.
    expect(help.has("deriver-watch-only-export")).toBe(false);
    for (const label of [
      "Copy Bitcoin watch-only descriptor",
      "Copy public scan key",
      "Copy multisig cosigner xpub",
    ])
      for (const text of [allHelp, guide, read("apps/key-derivation/README.md")])
        expect(text).not.toContain(label);
  });
});
