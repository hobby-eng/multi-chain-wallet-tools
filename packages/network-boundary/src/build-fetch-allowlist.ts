// Installs the build's fetch allowlist on the global scope this bundle runs in, and removes the other
// transports from it. A Dash build's Viewer page and Scanner Network Worker import it first, so that
// it runs before any module that could send a request; the build defines __FETCH_ALLOWLIST__ from
// the selected coins' providers. The Scanner's outer shell imports it first in every build, with an
// allowlist that admits no host. tooling/entry-modules.mjs refuses an entry that can fetch in a Dash
// build and imports it later.
import { FetchAllowlist, type FetchAllowlistSpec } from "./fetch-allowlist.js";
import { removeUnlistedTransports } from "./transport-removal.js";

declare const __FETCH_ALLOWLIST__: FetchAllowlistSpec;

new FetchAllowlist(__FETCH_ALLOWLIST__).install(globalThis);
removeUnlistedTransports(globalThis);
