// Removes the realm's ways to send besides fetch (transport-removal.ts) from the global scope this
// bundle runs in, before any other module runs. The pages and frames that hold secrets import it
// first: the Deriver's and the Inspector's pages, the Scanner's Secret Vault and the Viewer's Orchard
// boundary. Their policy (`connect-src 'none'`) refuses fetch and the other transports, but no
// directive covers WebRTC, which this removes from their realm. tooling/entry-modules.mjs refuses
// such an entry that imports it later.
import { removeUnlistedTransports } from "./transport-removal.js";

removeUnlistedTransports(globalThis);
