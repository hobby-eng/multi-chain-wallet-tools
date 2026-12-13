// Cardano's one provider in the connected tools, Demeter's Blockfrost-compatible API, as the build
// tooling names it: its origin, which a build with Cardano and without Dash pins in its CSP
// (tool-feature-options.mjs), the header that carries the person's key, and the page's field for
// it. The verifiers require these in a build with Cardano and refuse them in one without.
// @help scanner-cardano-key @help viewer-cardano-key
import { CARDANO_FACTS } from "../packages/public-data-providers/src/cardano/cardano-facts.ts";

export const CARDANO_PROVIDER = Object.freeze({
  origin: new URL(CARDANO_FACTS.endpoint).origin,
  host: new URL(CARDANO_FACTS.endpoint).host,
  header: "project_id",
  fieldId: "cardano-provider-key",
});

/**
 * What a Viewer or Scanner artifact shows of Cardano's provider: in the Multi-Chain Edition its host,
 * the key's header, the key's field and the redirect refusal that keeps the header on that host; in
 * the Dash Community Edition none of them, nor the provider's name. `leaks` finds a key in either
 * edition where the reader never puts it: in the host's first label, in a URL's query, or in
 * Demeter's own header, which the reader does not send. Demeter documents no format of its keys, so
 * a key embedded as a bare literal has no shape to find.
 */
export function cardanoArtifactMarkers() {
  return {
    required: [
      CARDANO_PROVIDER.host,
      CARDANO_PROVIDER.header,
      CARDANO_PROVIDER.fieldId,
      'redirect:"error"',
    ],
    forbidden: [
      "Demeter",
      "Blockfrost",
      CARDANO_PROVIDER.host,
      CARDANO_PROVIDER.header,
      CARDANO_PROVIDER.fieldId,
    ],
    leaks: [
      new RegExp(`[0-9A-Za-z_-]\\.${CARDANO_PROVIDER.host.replaceAll(".", "\\.")}`, "u"),
      /project_id=/u,
      /dmtr-api-key/iu,
    ],
  };
}
