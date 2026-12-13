// The confirmation of a password change by an address of a coin that MHFE does not compare. MHFE
// recovers the phrase and hands it to the owner's step of its rekey (the package's `owner`
// confirmation), where the Wallet Matcher's search compares it with the address instead of a
// person, so that no phrase is shown: a match is the owner's yes, a miss a no, which the package
// refuses with NOT_CONFIRMED_BY_OWNER and the tab says as a check's mismatch (missed()). A search
// that fails answers no too, and missed() says its own failure: a rejected step would reach the
// package as a failure of the page's callback (CALLBACK_FAILED), which says nothing of the search.
import { MhfeCheckResult } from "@ckd/recovery-backup/mhfe-check-result.js";
import type { MhfeConfirmation } from "@ckd/recovery-mhfe-wasm/core/client.js";
import { MhfeError } from "@ckd/recovery-mhfe-wasm/runtime/runtime.js";
import type { PhraseAddressSearch } from "@ckd/recovery/phrase-address-search.js";
import type { MhfeMatcherRoute } from "./recovery-mhfe-matcher-route.js";
import type { MhfeRun } from "./recovery-mhfe-run.js";
import { describe } from "./recovery-mhfe-status.js";

/** The owner's step of a rekey, as the package's type gives it. */
export type OwnerStep = Extract<MhfeConfirmation, { owner: unknown }>["owner"];

/**
 * The owner's step of one run for an admitted address and the wallet's BIP39 passphrase, which a
 * tab hands to its confirmation and to a confirmation asked again.
 */
export type MatcherOwner = (search: PhraseAddressSearch, passphrase: string) => OwnerStep;

/** What the status line says after the search found no match and nothing was changed. */
const MISSED =
  `${MhfeCheckResult.verdict("does not match").text} The address was not found in the searched ` +
  "range: the password, a setting, the container, the passphrase or the address is wrong. " +
  "Nothing was changed.";

export class MatcherConfirmation {
  /** The Wallet Matcher's search, which the reference field admits addresses with. */
  readonly route: MhfeMatcherRoute;
  /** The fingerprint of the phrase the search confirmed last, for the new container's rehearsal. */
  #confirmed: string | undefined;
  /**
   * What the status line says of this run's search when the package refuses the change: its miss
   * or its failure; undefined while it found the address or did not run.
   */
  #missed: string | undefined;

  constructor(route: MhfeMatcherRoute) {
    this.route = route;
  }

  /** The fingerprint (without a passphrase) of the phrase the search last confirmed, if any. */
  get confirmedFingerprint(): string | undefined {
    return this.#confirmed;
  }

  /** Forgets what an earlier run's search confirmed or missed, for a new run. */
  forget(): void {
    this.#confirmed = undefined;
    this.#missed = undefined;
  }

  /**
   * The owner's step of `run`: searches `search`'s address for the recovered phrase with the
   * wallet's BIP39 `passphrase` ("" for none), saying each line of its progress through `show`,
   * and answers whether it matched. A stopped search answers no.
   */
  owner(
    run: MhfeRun,
    search: PhraseAddressSearch,
    passphrase: string,
    show: (line: string) => void,
  ): OwnerStep {
    this.forget();
    return async (check) => {
      this.forget();
      try {
        const found = await this.route.search(
          search,
          check.phrase,
          passphrase,
          () => run.current,
          show,
        );
        if (found.kind === "no match") this.#missed = MISSED;
        if (found.kind !== "matches") return false;
      } catch (cause) {
        this.#missed = `${describe(cause, "The search of the address failed.")} Nothing was changed.`;
        return false;
      }
      this.#confirmed = check.fingerprintWithoutPassphrase;
      return true;
    };
  }

  /**
   * The status line of a change that the package refused because the search found no match or
   * failed; undefined for any other failure.
   */
  missed(cause: unknown): string | undefined {
    if (!(cause instanceof MhfeError) || cause.code !== "NOT_CONFIRMED_BY_OWNER") return undefined;
    return this.#missed;
  }

  /** Ends the running search's worker. */
  cancel(): void {
    this.route.cancel();
  }
}
