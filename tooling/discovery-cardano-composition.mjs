// Cardano in a composed Discovery Scanner (tooling/discovery-composition.mjs): its seed adapter and
// startup check in the vault, its two operations in the Network Worker with one Blockfrost reader,
// the vault's field of the person's provider key, and the modules a build without Cardano refuses.
import { resolve } from "node:path";
import { CARDANO_PROVIDER } from "./cardano-provider.mjs";

/** Cardano's seed adapter; the policy admits Cardano with seed discovery only. */
export const CARDANO_SEED_ADAPTER = Object.freeze([
  "CARDANO_SEED_RECOVERY_ADAPTER",
  "apps/discovery-scanner/src/coins/cardano/seed.ts",
]);

/** Cardano's scan checks its own stake keys against the Deriver's rows of the same phrase. */
export const CARDANO_SELF_TEST = Object.freeze([
  "runCardanoScanSelfTest",
  "apps/discovery-scanner/src/coins/cardano/self-test.ts",
]);

/** The modules of Cardano, which a Scanner bundle without Cardano must not hold. */
export const CARDANO_DISCOVERY_MARKERS = Object.freeze([
  "/discovery-scanner/src/coins/cardano/",
  "/public-data-providers/src/cardano/",
  "/coin-protocols/src/coins/cardano/",
]);

const stakeService = (root) =>
  JSON.stringify(resolve(root, "packages/public-data-providers/src/cardano/stake-service.ts"));

/**
 * The Network Worker's Cardano service: one Blockfrost reader for every scan the worker serves,
 * so one pace and its stops hold across scans: a 402 stops only that project ID, a 418 every read.
 */
export function cardanoNetworkService(root) {
  return {
    imports: [`import { CardanoStakeService } from ${stakeService(root)};`],
    setup: ["const cardano = new CardanoStakeService();"],
    methods: [
      "cardanoStakeAccounts(network, stakeAddresses, key, signal) { return cardano.stakeAccounts(network, stakeAddresses, key, signal); }",
      "cardanoStakeAccountDetail(network, stakeAddress, key, signal) { return cardano.stakeAccountDetail(network, stakeAddress, key, signal); }",
    ],
  };
}

/**
 * The validators and dispatch of Cardano's two operations. The payload's provider key is checked
 * for its shape before any request and reaches the service as a ProviderKey, which no text or JSON
 * shows.
 */
export function cardanoNetworkRuntime(root) {
  return {
    imports: [
      `import { payloadProviderKey, validateCardanoStakeAccountDetailPayload, validateCardanoStakeAccountsPayload } from ${stakeService(root)};`,
    ],
    validators: [
      `'cardano.stake-accounts': validateCardanoStakeAccountsPayload`,
      `'cardano.stake-account-detail': validateCardanoStakeAccountDetailPayload`,
    ],
    cases: [
      `case 'cardano.stake-accounts': return service.cardanoStakeAccounts(request.payload.network, request.payload.stakeAddresses, payloadProviderKey(request.payload.providerKey), signal);`,
      `case 'cardano.stake-account-detail': return service.cardanoStakeAccountDetail(request.payload.network, request.payload.stakeAddress, payloadProviderKey(request.payload.providerKey), signal);`,
    ],
  };
}

/**
 * The vault page `template` without the field of the person's Cardano provider key, in a build
 * without Cardano; `remove` drops one balanced element.
 */
export function removeUnselectedKeyFields(template, options, remove) {
  if (options.hasCoin("cardano")) return template;
  return remove(
    template,
    new RegExp(`<div\\b[^>]*id=["']${CARDANO_PROVIDER.fieldId}-block["'][^>]*>`, "iu"),
  );
}
