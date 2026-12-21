import { afterEach, describe, expect, it, vi } from "vitest";
import type { ShieldedPage } from "@ckd/dash-network/types.js";
import {
  BOUNDARY_SILENCE_LIMIT_MS,
  OrchardBoundaryClient,
  serveShieldedPages,
} from "../src/orchard-boundary-client.js";
import {
  ORCHARD_BOUNDARY_ATTACH,
  ORCHARD_BOUNDARY_READY,
  readBoundaryEvent,
  readPageCommand,
} from "../src/orchard-boundary-protocol.js";
import { THEMES } from "@ckd/ui/theme-switch.js";
import { ShieldedActivityLedger } from "@ckd/dash-network/activity.js";
import { streamShieldedPages } from "@ckd/dash-network/shielded-stream-policy.js";
import { normalizeViewingKey } from "@ckd/dash-network/viewing-key.js";
import { orchardLoopback } from "./orchard-boundary-loopback.js";
import {
  closeBoundaries,
  delivered,
  fixtureNote,
  openPorts,
  page,
  view,
} from "./orchard-boundary-fixture.js";

afterEach(closeBoundaries);

/** A valid presentation of the fields, which the cases change one field of. */
const PRESENT = {
  type: "present",
  queryMode: "single",
  label: "",
  placeholders: { single: "", batch: "" },
  concealed: { single: false, batch: false },
  disabled: false,
  theme: null,
} as const;

describe("the Orchard boundary's protocol", () => {
  it.each([
    ["an unknown command", { type: "export" }],
    ["an extra field", { type: "cancel", key: "ab" }],
    [
      "an unknown network",
      { type: "scan", id: "a", network: "regtest", scope: "single", diagnostics: false },
    ],
    [
      "an unknown key mode",
      { type: "prepare", id: "a", network: "testnet", mode: "spend", scope: "single" },
    ],
    [
      "a prepare that names its own screen",
      { type: "prepare", id: "a", network: "testnet", mode: "none", scope: "batch", guard: "none" },
    ],
    ["a malformed id", { type: "settle", id: "a b" }],
    ["a self-test request without its id", { type: "self-test" }],
    ["a self-test request that names its checks", { type: "self-test", id: "a", checks: [] }],
    ["a route of no known kind", { type: "route", route: { kind: "all" }, network: "mainnet" }],
    [
      "a route to a coin id the Viewer never names",
      { type: "route", route: { kind: "coin", coin: "Bitcoin Core" }, network: "mainnet" },
    ],
    [
      "a Dash route with an extra field",
      {
        type: "route",
        route: { kind: "dash", dashType: "auto", keepAll: true },
        network: "mainnet",
      },
    ],
    [
      "an oversized label",
      {
        type: "present",
        queryMode: "single",
        label: "x".repeat(513),
        placeholders: { single: "", batch: "" },
        concealed: { single: false, batch: false },
        disabled: false,
        theme: null,
      },
    ],
    ["a theme the pages do not have", { ...PRESENT, theme: "sepia" }],
    ["no theme", Object.fromEntries(Object.entries(PRESENT).filter(([key]) => key !== "theme"))],
    ["a theme that is a number", { ...PRESENT, theme: 1 }],
    ["a theme that is a list", { ...PRESENT, theme: ["dark"] }],
    ["no object", "cancel"],
  ])("refuses a page command with %s", (_label, command) => {
    expect(() => readPageCommand(command)).toThrow();
  });

  it.each([...THEMES, null])("passes the fields the theme %s unchanged", (theme) => {
    const command = { ...PRESENT, theme };
    expect(readPageCommand(command)).toEqual(command);
  });

  const noBatch = { lines: 0, orchard: false };
  it.each([
    ["an unknown event", { type: "key", hex: "ab" }],
    [
      "a value on an input event",
      { type: "input", single: { kind: "public", lookup: null, value: "ab" }, batch: noBatch },
    ],
    [
      "batch lines on an input event",
      {
        type: "input",
        single: null,
        batch: [{ kind: "public", value: "ab", id: "query-1", line: 1 }],
      },
    ],
    [
      "a refusal's message on an input event",
      { type: "input", single: { kind: "refused", message: "x" }, batch: noBatch },
    ],
    [
      "an unknown shape",
      { type: "input", single: { kind: "orchard", shape: "spend" }, batch: noBatch },
    ],
    [
      "an unknown kind of Identity lookup",
      { type: "input", single: { kind: "public", lookup: "private-key" }, batch: noBatch },
    ],
    [
      "a refusal longer than any message",
      {
        type: "prepared",
        id: "a",
        prepared: [],
        refused: [],
        single: { kind: "refused", message: "x".repeat(4097), privateMaterial: false },
        batch: [],
      },
    ],
    [
      "a batch line id the Viewer never numbers",
      { type: "key-failed", id: "a", refusal: { input: "line-1", message: "x" } },
    ],
    [
      "a negative duration",
      { type: "view", id: "a", call: { method: "addLocalDuration", ms: -1 } },
    ],
    [
      "a view method the page does not offer",
      { type: "view", id: "a", call: { method: "showError", text: "x" } },
    ],
    [
      "a self-test answer without its request's id",
      { type: "self-tested", passed: true, checks: [], message: "" },
    ],
    [
      "a self-test answer whose checks are no list",
      { type: "self-tested", id: "a", passed: true, checks: "all", message: "" },
    ],
    [
      "a self-test answer with a failure longer than any message",
      { type: "self-tested", id: "a", passed: false, checks: [], message: "x".repeat(4097) },
    ],
  ])("refuses a boundary event with %s", (_label, event) => {
    expect(() => readBoundaryEvent(event)).toThrow();
  });

  it("runs the Orchard known answers again when the page asks, and names a failure", async () => {
    const vector = { passed: true as const, checks: ["Orchard ZIP-32 vector"], durationMs: 1 };
    const runOrchardRuntimeSelfTest = vi
      .fn()
      .mockReturnValueOnce(vector)
      .mockReturnValueOnce(vector)
      .mockImplementationOnce(() => {
        throw new Error("Dash Orchard WASM does not match the fixed ZIP-32 browser vector.");
      });
    const loopback = orchardLoopback(
      { single: "", batch: "" },
      {
        ShieldedActivityLedger,
        normalizeViewingKey,
        assertCanonicalViewingKey: () => {},
        scanEncryptedPage: () => [],
        streamShieldedPages,
        pageSize: 2048,
        emptyConfirmations: 2,
        maxPagesPerScan: 16,
        yieldTurn: async () => {},
        runOrchardRuntimeSelfTest,
      },
      () => ({
        connect: async () => {},
        fetchPage: async () => {
          throw new Error("No pool page is asked in this test.");
        },
      }),
    );
    try {
      expect(await loopback.client.selfTest()).toMatchObject({ passed: true });
      expect(await loopback.client.rerunSelfTest()).toEqual({
        passed: true,
        checks: ["Orchard ZIP-32 vector"],
        message: "",
      });
      expect(await loopback.client.rerunSelfTest()).toEqual({
        passed: false,
        checks: [],
        message: "Dash Orchard WASM does not match the fixed ZIP-32 browser vector.",
      });
      expect(runOrchardRuntimeSelfTest).toHaveBeenCalledTimes(3);
      // Only the names of the checks and the failure's message crossed.
      expect(
        loopback.messages.filter(
          (message) => (message as { type?: unknown }).type === "self-tested",
        ),
      ).toEqual([
        { type: "self-tested", id: "viewer-1", passed: true, checks: vector.checks, message: "" },
        {
          type: "self-tested",
          id: "viewer-2",
          passed: false,
          checks: [],
          message: "Dash Orchard WASM does not match the fixed ZIP-32 browser vector.",
        },
      ]);
    } finally {
      loopback.close();
    }
  });

  it("answers the pool pages a scan asks for on the network port and refuses every other request", async () => {
    const channel = new MessageChannel();
    // The page asked for a scan of Testnet alone.
    serveShieldedPages(
      channel.port1,
      () => ({ connect: async () => {}, fetchPage: async () => page([fixtureNote()]) }),
      () => new Set(["testnet"]),
    );
    const answers: Array<{ id: string; ok: boolean; error?: string }> = [];
    channel.port2.addEventListener("message", (event) => answers.push(event.data));
    channel.port2.start();
    const invoke = (id: string, operation: string, payload: object) =>
      channel.port2.postMessage({ type: "invoke", request: { id, operation, payload } });
    const shielded = (id: string, startPosition: string, count: number) =>
      invoke(id, "shielded.page", { network: "testnet", startPosition, count });
    invoke("a", "core.address-info", { network: "testnet", addresses: ["x"] });
    invoke("b", "shielded.page", { network: "testnet", startPosition: "0", count: 2048, key: "x" });
    shielded("c", "0", 2048);
    shielded("d", "4096", 2048);
    // A count, a position off the page grid, or one past the scan's page ceiling would let code in
    // the frame choose bits to pass to the provider.
    shielded("e", "0", 2047);
    shielded("f", "2049", 2048);
    shielded("g", (4096n * 2048n).toString(), 2048);
    shielded("h", "99999999999999999999", 2048);
    // The network of a scan the page did not ask for would be one more bit to choose.
    invoke("i", "shielded.page", { network: "mainnet", startPosition: "0", count: 2048 });
    await vi.waitFor(() => expect(answers).toHaveLength(9));
    const byId = new Map(answers.map((answer) => [answer.id, answer]));
    expect(byId.get("a")).toEqual({
      id: "a",
      ok: false,
      error: "Network request operation is not supported by this build.",
    });
    expect(byId.get("b")).toEqual({
      id: "b",
      ok: false,
      error: "Network request payload contains unsupported fields.",
    });
    for (const id of ["c", "d"]) expect(byId.get(id)).toMatchObject({ ok: true });
    for (const id of ["e", "f", "g", "h", "i"])
      expect(byId.get(id)).toEqual({
        id,
        ok: false,
        error: "The Orchard boundary asked for a pool page that no scan reads.",
      });
    channel.port1.close();
    channel.port2.close();
  });
});

describe("the page's requests to the Orchard boundary", () => {
  /** A client whose boundary is a bare port: the test answers for the boundary. */
  function bareClient(
    createSource = () => ({ connect: async () => {}, fetchPage: async () => page([]) }),
  ) {
    const control = new MessageChannel();
    const network = new MessageChannel();
    const client = new OrchardBoundaryClient(control.port1, network.port1, createSource);
    const commands: Array<Record<string, unknown>> = [];
    control.port2.addEventListener("message", (event) => commands.push(event.data));
    control.port2.start();
    openPorts.push(control.port1, control.port2, network.port1, network.port2);
    return { client, commands, control: control.port2, network: network.port2 };
  }

  it("fails a request whose answer the page refuses, instead of waiting for it", async () => {
    const { client, commands, control } = bareClient();
    const settle = client.settle();
    await delivered();
    const id = commands.find(({ type }) => type === "settle")!.id;
    control.postMessage({
      type: "failed",
      id,
      message: "x".repeat(5000),
      privateMaterial: false,
      aborted: false,
    });
    await expect(settle).rejects.toThrow(
      "The Orchard boundary sent an answer the page does not accept.",
    );
  });

  it("fails a request the boundary leaves without an answer for its silence limit, at the limit, and cancels it there", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { client, commands } = bareClient();
    const scan = client.scanSingle("testnet", view());
    let failure: unknown;
    scan.catch((cause: unknown) => (failure = cause));
    await vi.advanceTimersByTimeAsync(BOUNDARY_SILENCE_LIMIT_MS - 1);
    await delivered();
    expect(failure).toBeUndefined();
    expect(commands.map(({ type }) => type)).toEqual(["scan"]);
    await vi.advanceTimersByTimeAsync(1);
    expect(failure).toMatchObject({
      message: expect.stringContaining("did not answer within 60 seconds"),
    });
    // The page tells the boundary that it gave up: the scan stops there and its key is dropped.
    await vi.advanceTimersByTimeAsync(0);
    await delivered();
    expect(commands.map(({ type }) => type)).toEqual(["scan", "cancel"]);
  });

  it("keeps the full self-test's rerun waiting for its answer across a Clear and a Cancel", async () => {
    const { client, commands, control } = bareClient();
    const rerun = client.rerunSelfTest();
    // Clear and Cancel end lookups only: the rerun reads no field, and the boundary answers it.
    client.clear();
    client.cancel();
    await delivered();
    const id = commands.find(({ type }) => type === "self-test")!.id;
    control.postMessage({
      type: "self-tested",
      id,
      passed: true,
      checks: ["Orchard"],
      message: "",
    });
    await expect(rerun).resolves.toEqual({ passed: true, checks: ["Orchard"], message: "" });
    expect(commands.map(({ type }) => type)).toEqual(["self-test", "clear", "cancel"]);
  });

  it("fails a full self-test rerun left without an answer at the silence limit, with its own message and no cancel", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { client, commands } = bareClient();
    const rerun = client.rerunSelfTest();
    let failure: unknown;
    rerun.catch((cause: unknown) => (failure = cause));
    await vi.advanceTimersByTimeAsync(BOUNDARY_SILENCE_LIMIT_MS - 1);
    expect(failure).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(failure).toMatchObject({
      message:
        "The lookup field did not answer the full self-test within 60 seconds. Reload the Viewer and run it again.",
    });
    // No lookup or scan ran, so the boundary is told nothing.
    await vi.advanceTimersByTimeAsync(0);
    await delivered();
    expect(commands.map(({ type }) => type)).toEqual(["self-test"]);
  });

  it("takes the next request's answer after a silence, as the silence's message says", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { client, commands, control } = bareClient();
    const scan = client.scanSingle("testnet", view());
    let failure: unknown;
    scan.catch((cause: unknown) => (failure = cause));
    await vi.advanceTimersByTimeAsync(BOUNDARY_SILENCE_LIMIT_MS);
    // The silence ends this request alone: the boundary stays linked, and no reload is needed.
    expect(failure).toMatchObject({
      message:
        "The lookup field did not answer within 60 seconds, so this lookup or scan was stopped. Try it again, and reload the Viewer if the field stays silent.",
    });
    const settle = client.settle();
    await delivered();
    const id = commands.find(({ type }) => type === "settle")!.id;
    control.postMessage({ type: "settled", id });
    await delivered();
    await expect(settle).resolves.toBeUndefined();
    expect(commands.map(({ type }) => type)).toEqual(["scan", "cancel", "settle"]);
  });

  it("counts no silence while the page still fetches a pool page for the boundary", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let answerPage: (value: ShieldedPage) => void = () => {};
    const { client, network } = bareClient(() => ({
      connect: async () => {},
      fetchPage: () => new Promise<ShieldedPage>((resolve) => (answerPage = resolve)),
    }));
    const scan = client.scanSingle("testnet", view());
    let failure: unknown;
    scan.catch((cause: unknown) => (failure = cause));
    network.start();
    network.postMessage({
      type: "invoke",
      request: {
        id: "page",
        operation: "shielded.page",
        payload: { network: "testnet", startPosition: "0", count: 2048 },
      },
    });
    await delivered();
    await vi.advanceTimersByTimeAsync(3 * BOUNDARY_SILENCE_LIMIT_MS);
    expect(failure).toBeUndefined();
    // Once the page answered, the boundary's silence counts from then.
    answerPage(page([]));
    await delivered();
    await vi.advanceTimersByTimeAsync(BOUNDARY_SILENCE_LIMIT_MS - 1);
    expect(failure).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(failure).toBeInstanceOf(Error);
  });

  it("fails every pending and later request once another document announces itself in the frame", async () => {
    const parent = new EventTarget();
    const frameWindow = { postMessage: vi.fn() };
    vi.stubGlobal("window", parent);
    const client = OrchardBoundaryClient.attach(
      { contentWindow: frameWindow } as unknown as HTMLIFrameElement,
      () => ({ connect: async () => {}, fetchPage: async () => page([]) }),
    );
    const announce = (document: string): void => {
      parent.dispatchEvent(
        Object.assign(new Event("message"), {
          source: frameWindow,
          data: { type: ORCHARD_BOUNDARY_READY, document },
        }),
      );
    };
    announce("first-document");
    const [, , ports] = frameWindow.postMessage.mock.calls.find(
      ([message]) => (message as { type: string }).type === ORCHARD_BOUNDARY_ATTACH,
    )!;
    const [control] = ports as MessagePort[];
    openPorts.push(...(ports as MessagePort[]));
    // The boundary's end of the control port answers settle, as the session does.
    control!.onmessage = (event: MessageEvent<{ type: string; id: string }>) => {
      if (event.data.type === "settle")
        control!.postMessage({ type: "settled", id: event.data.id });
    };
    // The same document announces itself again when it answers the page's hello: nothing changes.
    announce("first-document");
    await expect(client.settle()).resolves.toBeUndefined();
    control!.onmessage = null;
    const settle = client.settle();
    // A reload of the frame: a new document announces itself, without the page's ports.
    announce("second-document");
    await expect(settle).rejects.toThrow("The lookup field reloaded");
    await expect(client.settle()).rejects.toThrow("The lookup field reloaded");
  });
});
