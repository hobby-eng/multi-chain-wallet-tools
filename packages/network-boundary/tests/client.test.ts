import { afterEach, describe, expect, it, vi } from "vitest";
import { CardanoStakeClient } from "@ckd/public-data-providers/cardano/stake-client.js";
import { RECOVERY_VAULT_CHANNEL } from "../src/iframe-protocol.js";

afterEach(() => vi.unstubAllGlobals());

// EIP-55's own example address.
const ADDRESS = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
// Ledger account 0's stake address of "abandon … about", and a visibly fake project ID.
const STAKE = "stake1uywjy7h05jmhx9y3wzy94td6xz4txynuccgam0zfn800v8qq33z29";
const TEST_KEY = "mainnetTESTONLYTESTONLYTESTONLYTESTONLY";
// The first XRP address of the public "abandon … about" phrase.
const XRP = "rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3";

describe("the vault's network boundary client", () => {
  it("names the coin of evm.accounts and account.states requests by its id, and carries Cardano's key in its payload", async () => {
    // A frame whose parent hands it the network channel, as the isolation shell does.
    const listeners: Array<(event: { source: unknown; data: unknown; ports: unknown[] }) => void> =
      [];
    const parent = {};
    vi.stubGlobal("window", {
      parent,
      addEventListener: (_type: string, listener: (typeof listeners)[number]) =>
        listeners.push(listener),
    });
    const { installNetworkBoundaryListener, recoveryNetworkApi, recoveryNetworkInvoker } =
      await import("../src/client.js");
    installNetworkBoundaryListener();
    const { port1, port2 } = new MessageChannel();
    const shell = new MessageChannel();
    try {
      for (const listener of listeners)
        listener({
          source: parent,
          data: { type: RECOVERY_VAULT_CHANNEL },
          ports: [port1, shell.port2],
        });
      const api = await recoveryNetworkApi();
      const next = () =>
        new Promise<{ type: string; request: { id: string } }>((resolve) =>
          port2.addEventListener("message", (event) => resolve(event.data), { once: true }),
        );
      port2.start();
      let sent = next();
      const reply = api.evmAccounts("base", "mainnet", [ADDRESS]);
      const message = await sent;
      expect(message).toEqual({
        type: "invoke",
        request: {
          id: message.request.id,
          operation: "evm.accounts",
          payload: { network: "mainnet", coin: "base", addresses: [ADDRESS] },
        },
      });
      const value = { chainId: "8453", blockNumber: "1", entries: [] };
      port2.postMessage({ id: message.request.id, ok: true, value });
      await expect(reply).resolves.toEqual(value);
      sent = next();
      const states = api.accountStates("xrp", "mainnet", [XRP]);
      const request = await sent;
      expect(request).toEqual({
        type: "invoke",
        request: {
          id: request.request.id,
          operation: "account.states",
          payload: { network: "mainnet", coin: "xrp", addresses: [XRP] },
        },
      });
      const view = { coin: "xrp", height: null, entries: [] };
      port2.postMessage({ id: request.request.id, ok: true, value: view });
      await expect(states).resolves.toEqual(view);
      // Cardano's provider key is revealed into its payload alone, once per request.
      const key = { reveal: vi.fn(() => TEST_KEY), toString: () => "[Blockfrost project ID]" };
      sent = next();
      // Only builds with Cardano hold the module that asks for its operations.
      const cardano = new CardanoStakeClient(await recoveryNetworkInvoker());
      const accounts = cardano.cardanoStakeAccounts("mainnet", [STAKE], key);
      const asked = await sent;
      expect(asked).toEqual({
        type: "invoke",
        request: {
          id: asked.request.id,
          operation: "cardano.stake-accounts",
          payload: { network: "mainnet", stakeAddresses: [STAKE], providerKey: TEST_KEY },
        },
      });
      expect(key.reveal).toHaveBeenCalledTimes(1);
      // Its answer is checked again against what was asked.
      const account = {
        stakeAddress: STAKE,
        seen: false,
        registered: false,
        controlled: "0",
        withdrawable: "0",
        pool: null,
        drep: null,
      };
      port2.postMessage({ id: asked.request.id, ok: true, value: [account] });
      await expect(accounts).resolves.toEqual([account]);
      sent = next();
      void cardano.cardanoStakeAccountDetail("mainnet", STAKE, key);
      const detail = await sent;
      expect(detail).toMatchObject({
        request: {
          operation: "cardano.stake-account-detail",
          payload: { network: "mainnet", stakeAddress: STAKE, providerKey: TEST_KEY },
        },
      });
      port2.postMessage({ id: detail.request.id, ok: false, error: "Refused." });
    } finally {
      port1.close();
      port2.close();
      shell.port1.close();
      shell.port2.close();
    }
  });
});

describe("the vault's network channel handshake", () => {
  /** A fresh client module in a frame whose parent can hand it a channel; returns the delivery. */
  async function framedClient() {
    vi.resetModules();
    const listeners: Array<(event: { source: unknown; data: unknown; ports: unknown[] }) => void> =
      [];
    const parent = {};
    vi.stubGlobal("window", {
      parent,
      addEventListener: (_type: string, listener: (typeof listeners)[number]) =>
        listeners.push(listener),
    });
    const client = await import("../src/client.js");
    client.installNetworkBoundaryListener();
    const deliver = (ports: MessagePort[]): void => {
      for (const listener of listeners)
        listener({ source: parent, data: { type: RECOVERY_VAULT_CHANNEL }, ports });
    };
    return { api: client.recoveryNetworkApi(), deliver };
  }
  const closing = (port: MessagePort) => vi.spyOn(port, "close");
  const channels: MessageChannel[] = [];
  const channel = (): MessageChannel => {
    const created = new MessageChannel();
    channels.push(created);
    return created;
  };
  afterEach(() => {
    vi.useRealTimers();
    for (const { port1, port2 } of channels.splice(0)) {
      port1.close();
      port2.close();
    }
  });

  it("refuses a channel without its shell link, names it, and closes the port it brought", async () => {
    const { api, deliver } = await framedClient();
    const network = channel().port1;
    const closed = closing(network);
    deliver([network]);
    await expect(api).rejects.toThrow("The vault did not receive its shell link.");
    expect(closed).toHaveBeenCalledOnce();
  });

  it("refuses a channel without any port as one without its network channel", async () => {
    const { api, deliver } = await framedClient();
    deliver([]);
    await expect(api).rejects.toThrow("The vault did not receive its network channel.");
  });

  it("closes the ports of a channel that arrives after the wait for it ended, at the limit", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { api, deliver } = await framedClient();
    let outcome: unknown;
    api.then(
      () => (outcome = "attached"),
      (cause: unknown) => (outcome = cause),
    );
    await vi.advanceTimersByTimeAsync(14_999);
    expect(outcome).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(outcome).toEqual(
      new Error("Timed out while establishing the network boundary channel."),
    );
    const late = [channel().port1, channel().port1];
    const closed = late.map(closing);
    deliver(late);
    for (const spy of closed) expect(spy).toHaveBeenCalledOnce();
  });

  it("takes the first channel and closes the ports of any later one", async () => {
    const { api, deliver } = await framedClient();
    deliver([channel().port1, channel().port1]);
    await expect(api).resolves.toBeDefined();
    const second = [channel().port1, channel().port1];
    const closed = second.map(closing);
    deliver(second);
    for (const spy of closed) expect(spy).toHaveBeenCalledOnce();
  });
});
