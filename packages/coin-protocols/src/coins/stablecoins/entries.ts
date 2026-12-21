// The Coin menu's stablecoin entries: USDT and USDC on each network whose coin the build derives.
// An entry adds no cryptography. It is a variant of its network's own coin (its host) under the
// token's name: the worker derives with the host's variant, and each result is labelled with the
// token, its network and its identifier. An EVM token on a coin with addresses of its own (USDC on
// Injective) also shows the account's 0x form in Basic mode, and a copy that another company mints
// (Binance-Peg USDT on BNB Smart Chain) says that the token's issuer does not issue it. Crypto-free and data-free: a build
// passes the rows of its own tokens and networks (tooling/key-derivation-composition.mjs).
import type { DerivationResult, ResultField } from "@ckd/core/types.js";
import {
  EVM_ADDRESS_FIELD,
  familyId,
  type CoinAdapter,
  type TokenEntry,
} from "../registry-base.js";
import { issuerNotice } from "./issuer.js";
import type { StablecoinNetwork, StablecoinRow } from "./table.js";

/**
 * What a network needs before an address there can hold a token, by host coin; EVM networks and
 * Tron need nothing. Sources: spl.solana.com/associated-token-account, nomicon.io
 * (FungibleToken/Core, NEP-145), hips.hedera.com/hip/hip-23, developers.stellar.org (trustlines),
 * xrpl.org (trust lines and reserves), docs.ton.org (jetton wallets).
 */
const RECIPIENT_NOTES: Readonly<Record<string, string>> = Object.freeze({
  solana:
    "On Solana the token sits in an associated token account of your address; a sending wallet usually creates it and pays the small rent.",
  near: "On NEAR your account must be registered with the token contract (a small NEAR storage deposit) before it can hold the token; wallets do this for you.",
  hedera:
    "On Hedera your account must be associated with the token, or have a free automatic association slot, before it can receive it.",
  stellar:
    "On Stellar your account needs a trustline to the issuer before it can receive the asset; each trustline raises the account's minimum XLM balance.",
  xrp: "On the XRP Ledger your account needs a trust line to the issuer before it can receive the currency; each trust line raises the account's XRP reserve.",
  ton: "On TON the token arrives in a jetton wallet that belongs to your address; the first transfer creates it.",
});

/** The note beside the Network picker, with the fee coin of the chosen network. */
function feeNote(symbol: string, network: StablecoinNetwork): string {
  return `To send ${symbol} you need a little of the network's own coin (${network.feeCoin}) for fees. Some wallets offer gasless sending that takes the fee from the tokens instead.`;
}

/** The sentence that names the token on its network by its identifier. */
function tokenNote(symbol: string, network: StablecoinNetwork, hostName: string): string {
  const code = network.code === undefined ? "" : ` and code ${network.code}`;
  const chain = network.chainId === undefined ? "" : `, chain ID ${network.chainId}`;
  let address = `your ${hostName} address below`;
  if (network.evmSide === true)
    address = `your ${hostName} account below. A sender on the EVM side, such as MetaMask or an exchange that withdraws on ${network.name} EVM, needs its 0x EVM address; other senders use its ${hostName} address. Both name the same account`;
  else if (network.chainId !== undefined)
    address = `your ${hostName} address below, the same 0x address on every EVM network`;
  return `${symbol} on ${network.name} is the ${network.standard} token with ${network.idLabel} ${network.id}${code}${chain}. It arrives at ${address}. Send it on ${network.name} only.`;
}

/**
 * Moves the account's 0x form from Advanced to Basic mode, right after its address. The field keeps
 * its key, which the host's field roles name as an address, so the token's entry searches and
 * exports it as the host does.
 */
function showEvmAddress(basic: ResultField[], advanced: ResultField[]): void {
  const at = advanced.findIndex(({ key }) => key === EVM_ADDRESS_FIELD);
  if (at < 0) return;
  const [evm] = advanced.splice(at, 1);
  const address = basic.findIndex(({ key }) => key === "address");
  if (evm !== undefined) basic.splice(address + 1, 0, evm);
}

/** Drops a payment field's URI scheme: a coin's payment URI would ask for the coin, not the token. */
function plainAddresses(fields: ResultField[]): void {
  for (const field of fields) delete field.paymentUriScheme;
}

/** One stablecoin on one network, through one variant of the network's coin. */
class StablecoinEntry implements TokenEntry {
  readonly network: string;
  readonly networkName: string;
  readonly hostAdapterId: string;
  readonly hostDefault: boolean;
  readonly feeNote: string;
  readonly issuerNote: string | undefined;
  readonly #title: string;
  readonly #notes: readonly string[];
  readonly #evmSide: boolean;

  constructor(
    row: StablecoinRow,
    network: StablecoinNetwork,
    host: CoinAdapter,
    isDefault: boolean,
  ) {
    this.network = network.network;
    this.networkName = network.displayName ?? network.name;
    this.hostAdapterId = host.id;
    this.hostDefault = isDefault;
    this.feeNote = feeNote(row.symbol, network);
    this.issuerNote = issuerNotice(row.issuer, network.issuer);
    this.#evmSide = network.evmSide === true;
    this.#title = `${row.symbol} on ${this.networkName} (${network.standard}) · your ${host.group} address`;
    const recipient = RECIPIENT_NOTES[network.host];
    this.#notes = Object.freeze([
      ...(this.issuerNote === undefined ? [] : [this.issuerNote]),
      tokenNote(row.symbol, network, host.group),
      this.feeNote,
      ...(recipient === undefined ? [] : [recipient]),
    ]);
  }

  label(result: DerivationResult): void {
    result.title = this.#title;
    result.notices = [...this.#notes, ...result.notices];
    for (const row of result.rows) {
      if (this.#evmSide) showEvmAddress(row.basic, row.advanced);
      plainAddresses(row.basic);
      plainAddresses(row.advanced);
      for (const group of row.groups ?? []) {
        plainAddresses(group.basic);
        plainAddresses(group.advanced);
      }
    }
  }
}

/** The variant of a coin's variants that the coin opens with: its default, else its first. */
function defaultVariantOf(variants: readonly CoinAdapter[]): CoinAdapter | undefined {
  return variants.find(({ defaultVariant }) => defaultVariant === true) ?? variants[0];
}

/**
 * The Coin menu's entries of `rows`: for each token, each network whose host coin `hosts` holds,
 * one entry per variant of that coin that holds the token (StablecoinNetwork.hostVariant), in the
 * rows' network order. The family of a token opens with its first network on its host's default
 * variant.
 * @help concept-tokens-vs-coins
 */
export function stablecoinAdapters(
  rows: readonly StablecoinRow[],
  hosts: readonly CoinAdapter[],
): CoinAdapter[] {
  return rows.flatMap((row) => {
    let familyDefault = true;
    return row.networks.flatMap((network) => {
      const variants = hosts.filter(
        ({ id, group }) =>
          familyId(group) === network.host &&
          (network.hostVariant === undefined || id === network.hostVariant),
      );
      const hostDefault = defaultVariantOf(variants);
      return variants.map((host) => {
        const isDefault = host === hostDefault;
        const defaultVariant = familyDefault && isDefault;
        if (defaultVariant) familyDefault = false;
        return {
          ...host,
          id: `${row.id}.${network.network}.${host.id}`,
          group: row.label,
          label: `${row.symbol} on ${network.displayName ?? network.name} · ${host.variantLabel}`,
          defaultVariant,
          token: new StablecoinEntry(row, network, host, isDefault),
        };
      });
    });
  });
}
