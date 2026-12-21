// The Bitcoin providers that a Viewer build names and its CSP admits, against the endpoints the
// Bitcoin service asks, fallbacks included (AUD-042-DOC001).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BITCOIN_BLOCKCYPHER_ENDPOINTS,
  BITCOIN_ENDPOINTS,
  BITCOIN_MAINNET_BALANCE_ENDPOINT,
  BITCOIN_MAINNET_MULTIADDR_ENDPOINT,
} from "@ckd/public-data-providers/bitcoin-service.js";
import {
  activityProviderSummary,
  applyActivityCoinTemplate,
} from "./activity-viewer-composition.mjs";
import { BITCOIN_PROVIDERS } from "./bitcoin-providers.mjs";
import { BUILD_PROFILES } from "./build-profiles.mjs";
import { parseToolFeatureOptions, selectedProviderOrigins } from "./tool-feature-options.mjs";

const BITCOIN_ONLY = parseToolFeatureOptions("activity-viewer", BUILD_PROFILES["multi-chain"], [
  "--coins",
  "bitcoin",
]);
const originOf = (url) => new URL(url).origin;
/** The origins of the table's providers of `role`. */
const origins = (role) =>
  new Set(
    BITCOIN_PROVIDERS.filter((provider) => provider.role === role).map(({ origin }) => origin),
  );

describe("the Bitcoin providers of a connected build", () => {
  it("are the hosts the service asks for balances and, with their fallbacks, for history", () => {
    expect(origins("balances")).toEqual(
      new Set(
        [
          BITCOIN_MAINNET_BALANCE_ENDPOINT,
          BITCOIN_MAINNET_MULTIADDR_ENDPOINT,
          ...Object.values(BITCOIN_BLOCKCYPHER_ENDPOINTS),
        ].map(originOf),
      ),
    );
    // The Esplora APIs serve history, and balances when the batch providers fail.
    for (const endpoints of Object.values(BITCOIN_ENDPOINTS))
      expect(
        BITCOIN_PROVIDERS.filter(({ role }) => role === "history").map(({ label, origin }) => ({
          label,
          origin,
        })),
      ).toEqual(endpoints.map(({ label, url }) => ({ label, origin: originOf(url) })));
  });

  it("are the origins that a Bitcoin-only build may reach", () => {
    expect(new Set(selectedProviderOrigins(BITCOIN_ONLY))).toEqual(
      new Set(BITCOIN_PROVIDERS.map(({ origin }) => origin)),
    );
  });

  it("are all named in a Bitcoin-only Viewer, which named one of four", () => {
    expect(activityProviderSummary(BITCOIN_ONLY)).toBe(
      "Bitcoin: balances from Blockchain.com and BlockCypher, history and fallback from Blockstream.info and Mempool.space",
    );
    const page = applyActivityCoinTemplate(
      readFileSync(new URL("../apps/activity-viewer/src/index.html", import.meta.url), "utf8"),
      BITCOIN_ONLY,
    );
    // The privacy note sends each address to those providers, named at the foot of the page.
    expect(page).toContain(
      "This viewer sends each locally validated public address only to the fixed public data providers listed below.",
    );
    expect(page).toContain(
      `<strong>Public data providers:</strong> ${activityProviderSummary(BITCOIN_ONLY)}.`,
    );
  });
});
