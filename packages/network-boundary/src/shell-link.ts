// The opaque frame's link to the shell that framed it: the second MessagePort that the shell
// transfers with the network port when the frame's document loads. Height reports and export
// requests go to the shell over it, and export results and a failure of the network side come back.
// The shell reads no window message at all, so a document that the frame might hold instead of the
// one it loaded, which never received the port, can neither export nor be answered.

/** The frame's end of the shell link: messages wait for the port, handlers see every object. */
class ShellLink {
  #port: MessagePort | undefined;
  readonly #pending: object[] = [];
  readonly #handlers: ((data: Record<string, unknown>) => void)[] = [];

  attach(port: MessagePort): void {
    if (this.#port !== undefined) throw new Error("The shell link is already attached.");
    this.#port = port;
    port.onmessage = (event: MessageEvent<unknown>) => {
      if (typeof event.data !== "object" || event.data === null) return;
      for (const handle of this.#handlers) handle(event.data as Record<string, unknown>);
    };
    for (const message of this.#pending.splice(0)) port.postMessage(message);
  }

  post(message: object): void {
    if (this.#port === undefined) this.#pending.push(message);
    else this.#port.postMessage(message);
  }

  listen(handle: (data: Record<string, unknown>) => void): void {
    this.#handlers.push(handle);
  }
}

const link = new ShellLink();

/** Gives the link its port, once: the frame's channel message carries it beside the network port. */
export function attachShellPort(port: MessagePort): void {
  link.attach(port);
}

/** Sends `message` to the shell; before the port arrives it waits, in order. */
export function postToShell(message: object): void {
  link.post(message);
}

/** Calls `handle` with every object the shell sends over the link from now on. */
export function onShellMessage(handle: (data: Record<string, unknown>) => void): void {
  link.listen(handle);
}
