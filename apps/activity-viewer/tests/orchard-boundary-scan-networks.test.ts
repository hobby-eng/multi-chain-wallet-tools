// The page's end of the Orchard boundary serves a pool page only on the network of a scan it asked
// for and has not seen end: the frame cannot choose the network, or ask for pages outside a scan.
import { afterEach, describe, expect, it, vi } from "vitest";
import { OrchardBoundaryClient } from "../src/orchard-boundary-client.js";
import type { PageCommand } from "../src/orchard-boundary-protocol.js";
import { closeBoundaries, openPorts, page, view } from "./orchard-boundary-fixture.js";

afterEach(closeBoundaries);

/** A client whose frame end the test plays: it reads the page's commands and asks for pages. */
function playedFrame() {
  const control = new MessageChannel();
  const network = new MessageChannel();
  openPorts.push(control.port1, control.port2, network.port1, network.port2);
  const fetched: string[] = [];
  const client = new OrchardBoundaryClient(control.port1, network.port1, (name) => ({
    connect: async () => {},
    fetchPage: async (position) => {
      fetched.push(`${name}@${position}`);
      return page([]);
    },
  }));
  const commands: PageCommand[] = [];
  control.port2.addEventListener("message", (event: MessageEvent<PageCommand>) =>
    commands.push(event.data),
  );
  control.port2.start();
  const answers = new Map<string, { ok: boolean }>();
  network.port2.addEventListener("message", (event: MessageEvent<{ id: string; ok: boolean }>) =>
    answers.set(event.data.id, event.data),
  );
  network.port2.start();
  let sequence = 0;
  /** Asks for the first pool page of `name` as the frame would; whether the page served it. */
  const ask = async (name: "mainnet" | "testnet"): Promise<boolean> => {
    sequence += 1;
    const id = `page-${sequence}`;
    network.port2.postMessage({
      type: "invoke",
      request: {
        id,
        operation: "shielded.page",
        payload: { network: name, startPosition: "0", count: 2048 },
      },
    });
    await vi.waitFor(() => expect(answers.has(id)).toBe(true));
    return answers.get(id)?.ok === true;
  };
  /** The last command of `type` the page sent. */
  const sent = async (type: PageCommand["type"]): Promise<Extract<PageCommand, { id: string }>> => {
    await vi.waitFor(() => expect(commands.some((command) => command.type === type)).toBe(true));
    const command = commands.filter((candidate) => candidate.type === type).at(-1);
    if (command === undefined || !("id" in command)) throw new Error(`No ${type} command.`);
    return command;
  };
  return { client, control: control.port2, fetched, ask, sent };
}

describe("the networks of the page's pending scans", () => {
  it("serves a pool page only while a scan of its network is pending", async () => {
    const frame = playedFrame();
    expect(await frame.ask("testnet")).toBe(false);
    // A prepare names a network too, but reads no page.
    const preparing = frame.client.prepare("testnet", "none", "single").catch(() => {});
    const prepare = await frame.sent("prepare");
    expect(await frame.ask("testnet")).toBe(false);
    frame.control.postMessage({
      type: "failed",
      id: prepare.id,
      message: "Refused.",
      privateMaterial: false,
      aborted: false,
    });
    await preparing;

    const scan = frame.client.scanSingle("testnet", view());
    const scanCommand = await frame.sent("scan");
    expect(await frame.ask("testnet")).toBe(true);
    expect(await frame.ask("mainnet")).toBe(false);
    frame.control.postMessage({
      type: "scanned",
      id: scanCommand.id,
      complete: true,
      snapshots: [],
    });
    await expect(scan).resolves.toBeUndefined();
    expect(await frame.ask("testnet")).toBe(false);
    expect(frame.fetched).toEqual(["testnet@0"]);
  });

  it("stops serving a scan's network once Cancel ends the scan", async () => {
    const frame = playedFrame();
    const scan = frame.client.scanSingle("mainnet", view());
    await frame.sent("scan");
    expect(await frame.ask("mainnet")).toBe(true);
    frame.client.cancel();
    await expect(scan).rejects.toMatchObject({ name: "AbortError" });
    expect(await frame.ask("mainnet")).toBe(false);
    expect(frame.fetched).toEqual(["mainnet@0"]);
  });
});
