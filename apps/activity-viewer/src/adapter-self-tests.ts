// The startup known answers of the Viewer's coins besides Dash, run once before any lookup.
import { runPublicInputGuardSelfTest } from "@ckd/secret-boundary/public-input-guard-self-test.js";

/**
 * Runs the known answers of what screens and reads the addresses once, before any lookup: the
 * public-input guard that refuses secret material typed as an address (it runs here too because a
 * build without Dash has no other startup check of it), then every adapter's address checks. The
 * names of the checks that passed, or the reason that keeps lookups closed.
 */
export function adapterSelfTests(
  adapters: readonly { selfTest(): readonly string[] }[],
): { readonly checks: readonly string[] } | { readonly failure: string; readonly cause: unknown } {
  try {
    // Coins that share their address checks (the EVM networks) name them once.
    return {
      checks: [
        ...new Set([
          ...runPublicInputGuardSelfTest(),
          ...adapters.flatMap((adapter) => adapter.selfTest()),
        ]),
      ],
    };
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    return {
      failure: `${reason} Lookups stay closed: do not use this copy of the tool.`,
      cause,
    };
  }
}
