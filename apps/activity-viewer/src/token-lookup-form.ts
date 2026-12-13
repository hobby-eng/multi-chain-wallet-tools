// The lookup check of a stablecoin (USDT, USDC), from a module that makes no request: its activity
// adapter takes it from here, and a build with Dash composes the same check into the Orchard
// boundary (tooling/activity-viewer-composition.mjs), which runs it on every typed value before the
// page may see it. A value is one of the token's when the address form of at least one of its
// networks reads it; the lookup then reads every network whose form reads it.
import {
  tokenLookupOf,
  type TokenAddressForm,
} from "@ckd/public-data-providers/tokens/token-address-form.js";
import type { LookupForm } from "./lookup-input.js";

/** One network of a token as its lookup reads it: its id and its address form. */
export interface TokenLookupNetwork {
  readonly network: string;
  readonly form: TokenAddressForm;
}

/**
 * The lookup check of the token `token` (its id and label) on `networks`: a value in the canonical
 * form of the first network whose form reads it, or a refusal that does not repeat the value.
 */
export function tokenLookupForm(
  token: { readonly id: string; readonly label: string },
  networks: readonly TokenLookupNetwork[],
): LookupForm {
  return {
    id: token.id,
    normalize: (value) => {
      for (const { form } of networks) {
        const canonical = tokenLookupOf(form, value);
        if (canonical !== null) return canonical;
      }
      throw new Error(
        `Enter public addresses of a ${token.label} network only, in that network's own form.`,
      );
    },
  };
}
