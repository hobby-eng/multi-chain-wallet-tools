import assert from "node:assert/strict";

const ABANDON_ABOUT =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

/**
 * Own values (CORE-27) of test/oracles/zcash_sapling_oracle.py, which first reproduces the published
 * Sapling and ZIP-316 vectors of zcash/zcash-test-vectors and the Swift and Android SDKs' values:
 * "abandon … about", account 0, diversifier indexes 0 to 3, where index 2 has no Sapling receiver
 * (packages/coin-protocols/tests/zcash-shielded.test.ts holds the same values). No published
 * Orchard value of this phrase exists: its Orchard forms are checked by their shape here, and the
 * Orchard keys by the published vectors in the unit tests and the self-tests.
 */
const ROWS = [
  {
    j: 0,
    saplingAddress:
      "zs188wzupg00tqs3y5reyjc758c6vhl8qm2kg4k43mcp533ytrdkwpy8xjdk3zqtek0ng0cv7f0nta",
    // The Transparent tab's address #0 of the same phrase.
    transparentReceiver: "t1XVXWCvpMgBvUaed4XDqWtgQgJSu1Ghz7F",
  },
  {
    j: 1,
    saplingAddress:
      "zs18mf5cfxk86548936crvphcfsfemgq20j67sgdgn9wu465hgwy8n3jmavx55pmezxkutrj98kjqf",
  },
  { j: 2 },
  {
    j: 3,
    saplingAddress:
      "zs1c2wlrsejawrdxcmz4sn84ms5myyhs59ez9dpjfjh5rf674hkpwfqgj8qy95q6euj6p82w33psvr",
  },
];

/** The same oracle's Sapling keys of that phrase, hidden until shown. */
const SAPLING_KEYS = {
  saplingFullViewingKey:
    "zxviews1q00pkhghqqqqpqpjr7aphsx37860r2y85wfgq66meql6jw69ls69aztxjhq8cmnjd5k8kq2gx555yanx7mv0hsgyw8nn4dmsl44afssw5whnkfqxrgcs343rpv59a97w4320fa3m6jderp4y8rhywd3edkvqetmt9wtde7yx0se3lftqty8gvymk3097nzt4mdy34ftxea0yfwg84tgmyjckvpngs4zkwfleqwvd9n870zkjgt5d5s4uxyqcwsh8t298lgl5vf95g9qw2wx7h",
  saplingSpendingKey:
    "secret-extended-key-main1q00pkhghqqqqpqpjr7aphsx37860r2y85wfgq66meql6jw69ls69aztxjhq8cmnjdhc9v7jnk3utf4g66ddp6cll6fw0vqthr9vnczdjqkxyelkjxgtq2a5g5w6ngqj4rnewvnf3ehh7fzftv4jpkgzrtv4jqjej6zdge4gr0se3lftqty8gvymk3097nzt4mdy34ftxea0yfwg84tgmyjckvpngs4zkwfleqwvd9n870zkjgt5d5s4uxyqcwsh8t298lgl5vf95g9qdtz6vv",
};
/** The unified viewing keys, by their prefix and the length of three items (P2PKH, Sapling, Orchard). */
const UNIFIED_KEYS = {
  unifiedFullViewingKey: /^uview1[02-9ac-hj-np-z]{504}$/u,
  unifiedIncomingViewingKey: /^uivk1[02-9ac-hj-np-z]{350}$/u,
};

/**
 * zcash-android-wallet-sdk's PHRASE (@1aaf2c4 sdk-lib/src/androidTest/java/cash/z/ecc/android/sdk/
 * jni/TransparentTest.kt L49-51), the unified address it asserts at j = 1 (L59) and the zAddr it
 * declares (L58). Its index 0 has no Sapling receiver. The Orchard and Sapling form and the
 * Orchard-only form of that j are test/oracles/zcash_unified_oracle.py's re-encodings of the
 * asserted address's receivers.
 */
const ANDROID_PHRASE =
  "deputy visa gentle among clean scout farm drive comfort patch skin salt ranch cool ramp warrior drink narrow normal lunch behind salt deal person";
const ANDROID = {
  unifiedTransparentAddress:
    "u1t23erzgkn7c6c2jn66rspl4m45lg8rn3f7mn7le4yxk7693wr7sgx472jn95s00x8kx3hct5ej4tf76k59dfhsd809t7mzt9ldzw8f5083fw4xqvxfshl9u7ed2wyv6ypmzny0px0nvszslr5kr7fgk2zgfnlycddzqak4adsqjdzp76y7fl0k4ygamjr43t6rpxsf6xql8g20rdk0h",
  address:
    "u1yke0dd4pvuttkw6j5247xc3mgmyg2vggtlr04tjmc5gq90qluyknef58xhfg28wh83qz23l3fc6hdm7tunn8lcfcjnqq989zry3x09trxf5d5f0k3chgw7lzyqm8ctjancgfemzd8fg27jg6u79uylt9xmyx5pn4g9g0vxs7jc3u39ze",
  orchardAddress:
    "u183wc6cmkakk03cden5ja9f8wyypkm8dxlxn0vf2e7lhwm3a0d0c3tjk35wmtzhqymnm2r8g8sw2da2c7u8fr6r3cfyewf6g0hgq7lsvy",
  saplingAddress: "zs1yc4sgtfwwzz6xfsy2xsradzr6m4aypgxhfw2vcn3hatrh5ryqsr08sgpemlg39vdh9kfupx20py",
};

/** A unified address of `characters` Bech32m characters after u1. */
const unified = (characters) => new RegExp(`^u1[02-9ac-hj-np-z]{${characters}}$`, "u");
/** The three forms of a row: Orchard and Sapling (178), Orchard alone (106), with transparent (213). */
const FORM = Object.freeze({ both: unified(176), orchard: unified(104), all: unified(211) });

/** The notices of the tab, each by one exact sentence as the coin module words it. */
const NOTICES = [
  "Each receiver of a wallet's unified address is the receiver of a row at its own index.",
  "About half of the indexes have no Sapling receiver.",
  "Since the NU6.3 upgrade (Ironwood, July 2026), payments to an Orchard receiver go to the Ironwood pool: there is no separate Ironwood address.",
  "No Orchard spending key is shown; the phrase restores it.",
  "ZIP-32 asks for a seed of at least 256 bits of entropy, as a 24-word phrase has; a phrase of fewer words derives these keys too, below that strength.",
];

/** The shown values of the fields `key` in `scope`, in the page's order. */
const values = (page, scope, key) =>
  page
    .locator(`${scope} [data-copy-field="${key}"]`)
    .evaluateAll((buttons) =>
      buttons.map(
        (button) =>
          button.parentElement.querySelector(".value")?.textContent ??
          button.closest(".row")?.querySelector(".value")?.textContent,
      ),
    );

/** Derives the chosen tab and waits for its `count` rows, among them the Sapling address `expected`. */
async function derive(page, count, expected) {
  await page.locator("#derive-button").click();
  await page.waitForFunction(
    ({ count, address }) =>
      document.querySelectorAll("#address-list tbody tr").length === count &&
      [...document.querySelectorAll('#address-list [data-copy-field="saplingAddress"]')].some(
        (button) => button.parentElement?.querySelector(".value")?.textContent === address,
      ),
    { count, address: expected },
  );
}

/** The Basic table's header and its rows' address cells, "—" where a row has no such form. */
async function basicTable(page) {
  return page.locator("#address-list table").evaluate((table) => ({
    headers: [...table.querySelectorAll("th")].map((cell) => cell.textContent),
    rows: [...table.querySelectorAll("tbody tr")].map((row) =>
      [...row.querySelectorAll(":scope > td")]
        .slice(2)
        .map(
          (cell) =>
            cell.querySelector(".value")?.textContent ??
            cell.querySelector(".table-empty")?.textContent,
        ),
    ),
  }));
}

/** The payload of the QR code of the first row's Orchard and Sapling address: a ZIP-321 zcash: URI. */
async function firstQrPayload(page) {
  const cell = page
    .locator('#address-list [data-copy-field="address"]')
    .first()
    .locator("xpath=..");
  await cell.locator(".qr-trigger").click();
  const payload = await cell.locator(".payment-qr-payload").innerText();
  await cell.locator(".qr-trigger").click();
  return payload;
}

/** The summary's keys `keys`: hidden and not copyable until shown, then the oracle's texts or forms. */
async function checkHiddenKeys(page, keys) {
  for (const key of keys) {
    // A viewing key's label says why it is hidden.
    const why = await page
      .locator(`#summary [data-copy-field="${key}"]`)
      .evaluate((button) => button.closest(".row")?.querySelector(".row-label")?.title ?? "");
    if (key !== "saplingSpendingKey")
      assert.match(why, /so it is hidden like the spending key/u, key);
    const [hidden] = await values(page, "#summary", key);
    assert.equal(typeof hidden, "string", key);
    assert.doesNotMatch(hidden, /uview1|uivk1|zxviews1|secret-extended-key-main1/u, key);
    assert.equal(await page.locator(`#summary [data-copy-field="${key}"]`).isDisabled(), true, key);
  }
  await page.locator("#toggle-result-secrets").click();
  for (const key of keys) {
    const [shown] = await values(page, "#summary", key);
    if (key in SAPLING_KEYS) assert.equal(shown, SAPLING_KEYS[key], key);
    else assert.match(shown ?? "", UNIFIED_KEYS[key], key);
  }
  await page.locator("#toggle-result-secrets").click();
  assert.doesNotMatch(
    await page.locator("#summary").innerText(),
    /uview1|uivk1|zxviews1|secret-extended-key-main1/u,
  );
}

/** Zcash's shielded tab in the Multi-Chain Deriver, and nowhere in Dash Community's. */
export class ZcashShieldedCase {
  /**
   * The shielded tab derives the rows of "abandon … about" (index 2 with its Orchard-only form
   * alone) in Basic and Advanced mode with its notices, a zcash: QR and hidden account keys, and the
   * Android SDK's asserted address at index 1 of its phrase, whose index 0 is Orchard only.
   */
  static async run(page) {
    await page.locator("#crypto-self-test-status.passed").waitFor();
    assert.equal(await page.locator('#coin option[value="zcash"]').textContent(), "Zcash");
    await page.locator("#mnemonic").fill(ABANDON_ABOUT);
    await page.locator("#coin").selectOption("zcash");
    assert.deepEqual(
      await page
        .locator("#protocol-tabs [data-adapter-id]")
        .evaluateAll((tabs) => tabs.map((tab) => [tab.dataset.adapterId, tab.textContent.trim()])),
      [
        ["zcash", "Transparent · BIP44"],
        ["zcash-shielded", "Shielded Orchard and Sapling · ZIP-32"],
      ],
    );
    assert.match(
      await page.content(),
      /Shielded Orchard and Sapling ZIP-32 gives a row for each diversifier index j/u,
    );
    await page.locator('#protocol-tabs [data-adapter-id="zcash-shielded"]').click();
    // The tab sets its own default count; the case then asks for four indexes.
    await page.locator("#count").fill("4");
    assert.equal(await page.locator("#start-label").innerText(), "First diversifier index");
    assert.equal(await page.locator("#count-label").innerText(), "Number of indexes");
    await derive(page, 4, ROWS[3].saplingAddress);
    assert.equal(
      await page.locator("#path-preview").innerText(),
      "m/32'/133'/0' · diversifier index 0…3",
    );
    const table = await basicTable(page);
    assert.deepEqual(table.headers, [
      "Use",
      "Path",
      "Unified address (Orchard and Sapling)",
      "Unified address (Orchard only)",
      "Sapling address",
    ]);
    ROWS.forEach((row, at) => {
      const [both, orchard, sapling] = table.rows[at] ?? [];
      assert.match(orchard ?? "", FORM.orchard, `row ${at}`);
      if (row.saplingAddress === undefined) assert.deepEqual([both, sapling], ["—", "—"]);
      else {
        assert.match(both ?? "", FORM.both, `row ${at}`);
        assert.equal(sapling, row.saplingAddress);
      }
    });
    const notices = await page.locator("#result-notices").innerText();
    for (const notice of NOTICES) assert.ok(notices.includes(notice), notice);
    assert.equal(await firstQrPayload(page), `zcash:${table.rows[0]?.[0]}`);
    await checkHiddenKeys(page, ["unifiedFullViewingKey"]);

    await page.locator("#mode-advanced").click();
    const cards = page.locator("#address-list .address-card");
    await cards.first().waitFor();
    assert.equal(await cards.count(), 4);
    // Rows 0, 1 and 3 have a Sapling receiver and so the form with every receiver.
    const all = await values(page, "#address-list", "unifiedTransparentAddress");
    assert.equal(all.length, 3);
    for (const text of all) assert.match(text ?? "", FORM.all);
    const [receiver] = await values(page, "#address-list", "transparentReceiver");
    assert.equal(receiver, ROWS[0].transparentReceiver);
    assert.match(await cards.nth(2).innerText(), /Address #2 · Orchard only/u);
    assert.equal(await cards.nth(2).locator('[data-copy-field="saplingAddress"]').count(), 0);
    assert.equal(await cards.nth(2).locator('[data-copy-field="orchardAddress"]').count(), 1);
    await checkHiddenKeys(page, [...Object.keys(UNIFIED_KEYS), ...Object.keys(SAPLING_KEYS)]);
    await page.locator("#mode-basic").click();

    // The Android SDK's phrase: index 0 is Orchard only; index 1 holds the SDK's receivers.
    await page.locator("#count").fill("2");
    await page.locator("#mnemonic").fill(ANDROID_PHRASE);
    await derive(page, 2, ANDROID.saplingAddress);
    const android = await basicTable(page);
    assert.deepEqual(android.rows[0]?.[0], "—");
    assert.match(android.rows[0]?.[1] ?? "", FORM.orchard);
    assert.deepEqual(android.rows[1], [
      ANDROID.address,
      ANDROID.orchardAddress,
      ANDROID.saplingAddress,
    ]);
    await page.locator("#mode-advanced").click();
    assert.deepEqual(await values(page, "#address-list", "unifiedTransparentAddress"), [
      ANDROID.unifiedTransparentAddress,
    ]);
    await page.locator("#mode-basic").click();
    return "Zcash's shielded tab derives abandon … about's Orchard and Sapling forms with index 2 Orchard only, in Basic and Advanced mode with its notices, a zcash: QR and account keys hidden until shown, and the Android SDK's asserted unified address and its receivers' forms at index 1 of its phrase, whose index 0 is Orchard only";
  }

  /** Dash Community's Deriver has no Zcash: no coin, no shielded tab, no word of it. */
  static async absent(page) {
    await page.locator("#crypto-self-test-status.passed").waitFor();
    assert.equal(await page.locator('#coin option[value="zcash"]').count(), 0);
    assert.doesNotMatch(
      await page.content(),
      /\bsapling\b|\bzxviews1|secret-extended-key-main|\bzs1[02-9ac-hj-np-z]{75}\b|zcash\.orchard\.|Shielded Orchard and Sapling/iu,
    );
    return "Dash Community's Deriver offers no Zcash and names no Sapling or Zcash Orchard";
  }
}
