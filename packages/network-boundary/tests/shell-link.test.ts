import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RECOVERY_VAULT_CHANNEL } from "../src/iframe-protocol.js";
import { RECOVERY_NETWORK_FATAL } from "../src/transport-protocol.js";

type ParentListener = (event: { source: unknown; data: unknown; ports: unknown[] }) => void;

const channels: MessageChannel[] = [];

/** A new channel, closed after the test. */
function channel(): MessageChannel {
  const created = new MessageChannel();
  channels.push(created);
  return created;
}

/** The next message `port` receives. */
function next(port: MessagePort): Promise<unknown> {
  return new Promise((resolve) => {
    port.addEventListener("message", (event) => resolve(event.data), { once: true });
    port.start();
  });
}

/** A frame whose parent's window messages reach the returned listeners, as in the vault. */
function frame(): { parent: object; listeners: ParentListener[] } {
  const listeners: ParentListener[] = [];
  const parent = {};
  vi.stubGlobal("window", {
    parent,
    addEventListener: (_type: string, listener: ParentListener) => listeners.push(listener),
  });
  return { parent, listeners };
}

beforeEach(() => vi.resetModules());
afterEach(() => {
  vi.unstubAllGlobals();
  for (const { port1, port2 } of channels.splice(0)) {
    port1.close();
    port2.close();
  }
});

describe("the vault's link to its shell", () => {
  it("sends what was posted before its port arrived, in order, then what comes after", async () => {
    const { attachShellPort, postToShell } = await import("../src/shell-link.js");
    const shell = channel();
    postToShell({ type: "first" });
    postToShell({ type: "second" });
    const received: unknown[] = [];
    shell.port1.onmessage = (event) => received.push(event.data);
    attachShellPort(shell.port2);
    postToShell({ type: "third" });
    await vi.waitFor(() => expect(received).toHaveLength(3));
    expect(received).toEqual([{ type: "first" }, { type: "second" }, { type: "third" }]);
    expect(() => attachShellPort(channel().port2)).toThrow("already attached");
  });

  it("hands the shell's objects to every handler and ignores other values", async () => {
    const { attachShellPort, onShellMessage } = await import("../src/shell-link.js");
    const shell = channel();
    const first: unknown[] = [];
    const second: unknown[] = [];
    onShellMessage((data) => first.push(data));
    onShellMessage((data) => second.push(data));
    attachShellPort(shell.port2);
    shell.port1.postMessage("text");
    shell.port1.postMessage(null);
    shell.port1.postMessage({ type: "result" });
    await vi.waitFor(() => expect(first).toHaveLength(1));
    expect(first).toEqual([{ type: "result" }]);
    expect(second).toEqual([{ type: "result" }]);
  });

  it("refuses a channel message without the shell link's port", async () => {
    const { parent, listeners } = frame();
    const { installNetworkBoundaryListener, recoveryNetworkApi } = await import("../src/client.js");
    installNetworkBoundaryListener();
    const network = channel();
    for (const listener of listeners)
      listener({ source: parent, data: { type: RECOVERY_VAULT_CHANNEL }, ports: [network.port1] });
    await expect(recoveryNetworkApi()).rejects.toThrow("did not receive its shell link");
  });

  it("fails the network client on the shell's failure notice over the link, not a window message", async () => {
    const { parent, listeners } = frame();
    const { installNetworkBoundaryListener, recoveryNetworkApi } = await import("../src/client.js");
    installNetworkBoundaryListener();
    const network = channel();
    const shell = channel();
    for (const listener of listeners)
      listener({
        source: parent,
        data: { type: RECOVERY_VAULT_CHANNEL },
        ports: [network.port1, shell.port2],
      });
    const api = await recoveryNetworkApi();
    const worker = next(network.port2);
    const pending = api.utxoAddresses("mainnet", ["1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH"]);
    await worker;
    // A window message from the parent no longer carries a failure.
    for (const listener of listeners)
      listener({ source: parent, data: { type: RECOVERY_NETWORK_FATAL, message: "x" }, ports: [] });
    shell.port1.postMessage({ type: RECOVERY_NETWORK_FATAL, message: "The worker failed." });
    await expect(pending).rejects.toThrow("The worker failed.");
  });
});
