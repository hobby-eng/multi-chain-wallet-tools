// The known answers of the stablecoin entries (USDT, USDC), checked at startup: on each network of
// the build, the entry on its host coin's default variant must reach that variant in the worker
// (its DerivationBranches plan), derive the host's first address of the public phrase
// "abandon … about" (stablecoin-self-test-addresses.json: deliberate copy of the host coins' own
// vectors in packages/verification/src/derivation-self-test-*.ts, which keep them inline;
// tests/stablecoin-self-test.test.ts keeps both in step),
// and keep that address and lose the coin's payment URI when the token labels the result. The build
// passes the addresses of its own host coins only (tooling/key-derivation-composition.mjs). Public
// test data only.
import { hexToBytes } from "@ckd/core/crypto.js";
import { clearDerivationResult } from "@ckd/core/secrets.js";
import { DerivationBranches } from "@ckd/coins/derivation-branches.js";
import type { CoinAdapter } from "@ckd/coins/registry-base.js";
import type { CryptoSelfTestReport } from "@ckd/self-test-types";
import {
  ABANDON_ABOUT_SEED_HEX,
  expectEqual,
  firstAddressOf,
  now,
  resultValue,
} from "../../../../packages/verification/src/helpers.js";
import type { DerivationFunctions } from "./worker-runtime.js";

/** A host coin's known first address, by the coin id, with the variant that derives it. */
export type StablecoinHostAddresses = Readonly<
  Record<string, { readonly adapterId: string; readonly address: string }>
>;

/** The host variant that a token entry's worker requests name, by its branch plan. */
function workerAdapterOf(entry: CoinAdapter): string {
  const [plan] = new DerivationBranches(entry, 0, false).plans;
  if (plan?.workerAdapterId === undefined)
    throw new Error(`Cryptographic self-test failed: ${entry.label} does not reach its host.`);
  return plan.workerAdapterId;
}

/** Whether a labelled result still offers a coin's payment URI on any field. */
function hasPaymentUri(fields: readonly { readonly paymentUriScheme?: string }[]): boolean {
  return fields.some(({ paymentUriScheme }) => paymentUriScheme !== undefined);
}

/**
 * The startup check of the stablecoin entries among `adapters` (the build's registry), with the
 * known addresses of the build's host coins. Every network of every entry must be checked.
 */
export function stablecoinSelfTest(
  adapters: readonly CoinAdapter[],
  hosts: StablecoinHostAddresses,
): (features: DerivationFunctions) => Promise<CryptoSelfTestReport> {
  const known = new Map(Object.values(hosts).map(({ adapterId, address }) => [adapterId, address]));
  return async ({ getRuntimeCoinAdapter }) => {
    const started = now();
    const seed = hexToBytes(ABANDON_ABOUT_SEED_HEX);
    const checks: string[] = [];
    const networks = new Set<string>();
    const checked = new Set<string>();
    try {
      for (const entry of adapters) {
        const token = entry.token;
        if (token === undefined) continue;
        const network = `${entry.group} on ${token.networkName}`;
        networks.add(network);
        const address = known.get(token.hostAdapterId);
        if (address === undefined) continue;
        const host = getRuntimeCoinAdapter(workerAdapterOf(entry));
        const result = await host.derive(firstAddressOf(seed, "mainnet"));
        try {
          token.label(result);
          expectEqual(`${entry.label} address`, resultValue(result, "address"), address);
          const fields = result.rows.flatMap((row) => [...row.basic, ...row.advanced]);
          // The title names the token on its network, as the entry's label begins.
          const named = result.title.startsWith(entry.label.slice(0, entry.label.indexOf(" · ")));
          if (hasPaymentUri(fields) || !named)
            throw new Error(`Cryptographic self-test failed: ${entry.label} labels.`);
        } finally {
          clearDerivationResult(result);
        }
        checked.add(network);
        checks.push(`${network} · ${host.label} address`);
      }
    } finally {
      seed.fill(0);
    }
    const missing = [...networks].filter((network) => !checked.has(network));
    if (missing.length > 0)
      throw new Error(`Cryptographic self-test failed: ${missing.join(", ")} not checked.`);
    return { passed: true, checks, durationMs: Math.round(now() - started) };
  };
}
