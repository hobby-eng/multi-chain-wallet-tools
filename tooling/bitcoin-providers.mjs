// Bitcoin's public providers in the connected tools, as the build tooling names them: their origins,
// which a build with Bitcoin and without Dash pins in its CSP (tool-feature-options.mjs), and the
// Viewer's provider line, which names each with what it reads (activity-viewer-composition.mjs).

/**
 * Each provider with what the Bitcoin service asks it for
 * (packages/public-data-providers/src/bitcoin-service.ts): the batch providers for balances, and
 * the Esplora APIs for history and for balances when the batch providers fail. Deliberate copy of
 * the service's endpoints, which tooling cannot import, since the service's modules need the
 * bundler's aliases; bitcoin-providers.test.mjs keeps both in step (AUD-042-DOC001).
 */
export const BITCOIN_PROVIDERS = Object.freeze(
  [
    { label: "Blockstream.info", origin: "https://blockstream.info", role: "history" },
    { label: "Mempool.space", origin: "https://mempool.space", role: "history" },
    { label: "Blockchain.com", origin: "https://blockchain.info", role: "balances" },
    { label: "BlockCypher", origin: "https://api.blockcypher.com", role: "balances" },
  ].map((provider) => Object.freeze(provider)),
);
