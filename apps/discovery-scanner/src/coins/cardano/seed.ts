// Cardano's seed scan: for each wallet root of the phrase (CIP-3's Icarus and Ledger, and
// Icarus-Trezor for 24 words), the stake accounts of its accounts through Demeter with the
// person's own Demeter API key, and for each stake key the chain has seen, the addresses and
// unspent outputs under it, sorted in the vault by who holds them (classify.ts). One finding per
// seen stake key; its total is the ADA at this phrase's own payment keys and its withdrawable
// rewards.
import { assertIndex } from "@ckd/core/bip32-limits.js";
import { assertValidMnemonic } from "@ckd/core/bip39.js";
import { cardanoIcarusRoot } from "@ckd/core/cardano-icarus.js";
import { CardanoSeedKeys } from "@ckd/coins/cardano/addresses.js";
import { CARDANO_PROFILES, type CardanoMaster } from "@ckd/coins/cardano/profiles.js";
import type { CardanoStakeAccountDetailView } from "@ckd/network-boundary/data-types.js";
import type { RevealedOnRequest } from "@ckd/network-boundary/protocol.js";
import { CARDANO_FACTS, CARDANO_TEXTS } from "@ckd/public-data-providers/cardano/cardano-facts.js";
import { AddressFindings, showsResource } from "../../address-book.js";
import { ADDRESS_DISCOVERY_GAP } from "../../address-gap.js";
import { runUntilStopped, stoppedSection } from "../../stopped-section.js";
import { SeedScanSecrets } from "../../seed-scan-secrets.js";
import type {
  RecoveryCoinAdapter,
  RecoveryField,
  RecoveryFinding,
  RecoveryScanConfig,
  RecoverySection,
} from "../../types.js";
import {
  WalletScan,
  amountFormatter,
  fundedMetric,
  locatedValueMetric,
} from "../../wallet-result.js";
import { heightsText, type Heights } from "../height-range.js";
import { CardanoStakeReads, cardanoNetwork, type SeenStakeKey } from "./accounts.js";
import {
  CARDANO_PAYMENT_KEY_CEILING,
  CardanoPaymentKeys,
  classifyStakeKey,
  ownKeyPath,
  paymentKeyBound,
  type CardanoHoldings,
  type CardanoStakeKeyHoldings,
} from "./classify.js";
import { CARDANO_COIN, CARDANO_KEY_LABEL, CARDANO_STAKE_KEY_LOOKAHEAD } from "./coin.js";

const format = amountFormatter(CARDANO_FACTS);

/** The words of a phrase whose Icarus-Trezor root differs from its Icarus root. */
const TREZOR_WORDS = 24;

/** The roots of a phrase of `words` words, each with the name of its wallets. */
function rootsOf(words: number): { master: CardanoMaster; label: string }[] {
  return CARDANO_PROFILES.filter(
    ({ master }) => master !== "icarus-trezor" || words === TREZOR_WORDS,
  ).map(({ master, variantLabel }) => ({ master, label: variantLabel }));
}

/** What the section says besides its gap: what the scan leaves out and how amounts are read. */
const SECTION_WARNING =
  "Only ADA at this phrase's own payment keys (roles 0 and 1) and withdrawable rewards count in the total. ADA at script addresses under a stake key (a DEX order or a marketplace listing, say) comes back through the application that holds it; ADA at other keys' addresses under a stake key may not be this phrase's. A registered stake key also holds a refundable deposit, which no amount includes. Native assets are counted, not valued. Enterprise addresses (addr1v…, no stake part), Byron addresses (Ae2…, DdzFF…) and pointer addresses that Demeter does not list under a stake key are not scanned.";

/** What the section says when an account's payment keys were searched only up to the ceiling. */
const CEILING_WARNING = `Payment keys were searched through index ${(CARDANO_PAYMENT_KEY_CEILING - 1).toLocaleString("en-US")} in each account; an address listed at another key may belong to this phrase past that index, so its owner is not established.`;

/** The seen stake keys of one account, each with the addresses and outputs read under it. */
interface AccountRead {
  readonly account: number;
  readonly details: { stakeKey: SeenStakeKey; detail: CardanoStakeAccountDetailView }[];
}

/**
 * The details of `seen`, by account: all of an account's stake keys are read before any is sorted,
 * so that one payment key bound covers all of them.
 */
async function readAccounts(
  reads: CardanoStakeReads,
  seen: readonly SeenStakeKey[],
  signal: AbortSignal,
): Promise<AccountRead[]> {
  const accounts = new Map<number, AccountRead>();
  for (const stakeKey of seen) {
    if (signal.aborted) throw new DOMException("Cardano scan cancelled.", "AbortError");
    const detail = await reads.detail(stakeKey.state.stakeAddress);
    const read = accounts.get(stakeKey.account) ?? { account: stakeKey.account, details: [] };
    read.details.push({ stakeKey, detail });
    accounts.set(stakeKey.account, read);
  }
  return [...accounts.values()];
}

/** The provider key of the scan, refused when the person gave none. */
function providerKeyOf(config: RecoveryScanConfig): RevealedOnRequest {
  const key = config.providerKeys?.get(CARDANO_COIN.id);
  if (key === undefined) throw new Error(CARDANO_TEXTS.keyNotice);
  return key;
}

/** A line of the amounts of `held`: its ADA and how many distinct native assets it holds. */
function holdingsText(held: CardanoHoldings): string {
  const assets = held.assets.size;
  return `${format(held.lovelace)}${assets === 0 ? "" : ` · ${assets} native asset${assets === 1 ? "" : "s"}`}`;
}

/** The native assets of `held` as unit and quantity, for the report and its exports. */
function assetsText(held: CardanoHoldings): string {
  return [...held.assets].map(([unit, quantity]) => `${unit} ${quantity}`).join("; ");
}

/** The fields of the addresses under a stake key, each with its holder and its ADA. */
function addressFields(account: number, holdings: CardanoStakeKeyHoldings): RecoveryField[] {
  return holdings.addresses.map(({ address, owner, pointer, lovelace, outputs }) => {
    const holder =
      owner.kind === "own"
        ? `own key ${ownKeyPath(account, owner)}`
        : owner.kind === "script"
          ? "script"
          : "other key";
    return {
      label: `Address · ${holder}${pointer ? " · pointer" : ""}`,
      value: `${address}${outputs === 0 ? "" : ` · ${format(lovelace)} in ${outputs} output${outputs === 1 ? "" : "s"}`}`,
      copyable: true,
    };
  });
}

/** The finding of one seen stake key of the root `root`. */
function stakeKeyFinding(
  root: { master: CardanoMaster; label: string },
  seen: SeenStakeKey,
  holdings: CardanoStakeKeyHoldings,
  complete: boolean,
): RecoveryFinding {
  const { account, stakeIndex, state } = seen;
  const withdrawable = BigInt(state.withdrawable);
  const balance = holdings.own.lovelace + withdrawable;
  const read = holdings.own.lovelace + holdings.script.lovelace + holdings.other.lovelace;
  const controlled = BigInt(state.controlled);
  const apart: RecoveryField[] = [];
  if (holdings.script.lovelace > 0n || holdings.script.assets.size > 0)
    apart.push({
      label: "At script addresses under this stake key (not in the total)",
      value: `${holdingsText(holdings.script)}; it comes back through the application that holds it`,
    });
  if (holdings.other.lovelace > 0n || holdings.other.assets.size > 0)
    apart.push({
      label: "At other keys' addresses under this stake key (not in the total)",
      value: `${holdingsText(holdings.other)}; these keys may not be this phrase's`,
    });
  const assets: RecoveryField[] = (["own", "script", "other"] as const).flatMap((kind) =>
    holdings[kind].assets.size === 0
      ? []
      : [
          {
            label: `Native assets (${kind === "own" ? "this phrase's addresses" : kind === "script" ? "script addresses" : "other keys' addresses"}) · unit and quantity`,
            value: assetsText(holdings[kind]),
          },
        ],
  );
  return {
    id: `cardano:${root.master}:${account}:${stakeIndex}`,
    title: state.stakeAddress,
    subtitle: `Cardano account ${account}' · stake key ${stakeIndex}`,
    balanceAtomic: balance,
    balanceLabel: format(balance),
    fields: [
      { label: "Wallet root", value: root.label },
      { label: "Stake address", value: state.stakeAddress, copyable: true },
      {
        label: "Stake key path",
        value: CardanoSeedKeys.path(account, 2, stakeIndex),
        copyable: true,
      },
      { label: "ADA at this phrase's addresses", value: holdingsText(holdings.own) },
      { label: "Rewards withdrawable", value: format(withdrawable) },
      ...apart,
      {
        label: `${CARDANO_FACTS.provider}'s controlled amount (for comparison)`,
        value:
          controlled === read + withdrawable
            ? format(controlled)
            : `${format(controlled)}; it differs from the outputs and rewards read, which were read at different moments`,
      },
      {
        label: "Stake key registered",
        value: state.registered ? "Yes, with a refundable deposit" : "No",
      },
      ...(state.pool === null ? [] : [{ label: "Stake pool", value: state.pool, copyable: true }]),
      ...(state.drep === null ? [] : [{ label: "DRep", value: state.drep, copyable: true }]),
      { label: "Addresses used", value: String(holdings.addresses.length) },
      ...assets,
      ...(complete
        ? []
        : [
            {
              label: "Lists read",
              value: `Partial: ${CARDANO_FACTS.provider}'s lists under this stake key were read up to ${(CARDANO_FACTS.pageSize * CARDANO_FACTS.maxPages).toLocaleString("en-US")} entries each`,
            },
          ]),
      ...addressFields(account, holdings),
    ],
  };
}

/** The section proof's heights, or that no list was read. */
function listsReadAt(heights: Heights): string {
  const named = heightsText(heights, "height");
  return named === null ? "no stake key was seen, so no list was read" : `lists read from ${named}`;
}

/** The seed scan of Cardano. */
const scan: RecoveryCoinAdapter["scan"] = async (input, config, context) => {
  assertIndex(config.account, "Account");
  if (config.network !== "mainnet") throw new Error("Cardano is scanned on mainnet only.");
  const key = providerKeyOf(config);
  const network = cardanoNetwork(context.networkApi);
  const { secrets, seed, gateway } = SeedScanSecrets.forSeed(input, context);
  const opened: CardanoSeedKeys[] = [];
  try {
    secrets.registerCredential(CARDANO_KEY_LABEL, key.reveal());
    const phrase = assertValidMnemonic(input.mnemonic);
    const reads: CardanoStakeReads = new CardanoStakeReads(
      gateway,
      network,
      key,
      context.signal,
      (seconds) =>
        context.onProgress({
          inputId: input.id,
          section: "core",
          message: CARDANO_TEXTS.answerWait(seconds),
          completed: reads.looked,
          total: null,
        }),
    );
    const found = AddressFindings.reportedTo(context, input.id, "core");
    const walletScan = new WalletScan(input, CARDANO_COIN, config.network);
    const roots = rootsOf(phrase.split(" ").length);
    let total = 0n;
    let funded = 0;
    let seenKeys = 0;
    let apart = 0n;
    let complete = true;
    let searchCapped = false;
    const readRoot = async (root: (typeof roots)[number]): Promise<void> => {
      const material =
        root.master === "ledger"
          ? seed
          : secrets.hold(
              `Cardano ${root.master} root`,
              cardanoIcarusRoot(phrase, input.passphrase, root.master),
            );
      const keys = CardanoSeedKeys.open(root.master, material);
      opened.push(keys);
      const seen = await reads.seenStakeKeys(
        keys,
        config.account,
        "Cardano scan cancelled.",
        (looked) =>
          context.onProgress({
            inputId: input.id,
            section: "core",
            message: `${root.label}: looked up ${looked} stake addresses`,
            completed: looked,
            total: null,
          }),
      );
      for (const read of await readAccounts(reads, seen, context.signal)) {
        const { bound, capped } = paymentKeyBound(read.details.map(({ detail }) => detail));
        const payments = new CardanoPaymentKeys(keys, read.account, context.signal);
        for (const { stakeKey, detail } of read.details) {
          const holdings = await classifyStakeKey(detail, payments, bound);
          const listsComplete = detail.addressesComplete && detail.utxosComplete;
          complete &&= listsComplete;
          searchCapped ||= capped && holdings.addresses.some(({ owner }) => owner.kind === "other");
          const finding = stakeKeyFinding(root, stakeKey, holdings, listsComplete);
          seenKeys += 1;
          total += finding.balanceAtomic ?? 0n;
          if ((finding.balanceAtomic ?? 0n) > 0n) funded += 1;
          const elsewhere = holdings.script.lovelace + holdings.other.lovelace;
          apart += elsewhere;
          // A used stake key that holds nothing is shown when used empty ones are asked for.
          const holdsValue = (finding.balanceAtomic ?? 0n) > 0n || elsewhere > 0n;
          if (showsResource({ holdsValue, used: true }, config.includeUsedZeroBalance))
            found.show(
              stakeKey.state.stakeAddress,
              CardanoSeedKeys.path(stakeKey.account, 2, stakeKey.stakeIndex),
              () => finding,
            );
        }
      }
    };
    const stop = await runUntilStopped(
      async () => {
        for (const root of roots) await readRoot(root);
      },
      () => seenKeys,
    );
    const section: RecoverySection = {
      id: "core",
      title: "Cardano stake accounts",
      description: `Reads the stake accounts of ${roots.length} wallet roots through a ${ADDRESS_DISCOVERY_GAP}-account post-use gap, and the stake keys /2/1… of used accounts with a look-ahead of ${CARDANO_STAKE_KEY_LOOKAHEAD}.`,
      state: complete && !searchCapped && !reads.gap.truncated ? "complete" : "partial",
      metrics: [
        {
          label: "ADA at this phrase's keys and rewards",
          value: format(total),
          tone: total > 0n ? "positive" : "neutral",
        },
        { label: "Used stake keys", value: String(seenKeys) },
        { label: "ADA apart (script and other keys)", value: format(apart) },
        { label: "Stake addresses looked up", value: String(reads.looked) },
      ],
      findings: found.list,
      scanned: reads.looked,
      source: CARDANO_FACTS.endpoint,
      proof: `Cardano stake accounts from ${new URL(CARDANO_FACTS.endpoint).host} · ${listsReadAt(reads.heights)} · ${ADDRESS_DISCOVERY_GAP}-account post-use gap`,
      warning: [reads.gap.warning, searchCapped ? CEILING_WARNING : "", SECTION_WARNING]
        .filter(Boolean)
        .join(" "),
    };
    return walletScan.result({
      overview: [
        locatedValueMetric(total, format),
        fundedMetric(funded, "Funded stake keys"),
        { label: "Used stake keys", value: String(seenKeys) },
        { label: "Wallet roots", value: String(roots.length) },
      ],
      sections: [stoppedSection(section, stop)],
      warnings: [
        "Only ADA and native assets under this phrase's stake keys are scanned; enterprise and Byron addresses and transaction history require separate recovery tooling.",
        ...(input.passphrase.length === 0
          ? []
          : [
              "Yoroi, Lace and Trust Wallet use no BIP39 passphrase: with a passphrase, these keys match Trezor's, not those wallets'.",
            ]),
      ],
    });
  } finally {
    try {
      for (const keys of opened) keys.wipe();
    } finally {
      secrets.close();
    }
  }
};

/** Cardano's seed adapter; the person's Demeter API key comes with the scan's settings. */
export const CARDANO_SEED_RECOVERY_ADAPTER: RecoveryCoinAdapter = Object.freeze({
  ...CARDANO_COIN,
  // Each root's first account, before its gap. The settings carry no word counts and an encrypted
  // candidate list shows only its count, so every phrase counts the roots of a 24-word one, the
  // most any phrase reads: a 24-word batch is never under the large-scan gate (R63 L-1). A phrase
  // of 12 to 21 words reads one root fewer, which the shown estimate names as its lower end
  // (R64 L-1).
  minimumSeedLookups: () => rootsOf(TREZOR_WORDS).length,
  fewestSeedLookups: () => rootsOf(12).length,
  scan,
});
