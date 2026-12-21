// What the Discovery Scanner page says of the public keys a person types: the formats it
// recognizes, the network each scan uses, and how many coin scans the keys make.
import { defined } from "@ckd/core/defined.js";
import { isPrivateMaterialError } from "@ckd/secret-boundary/private-material-error.js";
import type { DiscoveryFeatureRuntime } from "./feature-selection.js";
import { estimateInteger } from "./scan-estimate.js";
import type { RecoveryCoinAdapter } from "./types.js";

/** The public-key field's note while the field is empty. */
const WATCH_ONLY_EMPTY_NOTE =
  "Enter one public key per line; the page names the format it recognizes.";

/** The field's note on the keys typed, and the scan estimate. */
export interface WatchOnlyDescription {
  readonly detection: string;
  readonly estimate: string;
}

/** The note on the recognized formats of `targets`, and whether a coin must be chosen first. */
function formatNote(
  targets: ReturnType<NonNullable<DiscoveryFeatureRuntime["resolveWatchOnlyTargets"]>>,
  coinAdapters: ReadonlyMap<string, RecoveryCoinAdapter>,
  selectedCoin: string,
): { text: string; needsCoin: boolean } {
  const labels = [
    ...new Set(
      targets.map(
        ({ adapterId, material }) =>
          material.detectionLabel ?? defined(coinAdapters.get(adapterId)).label,
      ),
    ),
  ];
  const bip32 = targets.find(({ ambiguity }) => ambiguity?.kind === "bip32")?.ambiguity;
  const sec1 = targets.some(({ ambiguity }) => ambiguity?.kind === "sec1");
  const needsCoin =
    selectedCoin === "auto" && targets.some(({ ambiguity }) => ambiguity !== undefined);
  const text = needsCoin
    ? `Coin could not be determined uniquely. Select Coin before scanning. Compatible candidates: ${labels.join(" · ")}.`
    : bip32 !== undefined
      ? `Ambiguous BIP32 xpub${bip32.depth === undefined ? "" : ` (depth ${bip32.depth})`}: coin and hardened purpose are not encoded. Compatible scan candidates: ${labels.join(" · ")}. A used address can identify a matching candidate; an unused key cannot be attributed.`
      : sec1
        ? `Ambiguous SEC1 public key: it contains no coin identifier. Compatible exact-address candidates: ${labels.join(" · ")}.`
        : `${labels.join(" · ")}. Recognized encoded format.`;
  return { text, needsCoin };
}

/**
 * Describes the public keys `keys` for the coin `selectedCoin` ("auto" for Auto-detect), with
 * `minimum` addresses per derived branch. Input the page cannot read is described too: a key it
 * does not recognize, or private material, which the field refuses.
 */
export function describeWatchOnlyInput(
  features: DiscoveryFeatureRuntime,
  coinAdapters: ReadonlyMap<string, RecoveryCoinAdapter>,
  selectedCoin: string,
  keys: string,
  minimum: string,
): WatchOnlyDescription {
  try {
    const assertWatchOnlyBatchInput = features.assertWatchOnlyBatchInput;
    const parseWatchOnlyLines = features.parseWatchOnlyLines;
    const resolveWatchOnlyTargets = features.resolveWatchOnlyTargets;
    if (
      assertWatchOnlyBatchInput === undefined ||
      parseWatchOnlyLines === undefined ||
      resolveWatchOnlyTargets === undefined
    ) {
      throw new Error("Watch-only UI was enabled without its feature runtime.");
    }
    assertWatchOnlyBatchInput(keys);
    const candidateAdapters =
      selectedCoin === "auto"
        ? [...coinAdapters.values()]
        : [defined(coinAdapters.get(selectedCoin))];
    const targets = parseWatchOnlyLines(keys).flatMap((line) =>
      resolveWatchOnlyTargets(line, candidateAdapters),
    );
    // An empty field has no format to name yet: the note says what the field takes.
    if (targets.length === 0)
      return { detection: WATCH_ONLY_EMPTY_NOTE, estimate: "Enter a public key" };
    const format = formatNote(targets, coinAdapters, selectedCoin);
    const hasEncodedNetwork = targets.some(({ network }) => network !== undefined);
    const hasSelectedNetwork = targets.some(({ network }) => network === undefined);
    const networkText =
      hasEncodedNetwork && hasSelectedNetwork
        ? "The encoded network is used where present; other candidates use the selected network."
        : hasEncodedNetwork
          ? "The network encoded in the key is used."
          : "Using the selected network.";
    return {
      detection: `${format.text} ${networkText} Only the public-key tab is scanned.`,
      estimate: format.needsCoin
        ? "Select one coin to continue"
        : `${targets.length} coin scan${targets.length === 1 ? "" : "s"} · ${estimateInteger(minimum, 1)} minimum addresses per derived branch; single public keys are checked exactly`,
    };
  } catch (cause) {
    return {
      detection: isPrivateMaterialError(cause)
        ? "Private material is not accepted in the public-key field."
        : cause instanceof Error
          ? cause.message
          : "Public key not recognized.",
      estimate: "Check the public key input",
    };
  }
}
