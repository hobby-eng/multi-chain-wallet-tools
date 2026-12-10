// Zcash Orchard's known answers for the full self-test, each through the page's rows and summary or
// the binding of the Orchard WebAssembly module (coins/zcash/orchard.ts), from published files:
// - zcash/zcash-test-vectors @78321be test-vectors/json/ (test/fixtures/zcash-test-vectors):
//   unified_address.json (every row of bytes(range(32)) of accounts 1, 2, 4, 9 and 17 without an
//   unknown item), unified_full_viewing_keys.json and unified_incoming_viewing_keys.json (accounts
//   9 and 14), whole texts.
// - zcash-swift-wallet-sdk @01eb750 DerivationToolMainnetTests.swift: the UFVK it asserts for its
//   seedData, whole text.
// - zcash-android-wallet-sdk @1aaf2c4 TransparentTest.kt: the unified address it asserts for its
//   PHRASE at j = 1, whole text, and its Orchard receiver, found at j = 1 by the account's keys. The
//   forged receiver is that receiver's d with the pk_d of unified_address.json's account 9, j = 0,
//   and the invalid one its d with pk_d = 0xff × 32 (test/oracles/zcash_unified_oracle.py builds
//   both from the published receivers).
import type { CryptoSelfTestReport } from "@ckd/self-test-types";
import { hexToBytes, wipe } from "@ckd/core/crypto.js";
import { orchardOwnedIndexes } from "@ckd/coins/zcash/orchard.js";
import {
  ZCASH_VECTOR_SEED,
  zcashShieldedValue,
} from "../../../../packages/verification/src/derivation-self-test-zcash.js";
import { expectEqual, now, resultValue } from "../../../../packages/verification/src/helpers.js";
import { ZCASH_ANDROID_SEED } from "./zcash-sapling-key-self-test.js";

const CHECKS = Object.freeze({
  addresses: "Zcash Orchard receivers of the unified address vectors · ZIP-316 vectors",
  viewingKeys: "Zcash unified viewing keys with Orchard items · ZIP-316 vectors",
  wallets: "Zcash viewing key of the Swift SDK and address of the Android SDK, with Orchard",
  ownership:
    "Zcash Orchard ownership: the Android SDK's receiver found at j = 1, a forged one and an invalid one not found",
});

/**
 * unified_address.json's rows of bytes(range(32)) with an Orchard receiver and the row field that
 * holds each: P2PKH, Sapling and Orchard (accounts 1 and 17), Orchard and Sapling (accounts 2 and 4)
 * and Orchard alone (account 9).
 */
const ADDRESSES = [
  {
    account: 1,
    j: 3,
    field: "unifiedTransparentAddress",
    text: "u1pg2aaph7jp8rpf6yhsza25722sg5fcn3vaca6ze27hqjw7jvvhhuxkpcg0ge9xh6drsgdkda8qjq5chpehkcpxf87rnjryjqwymdheptpvnljqqrjqzjwkc2ma6hcq666kgwfytxwac8eyex6ndgr6ezte66706e3vaqrd25dzvzkc69kw0jgywtd0cmq52q5lkw6uh7hyvzjse8ksx",
  },
  {
    account: 1,
    j: 7,
    field: "unifiedTransparentAddress",
    text: "u19mzuf4l37ny393m59v4mxx4t3uyxkh7qpqjdfvlfk9f504cv9w4fpl7cql0kqvssz8jay8mgl8lnrtvg6yzh9pranjj963acc3h2z2qt7007du0lsmdf862dyy40c3wmt0kq35k5z836tfljgzsqtdsccchayfjpygqzkx24l77ga3ngfgskqddyepz8we7ny4ggmt7q48cgvgu57mz",
  },
  {
    account: 1,
    j: 8,
    field: "unifiedTransparentAddress",
    text: "u1mtxw5nras5glkxz093282sv3n2h8qs7cpxcmmaxj96vtzjzl6rmdaxs4e9es7mxwmd0h3k5wz3ce4ll5g4jz2pn9su4pufq74pxhp4t235n6j7aed3hh8ss7pf3sekf7apsf6vtg84ue5zcq2k9q3xv5yth3q50fu4czdm8sn8q4de3m5k76g2vwwyjsf50hqfxgmwxqxu0rsy22ktw",
  },
  {
    account: 17,
    j: 0,
    field: "unifiedTransparentAddress",
    text: "u1xjkw3lwwf9crx8cz050gdwfejufzhcusc37ged99w8fyj7tyx3e7hgmauyuv538dak2sepq6wjv4tyyjnhcef02dr682y5dsuzuftsx83lrvfc6dxd0kk260m4p3c9ka96vf3z9u6axvsj47mfd6kszy39e5gma28yg88yp92kxjt8ah0x329j4gxjdfyn0n2wp3urwrxxz6z0ynx82",
  },
  {
    account: 17,
    j: 1,
    field: "unifiedTransparentAddress",
    text: "u1p4c4u3uz2vtkedv78d4phjav86exankz0x9wmrmz8q4mxqaf43gwd0qt486jk5jvpvyccc6lyy2vaq3ht8ngnw4vusryxd9erhhl2uy5x6x4huyfdymwxj7dkyyeut8ld36kxwu3v5wjg7jwp9kr8ul7u3xdakfunvmwq0rkv6y4k0ngm2n24x763uurfmrr685welsefyys2xwp8ug",
  },
  {
    account: 17,
    j: 2,
    field: "unifiedTransparentAddress",
    text: "u1ap7zakdnuefrgdglr334cw62hnqjkhr65t7tketyym0amkhdvyedpucuyxwu9z2te5vp0jf75jgsm36d7r09h6z3qe5rkgd8y28er6fz8z5rckspevxnx4y9wfk49njpcujh5gle7mfan90m9tt9a2gltyh8hx27cwt7h6u8ndmzhtk8qrq8hjytnakjqm0n658llh4z0277cyl2rcu",
  },
  {
    account: 2,
    j: 0,
    field: "address",
    text: "u1ay3aawlldjrmxqnjf5medr5ma6p3acnet464ht8lmwplq5cd3ugytcmlf96rrmtgwldc75x94qn4n8pgen36y8tywlq6yjk7lkf3fa8wzjrav8z2xpxqnrnmjxh8tmz6jhfh425t7f3vy6p4pd3zmqayq49efl2c4xydc0gszg660q9p",
  },
  {
    account: 2,
    j: 5,
    field: "address",
    text: "u19a4vmx7ysmtavmnaz4d2dgl9pyshexw35rl5ezg5dkkxktg08p42lng7kf9hqtn2fhr63qzyhe8gtnvgtfl9yvne46x6zfzwgedx7c0chnrxty0k5r5qqph8k02zs8e3keul9vj8myju7rvqgjaysa9kt0fucxpzuky6kf0pjgy0a6hx",
  },
  {
    account: 2,
    j: 6,
    field: "address",
    text: "u13p2teem3xlvy4kwlke24hng5el2z6mn4ftj8xarwn8fy7dqt0flgcfpaxe6sk5cwawwh4tynzu7z2uschaf8tfa3tp2xgt8g4kx5lahhglcjm26jnvw7am6ld33708g0kv35pq83eg6gj82a0aau80enrhywpgr4v4m4vve7tg8vd4hz",
  },
  {
    account: 4,
    j: 0,
    field: "address",
    text: "u1tqhg04ppjt6vlf2uvkygt07sqzgpclxdpn7j7ydkcr0e8ym68wn592z7uqudktrwn4u3q57flp8hw3d0wd9t0rm0e6m8eys27evfawh6zhha6eulzj86uz89swu7gtk0vcknd3dauhc96twhx20xxsp93dxahqlt7z5p04ldgy2y2lp0",
  },
  {
    account: 4,
    j: 1,
    field: "address",
    text: "u1zm98xj3ncc79sx8jxhcscptxav0p4wam8mlkf4lp69rhramz7v6fsndwxcd4qtmzkefwcwn5rgd8uztvdrvfqv32jk3xx6wlt7gae9fhs7xh48d3kn9fe92xtcff8hu0zgegmgr95qtxayjylfdct96eg2f2r06drf6sj800mcsns3n0",
  },
  {
    account: 4,
    j: 2,
    field: "address",
    text: "u1hfgf2s4pghqteculnmq2rcnvyesml74zqfp5yfhxhwewx62q75qhgmwreg5qht7c5vu3fxefunjrarrfhmcuw2z4ndx0qx7u74gkw2n7v0ypvd4mxgzlenvs7lkurdj09zuhz6pmtuzs4m42sx92axuuru4dmgu46a920x5kuye6gxvs",
  },
  {
    account: 9,
    j: 0,
    field: "orchardAddress",
    text: "u1ddnjsdcpm36r6aq79n3s68shjweksnmwtdltrh046s8m6xcws9ygyawalxx8n6hg6vegk0wh8zjnafxgh6msppjsljvyt0ynece3lvm0",
  },
  {
    account: 9,
    j: 1,
    field: "orchardAddress",
    text: "u1nztelxna9h7w0vtpd2xjhxt4lpu8s9cmdl8n8vcr7actf2ny45nd07cy8cyuhuvw3axcp545y0ktq9cezuzx84jyhex8dk4tdvwhu4dl",
  },
  {
    account: 9,
    j: 2,
    field: "orchardAddress",
    text: "u1trxzh330wl8wkh92uwv508z0qfx270ruuar8fxeng7arry5d73q9ve6gfud36s9nc4qj3uvn082l9srrfayjhnf20mmunywtvqzgc90c",
  },
] as const;
/** The UFVKs and UIVKs of accounts 9 and 14, with P2PKH, Sapling and Orchard items. */
const VIEWING_KEYS = [
  {
    account: 9,
    field: "unifiedFullViewingKey",
    text: "uview1qtdjghnl06nh4tuypvextrazr9uxes52h64wgh7xkwpf5ahvugkaevdswnryh83fwevdwr905f9gqgm7vx70q7p8grl6cj99zmhjmn7phge5qmp97fy04544kcey9m48yyrdqakl86azp44jmweyn9yy70qhjp0rdyq0j34umhahesy6tsu78syu2s92gwcgexkk53qktsk4cuk85maezc0xqrx2ky779mgx047206wnq9vs4jvquf6z79v4d86x0hn2gfj3pe7nhusw5n4ryq3u4urs2k9d0y4lnhxzrdvhsgext5vc26fgt7zpr67vgdn9rlgnv9mkcnnj8pcxe70z4ktvef7mfp235frwavsp49pf0gcz0yxjhdgw3tf9l2eq6pm3vch44xtu3nsdwr6nfuus7887r2hdfrsny40sjx74cc5k500x009q0gv222af5plg7acngnc96apy696q3fyr34zgk6lfey0948tkrkn7cyr6v5e8",
  },
  {
    account: 14,
    field: "unifiedFullViewingKey",
    text: "uview1dgucetjuudl3msv6tcecj0getnxsdpk5j60h74nckdtrrqs5p4gvf8a3s3lflxednpr774sx7tyaqfxw0s8mnnl7nk7h4m5m3y8xl7efgjprar8sdq6k3mha9l9cln5wy3s6k4g7ma0tc7y30x5xwl7ezxrzhvnrgd8q9zzh4l088mta932ml7wll39y3s82qmse58ulr7p6rj59lh9v0g7evcpghu3ntnh6jr2jzj2vdc904ahhlkq6sn0jdyt3l4s0ch6af7nvh4emlspt32hgk5t59mg3nuxnjqpvpx26vwcfvpuhm8vmpy0ray4mhwhtz9de8gvwg423rpw7l899fvyu0wmr5lp5lu46ckufa2gpt9msjpxxach5cnuwaxph00e65tfmelxyed78t57t4g7f8v9q9fq0378g23yql2t9tp78g3mp0xl30q623rmxglhknl79e7ltwurfvpw7w4k57yzv97exq9h0fv0urgvffu6dqmk5",
  },
  {
    account: 9,
    field: "unifiedIncomingViewingKey",
    text: "uivk1uy0jwv5l3h2us3ymnpxz4hxjkv24fm86xwyktq54y55nl0cwnvdpuh7m8f3p85et5u86wqw433lzj0seu2senvxnykdy54hpdlgq3m0vv4sn0n9e9g7en87esw6e9szn5d7kqmqutx9lt9czetl54gl5fznxh5z3h0599mjsncu32fdmrv2uf9j3eyg4m4wzdqxlukhumxspfdsg8sq57n37wqajvpgs57vxu60g99qe3wj92at9jjdl46mm9fxhqnjrg947rml22qzfxqerpawwdm44q2k20e57752th4vrx7xdjqkzs635y8ygwamc9nlrwy4djp4znlladgrv0xrx9xggtc",
  },
  {
    account: 14,
    field: "unifiedIncomingViewingKey",
    text: "uivk19ewz2n6csd3tsvhv00s2as08pwypsp7ml3mfvauj7f09864xj8fhuwns2vwx4ykkuy2cekujx4arjpt6ye4l5qck9nne7gjep99l0w9asjagne4wfa67zqcc6l4c4l0qrsxxsjch74nt664hmnarnkplj4muvvc3rjlxdg9jtentjwas37p0wkdv5e2wv769nttr4cy3da8q928zvecrddhwkceppuz8y4rqhnasujedep2ej0kjcg8at9yh4nwqffe7eezrtr4gpgpymenkxyrsw02r677up39ewv03rfhyyw8uj24tgzpj2vjvt3zmt8yzz286428fpm9umh2cm0d7qwmvm7",
  },
] as const;

const SWIFT_SEED =
  "f550d5399659396587a59b6ad446eb89da7741ebb1e42f87c22451d20ece8bb1e09ccb3c19f967f37fbf435367bc295c692c0ce000c52f5b991f1ca91169565e";
const SWIFT_UFVK =
  "uview17fme6ux853km45g9ep07djpfzeydxxgm22xpmr7arzxyutlusalgpqlx7suga4ahzywfuwz4jclm00u7g8u65qvvdt45kttnfunvschssg3h3g06txs9ja32vx3xa8dej3unnatgzjvd0vumk37t8es3ludldrtse3q6226ws7eq4q0ywz78nudwpepgdn7jmxz8yvp7k6gxkeynkam0f8aqf9qpeaej55zhkw39x7epayhndul0j4xjttdxxlnwcd09nr8svyx8j0zng0w6scx3m5unpkaqxcm3hslhlfg4caz7r8d4xy9wm7klkg79w7j0uyzec5s3yje20eg946r6rmkf532nfydu26s8q9ua7mwxw2j2ag7hfcuu652gw6uta03vlm05zju3a9rwc4h367kqzfqrcz35pdwdk2a7yqnk850un3ujxcvve45ueajgvtr6dj4ufszgqwdy0aedgmkalx2p7qed2suarwkr35dl0c8dnqp3";
const ANDROID_UA =
  "u1t23erzgkn7c6c2jn66rspl4m45lg8rn3f7mn7le4yxk7693wr7sgx472jn95s00x8kx3hct5ej4tf76k59dfhsd809t7mzt9ldzw8f5083fw4xqvxfshl9u7ed2wyv6ypmzny0px0nvszslr5kr7fgk2zgfnlycddzqak4adsqjdzp76y7fl0k4ygamjr43t6rpxsf6xql8g20rdk0h";
/** The Android SDK's Orchard receiver, and the forged and invalid receivers of its diversifier. */
const ANDROID_RECEIVER =
  "dc17d8d56665a0744ee69f5a116167b4f117962b1c558c0cd40bb462296184539e230bda9fa9161e565eb7";
const FORGED_RECEIVER =
  "dc17d8d56665a0744ee69f4eab448adbb5a8c0f4d386eeff337e88e6915f6c3ec1b6ea835a88d56612d2bd";
const INVALID_RECEIVER = `${ANDROID_RECEIVER.slice(0, 22)}${"ff".repeat(32)}`;

/** Each published unified address through the row field that holds it. */
function checkAddresses(): void {
  for (const { account, j, field, text } of ADDRESSES)
    expectEqual(
      CHECKS.addresses,
      zcashShieldedValue(ZCASH_VECTOR_SEED, { account, start: j, count: 1 }, (result) =>
        resultValue(result, field),
      ),
      text,
    );
}

/** Each published viewing key with an Orchard item through the account's summary. */
function checkViewingKeys(): void {
  for (const { account, field, text } of VIEWING_KEYS)
    expectEqual(
      CHECKS.viewingKeys,
      zcashShieldedValue(ZCASH_VECTOR_SEED, { account, start: 0, count: 1 }, (result) =>
        resultValue(result, field),
      ),
      text,
    );
}

/** The Swift SDK's UFVK and the Android SDK's unified address at j = 1, whole texts. */
function checkWallets(): void {
  expectEqual(
    CHECKS.wallets,
    zcashShieldedValue(SWIFT_SEED, { account: 0, start: 0, count: 1 }, (result) =>
      resultValue(result, "unifiedFullViewingKey"),
    ),
    SWIFT_UFVK,
  );
  expectEqual(
    CHECKS.wallets,
    zcashShieldedValue(ZCASH_ANDROID_SEED, { account: 0, start: 1, count: 1 }, (result) =>
      resultValue(result, "unifiedTransparentAddress"),
    ),
    ANDROID_UA,
  );
}

/** The Wallet Matcher's Orchard ownership test of the Android phrase's account 0. */
function checkOwnership(): void {
  const seed = hexToBytes(ZCASH_ANDROID_SEED);
  try {
    const found = orchardOwnedIndexes(
      seed,
      0,
      [ANDROID_RECEIVER, FORGED_RECEIVER, INVALID_RECEIVER].map((receiver) => hexToBytes(receiver)),
    );
    expectEqual(
      CHECKS.ownership,
      found.map((index) => (typeof index === "bigint" ? `j=${index}` : String(index))).join(","),
      "j=1,null,invalid",
    );
  } finally {
    wipe(seed);
  }
}

/** The full self-test's Zcash Orchard known answers. */
export function runZcashOrchardKeyFullSelfTest(): CryptoSelfTestReport {
  const started = now();
  checkAddresses();
  checkViewingKeys();
  checkWallets();
  checkOwnership();
  return {
    passed: true,
    checks: Object.values(CHECKS),
    durationMs: Math.round(now() - started),
  };
}
