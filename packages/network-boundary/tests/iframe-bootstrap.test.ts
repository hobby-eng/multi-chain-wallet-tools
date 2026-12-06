import { describe, expect, it, vi } from "vitest";
import { bootstrapIsolatedBoundary } from "../src/iframe-bootstrap.js";
import { RECOVERY_VAULT_CHANNEL } from "../src/iframe-protocol.js";

/** A frame that records its srcdoc and the messages its document is sent. */
function fakeFrame() {
  const postMessage = vi.fn();
  const frame = Object.assign(new EventTarget(), { srcdoc: "", contentWindow: { postMessage } });
  return { frame: frame as unknown as HTMLIFrameElement, postMessage };
}

describe("the opaque frame's bootstrap", () => {
  it("transfers the network port and the shell link's port, in that order, when the frame loads", () => {
    const { frame, postMessage } = fakeFrame();
    const network = new MessageChannel();
    const shell = new MessageChannel();
    bootstrapIsolatedBoundary(
      frame,
      "<p>vault</p>",
      { network: network.port2, shell: shell.port2 },
      () => {},
    );
    expect(frame.srcdoc).toBe("<p>vault</p>");
    expect(postMessage).not.toHaveBeenCalled();
    frame.dispatchEvent(new Event("load"));
    frame.dispatchEvent(new Event("load"));
    expect(postMessage.mock.calls).toEqual([
      [{ type: RECOVERY_VAULT_CHANNEL }, "*", [network.port2, shell.port2]],
    ]);
    for (const { port1, port2 } of [network, shell]) {
      port1.close();
      port2.close();
    }
  });

  it("closes both ports when the page goes before the frame loads", () => {
    const { frame, postMessage } = fakeFrame();
    const network = new MessageChannel();
    const shell = new MessageChannel();
    const closed: string[] = [];
    network.port2.close = () => closed.push("network");
    shell.port2.close = () => closed.push("shell");
    const bootstrap = bootstrapIsolatedBoundary(
      frame,
      "<p>vault</p>",
      { network: network.port2, shell: shell.port2 },
      () => {},
    );
    bootstrap.stop();
    frame.dispatchEvent(new Event("load"));
    expect(closed).toEqual(["network", "shell"]);
    expect(postMessage).not.toHaveBeenCalled();
    network.port1.close();
    shell.port1.close();
  });
});
