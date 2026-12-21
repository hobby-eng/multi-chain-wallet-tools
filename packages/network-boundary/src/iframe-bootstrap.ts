import { RECOVERY_VAULT_CHANNEL } from "./protocol.js";

/**
 * A workspace frame being loaded by bootstrapIsolatedBoundary. stop() detaches it and closes both
 * ports when they were not yet delivered.
 */
export interface IsolatedBoundaryBootstrap {
  stop(): void;
}

/** The two ports an opaque-origin workspace receives when it loads. */
export interface IsolatedBoundaryPorts {
  /** The narrow network channel to the Network Worker. */
  readonly network: MessagePort;
  /** The link to the shell: height reports, export requests and their results, failures. */
  readonly shell: MessagePort;
}

/**
 * Loads an opaque-origin workspace and gives it only its two MessagePorts, which the shell trusts
 * instead of any window message. The iframe's CSP remains responsible for denying direct network
 * and worker access; this helper deliberately grants no other capability.
 */
export function bootstrapIsolatedBoundary(
  frame: HTMLIFrameElement,
  html: string,
  ports: IsolatedBoundaryPorts,
  onError: (cause: unknown) => void,
): IsolatedBoundaryBootstrap {
  let delivered = false;
  let closed = false;
  const deliver = (): void => {
    if (delivered) return;
    if (closed) throw new Error("The isolated boundary channel was closed before delivery.");
    const target = frame.contentWindow;
    if (target === null)
      throw new Error("The browser did not create the isolated boundary document.");
    delivered = true;
    target.postMessage({ type: RECOVERY_VAULT_CHANNEL }, "*", [ports.network, ports.shell]);
  };
  const onLoad = (): void => {
    try {
      deliver();
    } catch (cause) {
      onError(cause);
    }
  };
  frame.addEventListener("load", onLoad);
  frame.srcdoc = html;
  return {
    stop(): void {
      frame.removeEventListener("load", onLoad);
      // Release the untransferred endpoints if unload wins the readiness race.
      if (!delivered && !closed) {
        closed = true;
        ports.network.close();
        ports.shell.close();
      }
    },
  };
}
