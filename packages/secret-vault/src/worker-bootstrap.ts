import {
  bootstrapIsolatedBoundary,
  type IsolatedBoundaryBootstrap,
  type IsolatedBoundaryPorts,
} from "@ckd/network-boundary/iframe-bootstrap.js";

type VaultBootstrap = IsolatedBoundaryBootstrap;

/**
 * Seed-capable semantic layer over the shared opaque iframe transport. Keeping
 * this wrapper separate lets watch-only builds exclude the Secret Vault package.
 */
export function bootstrapVaultDocument(
  vault: HTMLIFrameElement,
  html: string,
  ports: IsolatedBoundaryPorts,
  onError: (cause: unknown) => void,
): VaultBootstrap {
  return bootstrapIsolatedBoundary(vault, html, ports, onError);
}
