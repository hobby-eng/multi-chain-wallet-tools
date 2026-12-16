// The vault's second module, after the other transports leave its realm (remove-transports.ts):
// its own ways to write the clipboard leave it too (vault-clipboard.ts).
import { removeVaultClipboard } from "./vault-clipboard.js";

removeVaultClipboard(globalThis as unknown as Parameters<typeof removeVaultClipboard>[0]);
