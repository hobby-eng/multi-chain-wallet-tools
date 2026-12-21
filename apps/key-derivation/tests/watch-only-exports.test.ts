// Where each watch-only export of the Deriver appears and what its text holds, as docs/HELP.md
// describes them (AUD-043-DOC003): the Account export dialog of the Bitcoin and Dash P2PKH accounts,
// with both branches' descriptors as a Core command or as raw lines; the Dash multisig tabs' field of
// one cosigner key with its origin, which is not the shared wallet's policy; and the Watch-only
// export panel, which none of these tabs shows. Public test data: the phrase "abandon … about".
import { afterEach, describe, expect, it, vi } from "vitest";
import { deriveBitcoin } from "@ckd/coins/bitcoin/index.js";
import { deriveDashCoinJoin } from "@ckd/coins/dash/coinjoin.js";
import { deriveDashCore } from "@ckd/coins/dash/core.js";
import { deriveDashLegacyMobile } from "@ckd/coins/dash/legacy-mobile.js";
import { deriveDashCoreMultisig, deriveDashMultisig } from "@ckd/coins/dash/multisig.js";
import { DASH_P2SH_MULTISIG } from "@ckd/coins/dash/multisig-wallet.js";
import { deriveMultisigWallet, parseCosignerKey } from "@ckd/coins/multisig-wallet.js";
import { getCoinAdapter } from "@ckd/coins/registry.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { getDashNetwork } from "@ckd/core/networks.js";
import type { Bip32BatchOptions, DerivationResult } from "@ckd/core/types.js";
import { AccountExportChoice } from "@ckd/export/account-export.js";
import { descriptorChecksum } from "@ckd/export/descriptor.js";
import { detectBitcoinWatchOnly } from "@ckd/recovery/watch-only/bitcoin.js";
import { detectDashWatchOnly } from "@ckd/recovery/watch-only/dash.js";
import { DeriverViewFixture } from "@ckd/test-support/deriver-view.js";
import { TEST_MNEMONIC, value } from "@ckd/test-support/helpers.js";
import { renderResults } from "../src/ui/results.js";
import type { RecoveryTestElement } from "./fake-recovery-page.js";

/** The master fingerprint of "abandon … about" without a passphrase, as BIP84's vectors give it. */
const FINGERPRINT = "73c5da0a";

/** `derive`'s result for the first receive row of `account` on mainnet; the seed is wiped. */
function derived(
  derive: (options: Bip32BatchOptions) => DerivationResult,
  account = 0,
): DerivationResult {
  const seed = mnemonicToSeed(TEST_MNEMONIC);
  try {
    return derive({ seed, network: "mainnet", account, branch: 0, start: 0, count: 1 });
  } finally {
    seed.fill(0);
  }
}

/** Whether the main results show the Account export button and the Watch-only export panel. */
function exportsShown(result: DerivationResult, adapterId: string) {
  const { view, page } = new DeriverViewFixture();
  view.updateBulkActions(result, new Set([0]), getCoinAdapter(adapterId), "basic", false);
  return {
    accountExport: !page.require("account-descriptor-export").hidden,
    watchOnlyPanel: !page.require("watch-only-export").hidden,
  };
}

/** A checksummed descriptor's body after checking its checksum. */
function checkedBody(descriptor: string): string {
  const [body = "", checksum] = descriptor.split("#");
  expect(descriptorChecksum(body)).toBe(checksum);
  return body;
}

afterEach(() => vi.unstubAllGlobals());

describe("the Account export dialog", () => {
  const bitcoin =
    (mode: Parameters<typeof deriveBitcoin>[0]) =>
    (options: Bip32BatchOptions): DerivationResult =>
      deriveBitcoin(mode, options);
  it.each([
    ["Bitcoin Legacy", "bitcoin-legacy", bitcoin("legacy"), "pkh(", "44h/0h/0h"],
    [
      "Bitcoin Nested SegWit",
      "bitcoin-nested-segwit",
      bitcoin("nested-segwit"),
      "sh(wpkh(",
      "49h/0h/0h",
    ],
    [
      "Bitcoin Native SegWit",
      "bitcoin-native-segwit",
      bitcoin("native-segwit"),
      "wpkh(",
      "84h/0h/0h",
    ],
    ["Bitcoin Taproot", "bitcoin-taproot", bitcoin("taproot"), "tr(", "86h/0h/0h"],
    ["Dash Core", "dash-core", deriveDashCore, "pkh(", "44h/5h/0h"],
    ["Dash legacy mobile", "dash-legacy-mobile", deriveDashLegacyMobile, "pkh(", "0h"],
    // The CoinJoin addresses are a result tab of the Core tab.
    ["Dash CoinJoin", "dash-core", deriveDashCoinJoin, "pkh(", "9h/5h/4h/0h"],
  ] as const)(
    "gives %s's receive and change descriptors as raw lines the Scanner reads, or a Core command",
    (_name, adapterId, derive, script, path) => {
      const result = derived(derive);
      expect(exportsShown(result, adapterId)).toEqual({
        accountExport: true,
        watchOnlyPanel: false,
      });
      const bundle = result.accountDescriptors;
      if (bundle === undefined) throw new Error(`${adapterId} has no account descriptors.`);
      const raw = new AccountExportChoice("publicCopy", "raw").text(bundle, false);
      const lines = raw.split("\n");
      expect(lines).toHaveLength(2);
      for (const [branch, line] of lines.entries()) {
        const body = checkedBody(line);
        expect(body.startsWith(`${script}[${FINGERPRINT}/${path}]xpub`)).toBe(true);
        expect(body).toContain(`/${branch}/*)`);
        const scanned = adapterId.startsWith("bitcoin")
          ? detectBitcoinWatchOnly(line, { auto: false })
          : detectDashWatchOnly(line, { auto: false });
        expect(scanned.coinId).toBe(adapterId.startsWith("bitcoin") ? "bitcoin" : "dash");
      }
      const core = new AccountExportChoice("publicCopy", "core").text(bundle, false);
      const json = /^importdescriptors '(.+)'$/u.exec(core)?.[1];
      if (json === undefined) throw new Error("The Core command is not importdescriptors '…'.");
      expect(JSON.parse(json)).toEqual(
        lines.map((desc, branch) => ({ desc, timestamp: 0, active: true, internal: branch === 1 })),
      );
    },
  );
});

describe("the Dash multisig cosigner export", () => {
  it.each([
    ["dash-multisig-p2sh", deriveDashMultisig, "48h/5h/0h/0h"],
    ["dash-multisig-core-pkh", deriveDashCoreMultisig, "44h/5h/0h"],
  ] as const)(
    "is %s's Origin-tagged cosigner account xpub field, one key with its origin",
    (adapterId, derive, path) => {
      const result = derived(derive);
      expect(exportsShown(result, adapterId)).toEqual({
        accountExport: false,
        watchOnlyPanel: false,
      });
      // The account card shows the field with Copy and Save, as the main and child panels draw it.
      const { page } = new DeriverViewFixture();
      const [summary, list, notices] = ["summary", "list", "notices"].map((id) => page.add(id));
      renderResults(
        summary as unknown as HTMLElement,
        list as unknown as HTMLElement,
        notices as unknown as HTMLElement,
        result,
        {
          mode: "basic",
          selected: new Set(),
          secretsRevealed: false,
          windowStart: 0,
          windowSize: 50,
          onWindowChange: () => {},
          onSelectionChange: () => {},
          canSignMessage: () => false,
          onSignMessage: () => {},
          onSaveWatchOnly: () => {},
          encryptedBip38: new Map(),
        },
      );
      const field = result.watchOnly?.fieldKey ?? "";
      const row = (summary as RecoveryTestElement)
        .querySelector(`[data-copy-field="${field}"]`)
        ?.closest(".row");
      expect(row?.querySelector(".row-label")?.textContent).toBe(
        "Origin-tagged cosigner account xpub",
      );
      expect(row?.querySelector("[data-save-watch-only]")).not.toBeNull();
      const key = value(result.basicSummary, field);
      expect(result.watchOnly?.text).toBe(`${key}\n`);
      // [fingerprint/path]xpub and nothing else: no script, threshold, other key or checksum.
      const cosigner = parseCosignerKey(key, getDashNetwork("mainnet").versions);
      expect(cosigner.origin).toEqual({ fingerprint: FINGERPRINT, path });
      expect(key).toBe(`[${FINGERPRINT}/${path}]${cosigner.account.publicExtendedKey}`);
    },
  );

  it("gives the Core pkh signer's own receive and change descriptors, each one key", () => {
    const result = derived(deriveDashCoreMultisig);
    for (const [branch, field] of ["receivePkhDescriptor", "changePkhDescriptor"].entries()) {
      const descriptor = value(result.basicSummary, field);
      expect(checkedBody(descriptor)).toMatch(
        new RegExp(
          `^pkh\\(\\[${FINGERPRINT}/44h/5h/0h\\]xpub[1-9A-HJ-NP-Za-km-z]+/${branch}/\\*\\)$`,
          "u",
        ),
      );
      expect(detectDashWatchOnly(descriptor, { auto: false }).coinId).toBe("dash");
    }
  });

  it("needs the other cosigners' keys and the threshold to give the shared wallet", () => {
    const keys = [0, 1, 2].map((account) =>
      value(derived(deriveDashMultisig, account).basicSummary, "descriptorAccountKey"),
    );
    const options = {
      schemeId: DASH_P2SH_MULTISIG.id,
      network: "mainnet",
      required: 2,
      order: "sorted",
      pathId: "purpose48",
      account: 0,
      branch: 0,
      start: 0,
      count: 1,
    } as const;
    const cosigners = keys.map((key) => ({ key }));
    expect(() =>
      deriveMultisigWallet([], { ...options, required: 1, cosigners: cosigners.slice(0, 1) }, [
        DASH_P2SH_MULTISIG,
      ]),
    ).toThrow("A multisig wallet needs at least two cosigners.");
    const wallet = deriveMultisigWallet([], { ...options, cosigners }, [DASH_P2SH_MULTISIG]);
    const policy = checkedBody(value(wallet.basicSummary, "descriptor"));
    expect(policy).toBe(`sh(sortedmulti(2,${keys.map((key) => `${key}/0/*`).join(",")}))`);
  });
});
