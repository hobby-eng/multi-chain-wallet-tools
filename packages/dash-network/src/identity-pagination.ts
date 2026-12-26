import { indexDateMs, PLATFORM_EXPLORER_HTTP } from "./platform-explorer.js";
import { canonicalTransitionHash } from "./platform-transition-hash.js";

/** Integrity checks for offset-paginated, auxiliary Explorer collections. */
export class IdentityPageIntegrity {
  #seen = new Set<string>();
  #total: number | null;
  #loaded = 0;
  constructor(
    readonly context: string,
    readonly kind: "transactions" | "transfers" | "resources",
    expected: number | null,
  ) {
    this.#total = expected;
  }

  get total(): number | null {
    return this.#total;
  }
  get loaded(): number {
    return this.#loaded;
  }

  accept(
    items: Record<string, unknown>[],
    total: number | null,
    limit: number,
    displayLimit: number,
  ): void {
    if (items.length > limit)
      throw new Error(`Platform Explorer ${this.context} exceeded its page size.`);
    if (total !== null) {
      if (this.#total !== null && this.#total !== total)
        throw new Error(
          `Platform Explorer ${this.context} changed during pagination or disagrees with its summary count.`,
        );
      this.#total = total;
    }
    const current = new Set<string>();
    for (const item of items) {
      const key = this.#recordKey(item);
      if (this.#seen.has(key) || (this.kind !== "transfers" && current.has(key))) {
        throw new Error(`Platform Explorer ${this.context} repeated a record across its history.`);
      }
      current.add(key);
    }
    for (const key of current) this.#seen.add(key);
    this.#loaded += items.length;
    if (this.#total !== null && this.#loaded > this.#total)
      throw new Error(`Platform Explorer ${this.context} exceeded its reported count.`);
    if (
      items.length < limit &&
      this.#total !== null &&
      this.#loaded < Math.min(this.#total, displayLimit)
    ) {
      throw new Error(`Platform Explorer ${this.context} ended before its reported count.`);
    }
  }

  /**
   * What tells two records apart: a resource's identifier, a transaction's hash, or a transfer's
   * whole movement. Hashes, amounts and times are compared as values, so that a repeat written in
   * the other letter case or with its amount as a number instead of text is still a repeat
   * (AUD-042-FUN011, AUD-048-FUN002).
   */
  #recordKey(item: Record<string, unknown>): string {
    const unnamed = (): Error =>
      new Error(`Platform Explorer ${this.context} returned a record without a valid identifier.`);
    if (this.kind === "resources") {
      if (typeof item.identifier !== "string" || item.identifier.length === 0) throw unnamed();
      return item.identifier;
    }
    const hash = canonicalTransitionHash(this.kind === "transfers" ? item.txHash : item.hash);
    if (hash === null) throw unnamed();
    // The current transfer API does not expose a stable row ID. Compare the full
    // movement across pages, never just its transaction hash. Identical legs in
    // one page are retained; indistinguishable legs across pages are ambiguous.
    return this.kind === "transfers"
      ? JSON.stringify([
          hash,
          item.sender,
          item.recipient,
          PLATFORM_EXPLORER_HTTP.exactInteger(item.amount, "identity transfer amount").toString(),
          item.type,
          indexDateMs(item.timestamp),
          typeof item.blockHash === "string" ? item.blockHash.toLowerCase() : null,
        ])
      : hash;
  }
}
