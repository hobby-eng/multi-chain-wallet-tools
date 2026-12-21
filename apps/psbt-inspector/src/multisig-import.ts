// How a multisig wallet is imported into its coin's node: the commands and requests of a descriptor
// wallet, of a legacy watch-only wallet that reads descriptors through importmulti, and of Dash
// Core (dash-import.ts), and what to keep instead where the node has no import or refuses the
// wallet's scripts. The multisig wallet builds its import here; the policy builder asks here
// whether the node imports a policy's script.
import { maximumMultisigKeys } from "./consensus-limits.js";
import { buildDashCoreImport } from "./dash-import.js";
import type { InspectorCoin, MultisigImport } from "./inspector-coin.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import type { PsbtChain, PsbtNetwork } from "./psbt-types.js";

/** An import as the wallet shows it: the text to run or read, and the request JSON, "" for none. */
export interface WalletImport {
  readonly text: string;
  readonly json: string;
}

/** The wallet an import is for: its coin, its network and the keys of each of its scripts. */
interface ImportedWallet {
  readonly chain: PsbtChain;
  readonly network: PsbtNetwork;
  readonly keys: number;
}

/**
 * The most keys of one multisig script that a legacy watch-only wallet imports: those whose script
 * fits one 520-byte element, as a P2SH redeem script must. Such a wallet keeps no longer script,
 * whatever the output: Litecoin Core 0.21.5.8 imported 15-key P2WSH wallets and answered "Error
 * adding script to wallet" at 16 keys and "Cannot have 17 keys in multisig" from 17 on, for fixed
 * keys and ranged accounts in both key orders (AUD-041-API001).
 */
const LEGACY_WALLET_KEYS = maximumMultisigKeys("p2sh");

/**
 * Why `coin`'s node cannot import a multisig script of `keys` keys, as one sentence; null where it
 * imports one, or has no import at all.
 */
export function multisigImportRefusal(coin: InspectorCoin, keys: number): string | null {
  const method = coin.multisigImport;
  if (method === null || method === "dash-core" || method.kind !== "legacy-watch-only") return null;
  return keys > LEGACY_WALLET_KEYS
    ? `${coin.node} cannot import a multisig script of ${keys} keys: its legacy watch-only wallet takes at most ${LEGACY_WALLET_KEYS}.`
    : null;
}

/**
 * The node's import of `wallet`, or what to keep instead: a node without descriptor wallets gets
 * no command, and a node that refuses the wallet's scripts gets its reason in place of one.
 */
function importRoute(
  wallet: ImportedWallet,
): { readonly method: Exclude<MultisigImport, null> } | { readonly instead: WalletImport } {
  const coin = InspectorNetworkChoice.coin(wallet.chain);
  if (coin.multisigImport === null)
    return {
      instead: {
        text: `# ${coin.node} has no descriptor wallet, so no import command is given.\n# Keep the descriptors, the redeem scripts and every key origin, and confirm the addresses with every cosigner before funding.`,
        json: "",
      },
    };
  const refusal = multisigImportRefusal(coin, wallet.keys);
  if (refusal === null) return { method: coin.multisigImport };
  return {
    instead: {
      text: `# ${refusal} No import command is given.\n# The addresses, descriptors and scripts shown are still correct. Keep the descriptors, the scripts and every key origin, and confirm the addresses with every cosigner before funding.`,
      json: "",
    },
  };
}

/** The import of one concrete multisig address, its redeem script and its descriptor. */
export function concreteImport(
  wallet: ImportedWallet,
  output: { readonly address: string; readonly redeemScript: string; readonly descriptor: string },
): WalletImport {
  const route = importRoute(wallet);
  if ("instead" in route) return route.instead;
  const { method } = route;
  if (method === "dash-core") {
    const dashImport = buildDashCoreImport(
      output.address,
      output.redeemScript,
      output.descriptor,
      wallet.network,
    );
    return {
      text:
        dashImport.fullPolicyGuiCommand === null
          ? dashImport.legacyCommand
          : `dash-cli${InspectorNetworkChoice.cliFlag(wallet.network)} ${dashImport.fullPolicyGuiCommand}`,
      json: dashImport.rpcJson,
    };
  }
  const legacy = method.kind === "legacy-watch-only";
  const payload = [
    legacy
      ? { desc: output.descriptor, timestamp: "now", watchonly: true }
      : { desc: output.descriptor, timestamp: "now", active: false, internal: false },
  ];
  return {
    json: `${JSON.stringify(payload, null, 2)}\n`,
    text: `${method.cli}${InspectorNetworkChoice.cliFlag(wallet.network)} ${legacy ? "importmulti" : "importdescriptors"} '${JSON.stringify(payload)}'`,
  };
}

/** A ranged wallet's import: its coin, network and keys, and the index range of every branch. */
interface ImportedRange extends ImportedWallet {
  readonly startIndex: number;
  readonly endIndex: number;
}

/** One branch's ranged descriptor: receive (0) or change (1). */
interface BranchDescriptor {
  readonly branch: 0 | 1;
  readonly descriptor: string;
}

/**
 * The import of a node without descriptor wallets that reads descriptors through importmulti: a
 * blank wallet without private keys, then every branch's range as watch-only scripts.
 */
function legacyWatchOnlyImport(
  wallet: ImportedRange,
  descriptors: readonly BranchDescriptor[],
  cli: string,
): WalletImport {
  const requests = descriptors.map((descriptor) => ({
    desc: descriptor.descriptor,
    range: [wallet.startIndex, wallet.endIndex],
    timestamp: "now",
    internal: descriptor.branch === 1,
    watchonly: true,
  }));
  const client = `${cli}${InspectorNetworkChoice.cliFlag(wallet.network)}`;
  return {
    json: `${JSON.stringify(requests, null, 2)}\n`,
    text: `# Create a separate blank watch-only wallet; this node has no descriptor wallets. Choose a unique wallet name.\n${client} -named createwallet wallet_name=multisig-watch-only disable_private_keys=true blank=true load_on_startup=true\n${client} -rpcwallet=multisig-watch-only importmulti '${JSON.stringify(requests)}'\n# Verify the same receive/change addresses with every cosigner before funding.\n# For an existing wallet, replace timestamp now with its earliest possible use time and rescan.`,
  };
}

/** The import of a ranged wallet's branch descriptors over its index range. */
export function rangedImport(
  wallet: ImportedRange,
  descriptors: readonly BranchDescriptor[],
): WalletImport {
  const route = importRoute(wallet);
  if ("instead" in route) return route.instead;
  const { method } = route;
  if (method !== "dash-core" && method.kind === "legacy-watch-only")
    return legacyWatchOnlyImport(wallet, descriptors, method.cli);
  // The importdescriptors request of every such node: one active entry per branch, change internal.
  const payload = descriptors.map((descriptor) => ({
    desc: descriptor.descriptor,
    timestamp: "now",
    active: true,
    internal: descriptor.branch === 1,
    range: [wallet.startIndex, wallet.endIndex],
    next_index: wallet.startIndex,
  }));
  // Dash Core's import is shown as the JSON-RPC request its console takes; descriptor wallets of
  // the other nodes take the plain list.
  const json =
    method !== "dash-core"
      ? `${JSON.stringify(payload, null, 2)}\n`
      : `${JSON.stringify({ jsonrpc: "1.0", id: "multisig-wallet", method: "importdescriptors", params: [payload] }, null, 2)}\n`;
  const cli = `${method === "dash-core" ? "dash-cli" : method.cli}${InspectorNetworkChoice.cliFlag(wallet.network)}`;
  return {
    json,
    text: `# Create a separate blank watch-only descriptor wallet; choose a unique wallet name.\n${cli} -named createwallet wallet_name=multisig-watch-only disable_private_keys=true blank=true descriptors=true load_on_startup=true\n${cli} -rpcwallet=multisig-watch-only importdescriptors '${JSON.stringify(payload)}'\n# Verify the same receive/change addresses with every cosigner before funding.\n# For an existing wallet, replace timestamp now with its earliest possible use time and rescan.`,
  };
}
