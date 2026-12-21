/** Dash Core P2PKH families share address encoding and compact-message signing. */
export class DashAddressFamilies {
  readonly #core = ["dash-core", "dash-legacy-mobile", "dash-core-coinjoin"];

  coreAdapters(): readonly string[] {
    return [...this.#core];
  }

  /** Every profile with payment addresses, which the Wallet Matcher searches for the coin. */
  addressAdapters(): readonly string[] {
    return [...this.#core, "dash-identity-funding", "dash-platform", "dash-shielded"];
  }

  signsCompact(adapterId: string): boolean {
    return this.#core.includes(adapterId);
  }
}

/**
 * Which Dash variants share Core's P2PKH addresses and compact message signing, and which have
 * payment addresses at all.
 */
export const DASH_ADDRESS_FAMILIES = new DashAddressFamilies();
