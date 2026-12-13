// The facts of an EVM network that its seed and watch-only adapters share, all from its row of the
// EVM network table: one factory for Ethereum and every other EVM network, so that a network is one
// row.
import type { CoinAddressScheme } from "@ckd/coins/address-scheme.js";
import {
  evmAmountUnit,
  evmNetworkNames,
  type EvmNetworkFacts,
} from "@ckd/public-data-providers/evm-network-facts.js";
import { ADDRESS_DISCOVERY_GAP } from "../../address-gap.js";
import { evmScanEstimate } from "../../scan-estimate.js";
import type { RecoveryCoinFacts } from "../registry.js";
import type { TokenScan } from "../token-scan.js";
import { evmCustomPathTemplate, evmLayouts, evmOwnLayoutsNote } from "./layouts.js";

/** The coin menus' group of every EVM network, Ethereum's included. */
export const EVM_NETWORK_GROUP = "EVM networks";

/** What scanning several of a build's EVM networks reveals, from the operators of their endpoints. */
export interface EvmNetworkPrivacy {
  /**
   * The end of each scan's note: every chosen network's provider receives the same derived
   * addresses, and an operator that runs the endpoints of several of them can link them.
   */
  readonly note: string;
  /**
   * The EVM networks' line in the coin picker's privacy warning (the group's note): the operators
   * that run the endpoints of several of the networks and can link their addresses; none when no
   * operator runs two.
   */
  readonly linked?: string;
}

/** What scanning several of a build's EVM networks (`networks`) reveals (EvmNetworkPrivacy). */
export function evmNetworkPrivacy(
  networks: readonly Pick<EvmNetworkFacts, "rpcOperator">[],
): EvmNetworkPrivacy {
  const counts = new Map<string, number>();
  for (const { rpcOperator } of networks)
    counts.set(rpcOperator, (counts.get(rpcOperator) ?? 0) + 1);
  // The operators that can link networks, each with the share of the networks it runs.
  const linking = [...counts]
    .filter(([, count]) => count > 1)
    .map(([operator, count]) => ({
      operator,
      share:
        count < networks.length
          ? `${count} of these ${networks.length}`
          : count === 2
            ? "both"
            : `all ${count}`,
    }));
  const note = `Each selected network's provider receives the same derived addresses with your IP address${linking.map(({ operator, share }) => `; ${operator} runs the endpoints of ${share} networks and can link them`).join("")}. Choose only the networks the wallet used.`;
  if (linking.length === 0) return { note };
  return {
    note,
    linked: linking
      .map(
        ({ operator, share }) =>
          `${operator} runs the endpoints of ${share} ${EVM_NETWORK_GROUP} and can link their addresses.`,
      )
      .join(" "),
  };
}

/**
 * Where a finding the Deriver cannot show is recovered: the Deriver takes no custom path, and has no
 * row of the legacy Ledger paths (m/44'/60'/0'/i, and Ethereum Classic's m/44'/60'/160720'/0'/i).
 */
const EVM_DERIVER_NOTE =
  "A finding at a legacy Ledger path or at a custom path cannot be opened in the Deriver, which takes no custom paths; recover it with Ledger Live, MEW or another wallet that takes the path.";

/** What an EVM network adds to its row where the build has it. */
export interface EvmCoinOptions {
  /** Its history, where its row names a history endpoint (Ethereum, Ethereum Classic). */
  readonly getHistory?: RecoveryCoinFacts["getHistory"];
  /**
   * Its own wallets' layouts, checked before Ethereum's: its Deriver coin's public address scheme
   * (Ethereum Classic's), which only a seed scan derives. A build without seed discovery
   * deliberately carries none of that coin's derivation modules (CORE-31), so its facts describe
   * Ethereum's layouts; it runs no seed scan that could use them.
   */
  readonly addresses?: CoinAddressScheme;
  /** What the build's EVM networks reveal (evmNetworkPrivacy); by default, the network alone. */
  readonly privacy?: EvmNetworkPrivacy;
  /** The scan of the stablecoins of the network, read for each address (tokenScan). */
  readonly tokens?: TokenScan;
}

/** The coin facts of the EVM network `facts`; without `getHistory` its history is unsupported. */
export function evmCoinFacts(
  facts: EvmNetworkFacts,
  options: EvmCoinOptions = {},
): RecoveryCoinFacts {
  const { label } = facts;
  const layouts = evmLayouts(options.addresses);
  const ownNote = evmOwnLayoutsNote(facts, options.addresses);
  const privacy = options.privacy ?? evmNetworkPrivacy([facts]);
  const template = evmCustomPathTemplate(options.addresses);
  return {
    id: facts.id,
    label,
    networks: evmNetworkNames(facts),
    group: EVM_NETWORK_GROUP,
    ...(privacy.linked === undefined ? {} : { groupNote: privacy.linked }),
    amountUnit: () => evmAmountUnit(facts),
    ...(options.getHistory === undefined ? {} : { getHistory: options.getHistory }),
    // A custom path starts from the network's own first layout: Ethereum's, or its wallets' own.
    customPath: {
      description: `The ${layouts.length} standard path profiles are still scanned.`,
      placeholder: template,
      defaultTemplate: () => template,
      formats: [{ id: "eoa", label: `${label} EOA · EIP-55` }],
    },
    standardScan: {
      receiveLabel: `${label} EOA address minimum`,
      note: `${label} discovery checks ${layouts.map((layout) => layout.label).join("; ")} by default, extending each through a ${ADDRESS_DISCOVERY_GAP}-address post-use gap.${ownNote === undefined ? "" : ` In these paths, a is the Account setting, and account indexes i' start at it; a path without a or i' ignores the Account setting. ${ownNote}`} Duplicate addresses are queried and counted once.${options.tokens === undefined ? "" : ` Each address's ${options.tokens.symbols} balances are read too, and an address that holds one counts as used.`} ${EVM_DERIVER_NOTE} ${options.tokens?.outside ?? "Tokens"} and contract wallets are outside this scan. ${privacy.note}`,
      startLabel: `Scan ${label} holdings`,
      estimate: (receiveCount, _changeCount, estimate) =>
        evmScanEstimate(label, layouts.length, receiveCount, estimate),
    },
  };
}
