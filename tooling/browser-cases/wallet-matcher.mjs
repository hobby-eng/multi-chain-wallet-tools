import assert from "node:assert/strict";

const ABOUT = `${"abandon ".repeat(11)}about`;
const WALK = "test walk nut penalty hip pave soap entry language right filter choice";
/**
 * Cardano's addresses and the paths the Matcher must find them at: cardano-serialization-lib's base,
 * enterprise and reward addresses of "test walk nut …" (Emurgo/cardano-serialization-lib @6b42538
 * rust/src/tests/address.rs, bip32_12_*), and own values of test/oracles/cardano_oracle.py for
 * "abandon … about": Icarus's change address 1/0 and Ledger's receive address 0/5.
 */
const CARDANO = [
  [
    "addr1qx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3jcu5d8ps7zex2k2xt3uqxgjqnnj83ws8lhrn648jjxtwqfjkjv7",
    "m/1852'/1815'/0'/0/0",
  ],
  ["addr1vx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzers66hrl8", "m/1852'/1815'/0'/0/0"],
  ["stake1uyevw2xnsc0pvn9t9r9c7qryfqfeerchgrlm3ea2nefr9hqxdekzz", "m/1852'/1815'/0'/2/0"],
  [
    "addr1qykhadtnvjpkxh76xgr0mu4huc9tg800x2sxsqemn9uz8jh927ysx5sftuw0dlft05dz3c7revpf7jx0xnlcjz3g69mq28kufu",
    "m/1852'/1815'/0'/1/0",
  ],
  [
    "addr1q8muu868678ae33qfj2ccu6fu4t0492eewtujzq09kyrwwgayfawlf9hwv2fzuygt2km5v92kvf8e3s3mk7ynxw77cwq5kt7sh",
    "m/1852'/1815'/0'/0/5",
  ],
];
/** CIP-19's enterprise address of a script (cardano-foundation/CIPs @7720fed CIP-0019/README.md). */
const SCRIPT_ADDRESS = "addr1w8phkx6acpnf78fuvxn0mkew3l0fd058hzquvz7w36x4gtcyjy7wx";
/**
 * Zcash's addresses and the rows the Matcher must find each receiver at: the unified address that
 * zcash-android-wallet-sdk @1aaf2c4 TransparentTest.kt asserts for its PHRASE (P2PKH, Sapling and
 * Orchard receivers, all at j = 1), and own values of test/oracles/zcash_sapling_oracle.py for
 * "abandon … about": the unified address of Sapling and P2PKH receivers at j = 0 and the zs1
 * address at j = 3, past a range of two indexes, which only the account's keys find. The unified
 * address of an Orchard receiver alone is account 9's at j = 0 in zcash/zcash-test-vectors @78321be
 * unified_address.json, which "abandon … about" does not own. test/oracles/zcash_unified_oracle.py
 * builds the rest from the Android receivers: its Orchard receiver alone, one whose transmission
 * key is 0xff…, and a crafted address that adds "abandon … about"'s t1 receiver to them.
 */
const ZCASH_ANDROID_PHRASE =
  "deputy visa gentle among clean scout farm drive comfort patch skin salt ranch cool ramp warrior drink narrow normal lunch behind salt deal person";
const ZCASH_ANDROID_UA =
  "u1t23erzgkn7c6c2jn66rspl4m45lg8rn3f7mn7le4yxk7693wr7sgx472jn95s00x8kx3hct5ej4tf76k59dfhsd809t7mzt9ldzw8f5083fw4xqvxfshl9u7ed2wyv6ypmzny0px0nvszslr5kr7fgk2zgfnlycddzqak4adsqjdzp76y7fl0k4ygamjr43t6rpxsf6xql8g20rdk0h";
const ZCASH_ABOUT_UA =
  "u1jl6ww3ud2f6dsu5ekr5cf2myfputgz0s3tqt8ur8zesq3fs6vudh9xyne8p8yha2cd56kzlnrjunc822ue97shduwcnnhyfdlmnh2dzp7jnd0u70tedenafz036flat3jfc273rdj32";
const ZCASH_ABOUT_ZS3 =
  "zs1c2wlrsejawrdxcmz4sn84ms5myyhs59ez9dpjfjh5rf674hkpwfqgj8qy95q6euj6p82w33psvr";
/** Each line's known target as the results name it, and the path it is found at. */
const ZCASH = [
  [`#1 · ${ZCASH_ABOUT_UA} · its Sapling receiver`, "m/32'/133'/0' · diversifier index 0"],
  [`#1 · ${ZCASH_ABOUT_UA} · its transparent receiver`, "m/44'/133'/0'/0/0"],
  [`#2 · ${ZCASH_ANDROID_UA} · its Orchard receiver`, "m/32'/133'/0' · diversifier index 1"],
  [`#2 · ${ZCASH_ANDROID_UA} · its Sapling receiver`, "m/32'/133'/0' · diversifier index 1"],
  [`#2 · ${ZCASH_ANDROID_UA} · its transparent receiver`, "m/44'/133'/0'/0/1"],
  [`#3 · ${ZCASH_ABOUT_ZS3}`, "m/32'/133'/0' · diversifier index 3"],
];
const ZCASH_ANDROID_ORCHARD =
  "u183wc6cmkakk03cden5ja9f8wyypkm8dxlxn0vf2e7lhwm3a0d0c3tjk35wmtzhqymnm2r8g8sw2da2c7u8fr6r3cfyewf6g0hgq7lsvy";
const ZCASH_INVALID_ORCHARD =
  "u12lkcv7p3vnc0g7g8e3sg47y74dmp5yyg45g4d3c0d07q593mrtlnagxw0gmvvehql2jq6qz86ulj3a74el2fvy6yh7s9u5td65g9lrpx";
const ZCASH_CRAFTED =
  "u1ajz3y6mp7v532rzysh8xzwj4l5exp4c0z6z60dx33kjppka9guj4ux4zsvc5xmq8l7zxx07sgq8thkzfqja25en2xfl6lnduwx8ww7v842ap809cy22ht5ukmn982r8g5mh8epnr3phxdw2tp7dr4s5sqfaf3k2dxtr7mnse7gmmw3quv8fph7te9cnvjcttfsj4xqt50u0kjlk4hhq";
const ZCASH_ORCHARD_ONLY =
  "u1ddnjsdcpm36r6aq79n3s68shjweksnmwtdltrh046s8m6xcws9ygyawalxx8n6hg6vegk0wh8zjnafxgh6msppjsljvyt0ynece3lvm0";
/** Dash Core's first address of "abandon … about", the startup vector of Dash's derivation. */
const DASH_ADDRESS = "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5";
/** As many phrases as the Matcher's list takes, 100: the two public phrases above in turn. */
const MANY_PHRASES = Array.from({ length: 50 }, () => `${WALK}\n${ABOUT}`).join("\n");

/**
 * Runs the Matcher with these fields and answers its final status line; `coin` is chosen when the
 * edition has several (Dash Community's one coin needs no choice).
 */
async function search(page, { phrases, targets, coin, change = false, count = "6" }) {
  await page.locator("#matcher-seeds").fill(phrases);
  await page.locator("#matcher-addresses").fill(targets);
  if (coin !== undefined) await page.locator("#matcher-coin").selectOption(coin);
  await page.locator("#matcher-search-change").setChecked(change);
  await page.locator("#matcher-index-count").fill(count);
  await page.locator("#run-wallet-matcher").click();
  await page.waitForFunction(() => {
    const status = document.querySelector("#wallet-matcher-status")?.textContent ?? "";
    return status !== "" && !/^(?:Validating|Checking|Preparing|Scanning)/u.test(status);
  });
  return page.locator("#wallet-matcher-status").innerText();
}

/**
 * Starts a search of 100 phrases and cancels it while their seeds are made: the status line shows
 * how many phrases are prepared before all are, Cancel answers, and its line stays. Answers every
 * status line the run showed.
 */
async function cancelWhilePreparing(page, { target, coin }) {
  await page.locator("#matcher-seeds").fill(MANY_PHRASES);
  await page.locator("#matcher-addresses").fill(target);
  if (coin !== undefined) await page.locator("#matcher-coin").selectOption(coin);
  await page.locator("#matcher-index-count").fill("1");
  await page.evaluate(() => {
    const status = document.querySelector("#wallet-matcher-status");
    const lines = [];
    globalThis.matcherStatusLines = lines;
    new MutationObserver(() => lines.push(status.textContent)).observe(status, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
  await page.locator("#run-wallet-matcher").click();
  const prepared = await page.waitForFunction(
    () =>
      /^Preparing (\d+)\/100 seed phrases…$/u.exec(
        document.querySelector("#wallet-matcher-status")?.textContent ?? "",
      )?.[1],
  );
  assert.ok(Number(await prepared.jsonValue()) < 100, "progress shows before every seed is made");
  await page.locator("#cancel-wallet-matcher").click();
  await page.waitForFunction(
    () => document.querySelector("#wallet-matcher-status")?.textContent === "Search cancelled.",
  );
  // The stopped run publishes nothing later, and the search can start again.
  await page.waitForTimeout(1_000);
  assert.equal(await page.locator("#wallet-matcher-status").innerText(), "Search cancelled.");
  assert.equal(await page.locator("#run-wallet-matcher").isEnabled(), true);
  return page.evaluate(() => globalThis.matcherStatusLines);
}

/** A row of the results table, as its cells' text joined by tabs. */
async function resultRows(page) {
  return page
    .locator("#wallet-matcher-results tbody tr")
    .evaluateAll((rows) =>
      rows.map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent).join("\t")),
    );
}

/**
 * Zcash's receivers, each searched on its own: two unified addresses and a zs1 address give six
 * findings, Orchard and Sapling receivers by the account's keys (one past a range of two indexes)
 * and transparent ones in the range; the private keys of a finding (its account's, which a row has
 * not); the Android Orchard receiver alone found at j = 1; a crafted address's transparent receiver
 * named as not found; an Orchard receiver that is no Orchard address refused in the worker's
 * checks; and the vectors' Orchard-only address searched and not found in "abandon … about".
 */
async function zcashSearch(page) {
  assert.equal(
    await search(page, {
      phrases: `${ABOUT}\n${ZCASH_ANDROID_PHRASE}`,
      targets: [ZCASH_ABOUT_UA, ZCASH_ANDROID_UA, ZCASH_ABOUT_ZS3].join("\n"),
      coin: "zcash",
      count: "2",
    }),
    "6 matches found.",
  );
  const rows = await resultRows(page);
  assert.equal(rows.length, ZCASH.length, rows.join(" | "));
  for (const [target, path] of ZCASH)
    assert.ok(
      rows.some((row) => row.includes(`\t${target}\t`) && row.endsWith(`\t${path}`)),
      `${target} at ${path}`,
    );
  const results = page.locator("#wallet-matcher-results");
  await results.getByRole("button", { name: "Show private keys" }).click();
  await results.getByRole("button", { name: "Hide private keys" }).waitFor();
  const revealed = await results.innerText();
  assert.match(revealed, /uview1[02-9ac-hj-np-z]{504}/u);
  // Simple mode shows a row's main keys only; the Sapling spending key is one of Advanced's fields.
  assert.doesNotMatch(revealed, /Sapling extended spending key/u);
  await page.locator('[data-result-mode="advanced"]:visible').first().click();
  assert.match(
    await results.innerText(),
    /Sapling extended spending key[^\n]*\n?\s*secret-extended-key-main1/u,
  );
  await page.locator('[data-result-mode="basic"]:visible').first().click();
  await results.getByRole("button", { name: "Hide private keys" }).click();
  assert.equal(
    await search(page, {
      phrases: ZCASH_ANDROID_PHRASE,
      targets: ZCASH_ANDROID_ORCHARD,
      coin: "zcash",
    }),
    "1 match found.",
  );
  assert.ok((await resultRows(page))[0]?.endsWith("\tm/32'/133'/0' · diversifier index 1"));
  assert.equal(
    await search(page, { phrases: ZCASH_ANDROID_PHRASE, targets: ZCASH_CRAFTED, coin: "zcash" }),
    "2 matches found.",
  );
  assert.equal(
    await page.locator("#wallet-matcher-results .matcher-unmatched-receivers").innerText(),
    "Address 1: its transparent receiver was not found in the searched accounts and index range.",
  );
  assert.equal(
    await search(page, { phrases: ABOUT, targets: ZCASH_INVALID_ORCHARD, coin: "zcash" }),
    "Address 1: its Orchard receiver is not an Orchard address: its transmission key is no Pallas point other than the identity.",
  );
  assert.equal(
    await search(page, { phrases: ABOUT, targets: ZCASH_ORCHARD_ONLY, coin: "zcash" }),
    "0 matches found.",
  );
  assert.equal(
    await page.locator("#wallet-matcher-results").innerText(),
    "No supplied address was found in the selected account and index ranges.",
  );
}

/**
 * The reveal button names the seed phrases, and the addresses' label names a Dash Identity's
 * HASH160 only while Dash is the coin.
 */
async function labels(page, multiChain) {
  assert.equal(
    (await page.locator("#toggle-matcher-secrets").innerText()).trim(),
    "Show seed phrases",
  );
  const dashIdentity = page.locator("#matcher-dash-identity-label");
  if (!multiChain) {
    assert.equal(await dashIdentity.isVisible(), true, "Dash is the only coin");
    return;
  }
  for (const [coin, shown] of [
    ["bitcoin", false],
    ["dash", true],
    ["bitcoin", false],
  ]) {
    await page.locator("#matcher-coin").selectOption(coin);
    assert.equal(await dashIdentity.isVisible(), shown, `the label under ${coin}`);
  }
}

/** The Wallet Matcher searches each coin of its edition: Cardano's three variants in Multi-Chain. */
export class WalletMatcherCase {
  static async run(page, multiChain) {
    await page.locator("#crypto-self-test-status.passed").waitFor();
    await page.locator("#recovery-backup-mode").click();
    await page.locator("#wallet-matcher-panel").waitFor({ state: "visible" });
    await labels(page, multiChain);
    if (!multiChain) {
      assert.equal(await page.locator("#matcher-coin").isDisabled(), true, "Dash is the only coin");
      assert.equal(await page.locator("#matcher-coin").evaluate((field) => field.value), "dash");
      assert.equal(
        await search(page, { phrases: ABOUT, targets: DASH_ADDRESS, count: "1" }),
        "1 match found.",
      );
      assert.match(
        await page.locator("#wallet-matcher-results").innerText(),
        /m\/44'\/5'\/0'\/0\/0/u,
      );
      // Dash Community holds no Cardano and no Zcash: their addresses are none of its coins'.
      for (const target of [CARDANO[1][0], ZCASH_ANDROID_UA, ZCASH_ABOUT_ZS3])
        assert.equal(
          await search(page, { phrases: ABOUT, targets: target, count: "1" }),
          "Address 1 is not recognized for the selected network.",
        );
      await cancelWhilePreparing(page, { target: DASH_ADDRESS });
      return "Dash Community's Matcher finds Dash Core's first address, recognizes no Cardano or Zcash address, and shows the seeds' progress of 100 phrases until Cancel";
    }
    // Below 24 words Icarus-Trezor's keys are Icarus's: each Icarus address is found twice.
    assert.equal(
      await search(page, {
        phrases: `${WALK}\n${ABOUT}`,
        targets: CARDANO.map(([address]) => address).join("\n"),
        coin: "cardano",
        change: true,
      }),
      "9 matches found.",
    );
    const results = await page.locator("#wallet-matcher-results").innerText();
    for (const [address, path] of CARDANO) {
      assert.ok(results.includes(address), address);
      assert.ok(results.includes(path), path);
    }
    // Without change addresses, role 1 is not searched.
    assert.equal(
      await search(page, { phrases: ABOUT, targets: CARDANO[3][0], coin: "cardano" }),
      "0 matches found.",
    );
    assert.equal(
      await search(page, {
        phrases: ABOUT,
        targets: `${CARDANO[4][0]}\n${SCRIPT_ADDRESS}`,
        coin: "cardano",
      }),
      "Address 2: a Cardano address of a script or a pointer, which no key of a recovery phrase derives.",
    );
    await zcashSearch(page);
    // Cardano's seeds of a phrase are two CIP-3 roots (4096 rounds each) and BIP39's: 100 phrases
    // take seconds, so Cancel lands while they are made, before any structure is searched.
    const lines = await cancelWhilePreparing(page, {
      target: CARDANO[1][0],
      coin: "cardano",
    });
    assert.ok(!lines.some((line) => line.startsWith("Scanning")), lines.join(" | "));
    return "The Matcher finds each receiver of Zcash's unified addresses on its own (Orchard and Sapling by the account's keys, transparent in the range), names a receiver not found, refuses an Orchard receiver that is no point, finds Cardano's published and oracle addresses under Icarus, Icarus-Trezor and Ledger on roles 0, 1 (with change addresses) and 2, names the line of a script address, and shows the seeds' progress of 100 phrases until Cancel stops it";
  }
}
