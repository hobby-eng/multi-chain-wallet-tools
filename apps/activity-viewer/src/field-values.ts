// Which values of the Viewer's fields the page may see, decided inside the Orchard boundary. While a
// person types, the page learns only each field's kind (fieldSummary). A value crosses only when a
// lookup starts, after its scope's whole text passed the screen for private material
// (orchard-boundary-session.ts), and only when it passes the selected type's own check as public
// input: an address, an Identity lookup or a public key that the type accepts. Orchard input is
// known to the page by its shape alone, and every other value only by the message of the check
// that refused it. A value that passes a type's check crosses as it is: a part of a key that the
// type takes, such as a bare DPNS name in the single field, crosses when a lookup starts with it. In
// a batch, a DPNS name must end in .dash, so that no line of a key split over the batch passes as
// one.
import {
  BATCH_DPNS_NAME_ADVICE,
  normalizeBatchIdentityLookupInput,
  normalizeIdentityLookupInput,
} from "@ckd/dash-network/identity-lookup-input.js";
import type { ViewerNetwork } from "@ckd/dash-network/types.js";
import {
  isPrivateMaterialError,
  PrivateMaterialError,
} from "@ckd/secret-boundary/private-material-error.js";
import {
  assertPublicBatchLookupInput,
  SPLIT_KEY_MESSAGE,
} from "@ckd/secret-boundary/public-input-guard.js";
import { assertDashLookupInput, detectViewerInput } from "./detection.js";
import { readLookupInput, type LookupForm } from "./lookup-input.js";
import {
  boundedMessage,
  type FieldRoute,
  type QueryFieldSummary,
  type QueryFieldValue,
} from "./orchard-boundary-protocol.js";
import {
  assertAutoViewerBatchInput,
  looksLikeAutoOrchardInput,
  orchardInputShape,
} from "./orchard-input.js";
import type { QueryScope } from "./query-fields.js";
import { isCoreHashMode } from "./view-types.js";

/**
 * How the hash types write a hash, added to a refusal of private material: a bare 64-hex value is
 * refused as a possible private key, and a transaction ID or ProTx hash has that form.
 */
const HASH_LOOKUP_ADVICE =
  "Write a transaction ID as txid:<hash> and a ProTx hash as protx:<hash>.";
/** The refusal of every value before the page names a route: nothing crosses until then. */
const NO_ROUTE = "The lookup type of the field is not set yet.";
/** The refusal of every value of a coin that this build has no lookup of. */
const NO_LOOKUP = "This build has no lookup of the selected coin.";

/** Whether `route` is the advanced Orchard type, which keeps every value as a viewing key. */
export function keepsEveryValue(route: FieldRoute | null): boolean {
  return route?.kind === "dash" && route.dashType === "orchard";
}

/**
 * Whether `route` reads values as Identity lookups, a DPNS name and a HASH160 among them: Auto or
 * Identity.
 */
function readsIdentityLookups(route: FieldRoute | null): boolean {
  return route?.kind === "dash" && (route.dashType === "auto" || route.dashType === "identity");
}

/** Whether `route` is the advanced transaction or masternode type, which reads prefixed hashes. */
function readsHashLookups(route: FieldRoute | null): boolean {
  return route?.kind === "dash" && isCoreHashMode(route.dashType);
}

/**
 * Screens a lookup's whole `text` for private material as the type the fields are read as needs,
 * before any of its values may cross: Auto detection's screen, which reads the text again without
 * its routing prefixes, under Auto and the Identity type, so that the lines of a prefixed viewing
 * key wrapped over the batch join with its first line; a public type's screen; or none in the
 * Advanced Orchard type, whose values are all kept. The page cannot name a weaker one. Where DPNS
 * names are read, the refusal of lines of hex also says how a batch writes one; in the hash types,
 * a refusal says how a hash is written.
 */
export function screenLookupText(route: FieldRoute | null, text: string): void {
  if (keepsEveryValue(route)) return;
  try {
    if (readsIdentityLookups(route)) assertAutoViewerBatchInput(text);
    else assertPublicBatchLookupInput(text);
  } catch (cause) {
    if (
      readsIdentityLookups(route) &&
      cause instanceof Error &&
      cause.message === SPLIT_KEY_MESSAGE
    )
      throw new PrivateMaterialError(`${SPLIT_KEY_MESSAGE} ${BATCH_DPNS_NAME_ADVICE}`);
    if (readsHashLookups(route) && cause instanceof Error && isPrivateMaterialError(cause))
      throw new PrivateMaterialError(`${cause.message} ${HASH_LOOKUP_ADVICE}`);
    throw cause;
  }
}

export class FieldValues {
  readonly #forms: ReadonlyMap<string, LookupForm>;

  /** `forms` are the lookup checks of the build's coins other than Dash. */
  constructor(forms: readonly LookupForm[]) {
    this.#forms = new Map(forms.map((form) => [form.id, form]));
  }

  /**
   * `value` (the single field's text, or a line of the batch: `scope`) as the page may see it while
   * the fields are read as `route` on `network`; `null` keeps every value until the page names a
   * route. A batch line read as an Identity lookup also passes the batch's own Identity check.
   */
  classify(
    route: FieldRoute | null,
    network: ViewerNetwork,
    value: string,
    scope: QueryScope,
  ): QueryFieldValue {
    if (route === null) return { kind: "refused", message: NO_ROUTE, privateMaterial: false };
    if (route.kind === "coin") {
      const form = this.#forms.get(route.coin);
      if (form === undefined)
        return { kind: "refused", message: NO_LOOKUP, privateMaterial: false };
      return checked(value, () => readLookupInput(value, form, network));
    }
    const { dashType } = route;
    // An Orchard-looking value of a public Dash type stays inside too; the page names its shape
    // and asks for the Orchard type instead of refusing it as an invalid address.
    if (dashType === "orchard" || looksLikeAutoOrchardInput(value))
      return { kind: "orchard", shape: orchardInputShape(value) };
    return checked(value, () => {
      const detected =
        dashType === "auto"
          ? detectViewerInput(value, network)
          : assertDashLookupInput(dashType, value, network);
      if (scope === "batch" && detected.mode === "identity")
        normalizeBatchIdentityLookupInput(detected.value);
    });
  }
}

/**
 * What the page may know of `value`, read as `field` under `route`, while it is typed: its kind, an
 * Orchard value's shape, and an Identity lookup's kind where the fields are read as Identity
 * lookups.
 */
export function fieldSummary(
  route: FieldRoute | null,
  value: string,
  field: QueryFieldValue,
): QueryFieldSummary {
  if (field.kind === "orchard") return { kind: "orchard", shape: field.shape };
  if (field.kind === "refused") return { kind: "refused" };
  const identity = route?.kind === "dash" && route.dashType === "identity";
  return { kind: "public", lookup: identity ? normalizeIdentityLookupInput(value).kind : null };
}

/** `value` as public when `check` passes it, else the message of the refusal. */
function checked(value: string, check: () => unknown): QueryFieldValue {
  try {
    check();
    return { kind: "public", value };
  } catch (cause) {
    return {
      kind: "refused",
      message: boundedMessage(cause),
      privateMaterial: isPrivateMaterialError(cause),
    };
  }
}
