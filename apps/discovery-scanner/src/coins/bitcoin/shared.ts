import { PROVIDER_UNSIGNED_DECIMAL } from "@ckd/core/numeric-limits.js";
import { BitcoinPurposeProfile, type BitcoinMode } from "@ckd/coins/bitcoin/profiles.js";
import type { UtxoAddressView } from "@ckd/network-boundary/protocol.js";
import type { AddressBook, AddressSource, BatchAddress } from "../../address-book.js";
import type { RecoveryNetworkGateway } from "../../network-gateway.js";
import type { RecoveryNetwork, RecoverySection } from "../../types.js";
import { amountFormatter } from "../../wallet-result.js";
import { getBitcoinNetwork } from "@ckd/core/networks.js";
import { BITCOIN_SINGLE_KEY_ENCODINGS } from "@ckd/coins/bitcoin/single-key-addresses.js";
import { Taproot } from "@ckd/coins/bitcoin/taproot.js";

export type { BitcoinMode } from "@ckd/coins/bitcoin/profiles.js";

export const BITCOIN_MODES = BitcoinPurposeProfile.profiles.map((profile) => ({
  mode: profile.mode,
  label: profile.label,
  purpose: profile.purpose,
}));

/** An amount in satoshis, written in BTC. */
export const formatBitcoin = amountFormatter({ asset: "BTC", decimals: 8 });

export function addressFor(
  mode: BitcoinMode,
  publicKey: Uint8Array,
  network: ReturnType<typeof getBitcoinNetwork>,
): string {
  return mode === "taproot"
    ? Taproot.address(publicKey, network).address
    : BITCOIN_SINGLE_KEY_ENCODINGS[mode](publicKey, network).address;
}

/** The providers a Bitcoin section names as its source. */
export const BITCOIN_SOURCES: Readonly<Record<RecoveryNetwork, string>> = {
  mainnet:
    "https://blockchain.info · fallbacks https://api.blockcypher.com, https://blockstream.info, and https://mempool.space",
  testnet:
    "https://api.blockcypher.com · fallbacks https://blockstream.info/testnet and https://mempool.space/testnet",
};

/** What a Bitcoin section's balances rest on. */
export const BITCOIN_PROOF =
  "Indexed Bitcoin chain and mempool state · batch lookup where available · bounded retry with provider failover";

/** One batch of `book`, showing the used empty addresses too when the scan asks for them. */
export function bitcoinBatch<Address extends BatchAddress>(
  book: AddressBook<UtxoAddressView>,
  chunk: readonly Address[],
  target: number,
  config: { readonly includeUsedZeroBalance: boolean },
): Promise<{ target: number; shown: Array<{ derived: Address; state: UtxoAddressView }> }> {
  return book.batch(chunk, target, { includeUsedZeroBalance: config.includeUsedZeroBalance });
}

/** The Bitcoin address service as the source of an address book, its answers checked. */
export function bitcoinAddressSource(
  gateway: RecoveryNetworkGateway,
  network: RecoveryNetwork,
  signal: AbortSignal,
): AddressSource<UtxoAddressView> {
  return {
    async lookUp(addresses) {
      const value = await gateway.runPublic(
        { network, addresses },
        "utxo.addresses",
        () => gateway.networkApi.utxoAddresses(network, [...addresses], signal),
        signal,
      );
      if (!Array.isArray(value) || value.length !== addresses.length)
        throw new Error("Bitcoin address service returned an incomplete batch.");
      return value.map((entry, index) => {
        if (
          entry.address !== addresses[index] ||
          !PROVIDER_UNSIGNED_DECIMAL.test(entry.balance) ||
          !Number.isSafeInteger(entry.transactionCount) ||
          entry.transactionCount < 0
        )
          throw new Error("Bitcoin address service returned malformed data.");
        return entry;
      });
    },
    balance: (entry) => BigInt(entry.balance),
    used: (entry) => entry.transactionCount > 0 || BigInt(entry.balance) > 0n,
  };
}

/**
 * The state and the counts of a Bitcoin address section, by seed or by public key: partial once
 * the end of the index space cut a post-use gap short (AUD-035-FUN006), then the book's balance and
 * address counts, the addresses asked and the paths derived.
 */
export function bitcoinSectionCounts(
  book: AddressBook<UtxoAddressView>,
  scanned: number,
): Pick<RecoverySection, "state" | "metrics"> {
  return {
    state: book.gap.state,
    metrics: [
      ...book.metrics(formatBitcoin),
      { label: "Unique addresses queried", value: String(book.queried) },
      { label: "Derivation candidates", value: String(scanned) },
    ],
  };
}
