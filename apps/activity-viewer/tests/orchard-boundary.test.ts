import { afterEach, describe, expect, it, vi } from "vitest";
import type { ShieldedPage } from "@ckd/dash-network/types.js";
import { BITCOIN_LOOKUP_FORM } from "../src/bitcoin-lookup-form.js";
import {
  BOUNDARY_SILENCE_LIMIT_MS,
  ORCHARD_VALUE_KEPT,
  OrchardBoundaryClient,
  scopeText,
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
  boundary,
  closeBoundaries,
  delivered,
  fixture,
  fixtureNote,
  heldBoundary,
  HEX_PRIVATE_KEY,
  holdsPartOf,
  keyRuns,
  LEGAL_WINNER,
  opened,
  openPorts,
  page,
  PUBLIC_DASH_TYPES,
  transcript,
  view,
  WIF_COMPRESSED,
  WIF_UNCOMPRESSED,
  wrapped,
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

describe("what the page knows of the fields while a person types", () => {
  it("keeps every value of the advanced Orchard type, an OVK's 64 hex included", async () => {
    const ovk = fixture.senderOutgoingViewingKey!;
    const loop = boundary();
    loop.client.selectDashType("orchard", "mainnet");
    // The Advanced type is chosen before a key is typed: the boundary has it by then.
    await loop.client.settle();
    loop.type("single", ovk);
    await loop.client.settle();
    expect(loop.client.singleSummary()).toEqual({ kind: "orchard", shape: "32-byte" });
    expect((await loop.client.prepare("mainnet", "none", "single")).single).toEqual({
      kind: "orchard",
      shape: "32-byte",
    });
    // Leaving that type, by the page's choice or by a page that only pretends to, empties the
    // fields: what was typed as a key is never checked as a public value.
    loop.client.selectDashType("auto", "mainnet");
    await loop.client.settle();
    expect(loop.client.singleSummary()).toBeNull();
    expect(transcript(loop.messages)).not.toContain(ovk);
  });

  it("lets no value cross while a secret is typed one character at a time, or edited", async () => {
    const fvk = fixture.recipientFullViewingKey!;
    const ovk = fixture.senderOutgoingViewingKey!;
    const secrets = [HEX_PRIVATE_KEY, WIF_COMPRESSED, WIF_UNCOMPRESSED, fvk, ovk];
    for (const dashType of PUBLIC_DASH_TYPES) {
      const loop = boundary();
      loop.client.selectDashType(dashType, "mainnet");
      for (const secret of secrets) {
        for (let length = 1; length <= secret.length; length += 1)
          loop.type("single", secret.slice(0, length));
        // Backspace, one character at a time, down to the first character.
        for (let length = secret.length - 1; length >= 1; length -= 1)
          loop.type("single", secret.slice(0, length));
        await loop.client.settle();
      }
      const text = transcript(loop.messages);
      for (const secret of secrets) expect(holdsPartOf(text, secret)).toBe(false);
      // Each field event carries a kind, never a value.
      for (const message of loop.messages as Array<{ type?: string; single?: object | null }>)
        if (message.type === "input" && message.single)
          expect(Object.keys(message.single)).not.toContain("value");
    }
  });

  it("names an Identity lookup's kind while it is typed, not its value", async () => {
    const loop = boundary();
    loop.client.selectDashType("identity", "mainnet");
    for (const [value, lookup] of [
      ["alice.dash", "dpns-name"],
      ["5a7bd0c4d7c3c7d5e1f2a3b4c5d6e7f8091a2b3c", "public-key-hash"],
      ["0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798", "ecdsa-public-key"],
    ] as const) {
      loop.type("single", value);
      await loop.client.settle();
      expect(loop.client.singleSummary()).toEqual({ kind: "public", lookup });
      expect(transcript(loop.messages)).not.toContain(value);
    }
  });
});

describe("what crosses when a lookup starts", () => {
  it("finds the fixture's note while no port message carries a typed key", async () => {
    const fvk = fixture.recipientFullViewingKey!;
    const ovk = fixture.senderOutgoingViewingKey!;
    const loop = boundary();
    loop.client.selectDashType("auto", "testnet");
    loop.type("single", fvk);
    loop.type("batch", `yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt\n${fvk}\norchard-ovk:${ovk}`);
    await loop.client.settle();
    // While a person types, the page knows kinds and shapes only.
    expect(loop.client.singleSummary()).toEqual({ kind: "orchard", shape: "full" });
    expect(loop.client.batchSummary()).toEqual({ lines: 3, orchard: true });
    expect(transcript(loop.messages)).not.toContain("yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt");
    // A lookup's start brings the screened scope's values: the public line, the kept ones' shape.
    const batch = await loop.client.prepare("testnet", "none", "batch");
    expect(batch.single).toBeNull();
    expect(batch.batch).toEqual([
      { kind: "public", value: "yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt", id: "query-1", line: 1 },
      { kind: "orchard", shape: "full", id: "query-2", line: 2 },
      { kind: "orchard", shape: "other", id: "query-3", line: 3 },
    ]);
    expect(() => scopeText(batch, "batch")).toThrow(ORCHARD_VALUE_KEPT);

    const single = await loop.client.prepare("testnet", "detected", "single");
    expect(single).toMatchObject({ prepared: ["single"], batch: [] });
    const progress = view();
    await loop.client.scanSingle("testnet", progress);
    const snapshot = progress.renderShielded.mock.calls.at(-1)![0];
    expect(snapshot).toMatchObject({ complete: true, keyKind: "full", balance: 200_000_000_000n });
    expect(snapshot.records[0]).toMatchObject({ cmx: fixture.cmx, position: 0n });
    expect(loop.fetched[0]).toBe(0n);

    const text = transcript(loop.messages);
    for (const key of [fvk, ovk]) expect(text).not.toContain(key);
    // What crosses: the public pool page out, and the found note's public result back.
    expect(text).toContain(fixture.encryptedNote);
    expect(text).toContain(fixture.expected.value);
    // A network request names a network, a pool position and a count, nothing else.
    const requests = loop.messages.filter(
      (message) => (message as { type?: string }).type === "invoke",
    );
    expect(requests.length).toBeGreaterThan(0);
    for (const message of requests)
      expect(
        Object.keys((message as { request: { payload: object } }).request.payload).sort(),
      ).toEqual(["count", "network", "startPosition"]);
  });

  it("lets no viewing key in an inexact form cross, under any public type or coin", async () => {
    const fvk = fixture.recipientFullViewingKey!;
    const ovk = fixture.senderOutgoingViewingKey!;
    const inexact = [
      `"${fvk}"`,
      `${fvk},`,
      fvk.slice(0, -1),
      `X${fvk}`,
      `${fvk}${fvk}`,
      ovk,
      fvk.slice(0, 96),
    ];
    const loop = boundary({ single: "", batch: "" }, [BITCOIN_LOOKUP_FORM]);
    for (const select of [
      () => loop.client.selectDashType("auto", "testnet"),
      () => loop.client.selectDashType("identity", "testnet"),
      () => loop.client.selectCoin("bitcoin", "mainnet"),
    ]) {
      select();
      for (const value of inexact) {
        loop.type("single", value);
        await loop.client.settle();
        expect(loop.client.singleSummary()?.kind).toBe("refused");
        // At Load, either the screen refuses the value as private material or it is refused.
        const single = await loop.client.prepare("testnet", "none", "single").catch(() => null);
        if (single !== null) expect(single.single?.kind).toBe("refused");
      }
      loop.type("batch", inexact.join("\n"));
      await expect(loop.client.prepare("testnet", "none", "batch")).rejects.toMatchObject({
        name: "PrivateMaterialError",
      });
    }
    const text = transcript(loop.messages);
    for (const run of keyRuns()) expect(text).not.toContain(run);
  });

  it("reads the fields as the selected coin's public input, which alone crosses at Load", async () => {
    const loop = boundary({ single: "", batch: "" }, [BITCOIN_LOOKUP_FORM]);
    loop.client.selectCoin("bitcoin", "mainnet");
    loop.type("batch", "1BoatSLRHtKNngkdXEeobR76b53LETtpyT\nyRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt");
    await loop.client.settle();
    expect(loop.client.batchSummary()).toEqual({ lines: 2, orchard: false });
    expect(transcript(loop.messages)).not.toContain("1BoatSLRHtKNngkdXEeobR76b53LETtpyT");
    const batch = await loop.client.prepare("mainnet", "none", "batch");
    expect(batch.batch).toEqual([
      { kind: "public", value: "1BoatSLRHtKNngkdXEeobR76b53LETtpyT", id: "query-1", line: 1 },
      {
        kind: "refused",
        message: "Invalid Bitcoin mainnet address or checksum.",
        privateMaterial: false,
        id: "query-2",
        line: 2,
      },
    ]);
    expect(() => scopeText(batch, "batch")).toThrow("Invalid Bitcoin mainnet address or checksum.");
    expect(transcript(loop.messages)).not.toContain("yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt");
  });

  it("refuses a batch over its line limit before it opens a key or lets a value cross", async () => {
    const loop = boundary({ single: "", batch: "" }, [BITCOIN_LOOKUP_FORM]);
    loop.client.selectCoin("bitcoin", "mainnet");
    loop.type("batch", Array.from({ length: 101 }, (_, at) => `name-${at}`).join("\n"));
    await expect(loop.client.prepare("mainnet", "none", "batch")).rejects.toThrow(
      "A batch takes at most 100 distinct lines.",
    );
  });
});

describe("the screen of a lookup's whole text", () => {
  it.each(PUBLIC_DASH_TYPES)(
    "refuses at Load, under the %s type, a secret typed or pasted whole, and erases it",
    async (dashType) => {
      const fvk = fixture.recipientFullViewingKey!;
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "mainnet");
      for (const secret of [HEX_PRIVATE_KEY, WIF_COMPRESSED, WIF_UNCOMPRESSED]) {
        loop.type("single", secret);
        await expect(loop.client.prepare("mainnet", "none", "single")).rejects.toMatchObject({
          name: "PrivateMaterialError",
        });
        expect(text.single).toBe("");
        loop.type("batch", `XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5\n${secret}`);
        await expect(loop.client.prepare("mainnet", "none", "batch")).rejects.toMatchObject({
          name: "PrivateMaterialError",
        });
        expect(text.batch).toBe("");
      }
      const transcriptText = transcript(loop.messages);
      for (const secret of [HEX_PRIVATE_KEY, WIF_COMPRESSED, WIF_UNCOMPRESSED, fvk])
        expect(holdsPartOf(transcriptText, secret)).toBe(false);
    },
  );

  it.each(PUBLIC_DASH_TYPES)(
    "refuses at Load, under the %s type, a viewing key wrapped at 16 to 80 characters a line",
    async (dashType) => {
      const fvk = fixture.recipientFullViewingKey!;
      const ovk = fixture.senderOutgoingViewingKey!;
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "testnet");
      for (let width = 16; width <= 80; width += 1)
        for (const key of [fvk, ovk]) {
          loop.type("batch", wrapped(key, width));
          await loop.client.settle();
          await expect(loop.client.prepare("testnet", "none", "batch")).rejects.toMatchObject({
            name: "PrivateMaterialError",
          });
          expect(text.batch).toBe("");
        }
      const transcriptText = transcript(loop.messages);
      for (const key of [fvk, ovk]) expect(holdsPartOf(transcriptText, key)).toBe(false);
    },
  );

  it.each(PUBLIC_DASH_TYPES)(
    "refuses at Load, under the %s type, a phrase one word per line or three hyphen-joined",
    async (dashType) => {
      const words = LEGAL_WINNER.split(" ");
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "mainnet");
      const threes = Array.from({ length: 4 }, (_, at) =>
        words.slice(at * 3, at * 3 + 3).join("-"),
      );
      for (const batch of [words.join("\n"), threes.join("\n")]) {
        loop.type("batch", batch);
        await loop.client.settle();
        expect(loop.client.batchSummary().lines).toBeGreaterThan(0);
        await expect(loop.client.prepare("mainnet", "none", "batch")).rejects.toMatchObject({
          name: "PrivateMaterialError",
        });
        expect(text.batch).toBe("");
      }
      const transcriptText = transcript(loop.messages);
      for (const word of ["sausage", "yellow", "useful"])
        expect(transcriptText).not.toContain(word);
    },
  );

  it("refuses and erases a coin batch whose raw text holds a phrase, repeated words included", async () => {
    // The phrase one word per line: its distinct lines alone hold no run of twelve words.
    const text = { single: "", batch: "" };
    const loop = boundary(text, [BITCOIN_LOOKUP_FORM]);
    loop.client.selectCoin("bitcoin", "mainnet");
    loop.type("batch", LEGAL_WINNER.replaceAll(" ", "\n"));
    await expect(loop.client.lookupText("mainnet", "batch")).rejects.toMatchObject({
      name: "PrivateMaterialError",
    });
    expect(text.batch).toBe("");
  });

  it("refuses the whole batch for private material and erases the boundary's fields", async () => {
    const text = { single: "", batch: "" };
    const loop = boundary(text);
    loop.type("batch", [...Array.from({ length: 11 }, () => "abandon"), "about"].join("\n"));
    await loop.client.settle();
    await expect(loop.client.prepare("testnet", "detected", "batch")).rejects.toMatchObject({
      name: "PrivateMaterialError",
    });
    expect(text.batch).toBe("");
  });
});

describe("the lifetime of the keys in the Orchard boundary", () => {
  it("drops the keys a batch prepare opened when Cancel ends it before its answer", async () => {
    const fvk = fixture.recipientFullViewingKey!;
    const loop = boundary();
    loop.client.selectDashType("orchard", "testnet");
    // Two distinct lines, one key in two letter cases: the boundary opens each.
    loop.type("batch", `${fvk}\n${fvk.toUpperCase()}`);
    await loop.client.settle();
    const prepare = loop.client.prepare("testnet", "automatic", "batch");
    // The page cancels and never asks to release: the boundary ends the keys' lifetime itself.
    loop.client.cancel();
    await expect(prepare).rejects.toMatchObject({ name: "AbortError" });
    await loop.client.settle();
    expect(opened).toHaveLength(2);
    for (const key of opened) expect(key.hex).toBe("");
  });

  it("drops the keys of a batch scan when the scan ends", async () => {
    const loop = boundary();
    loop.client.selectDashType("orchard", "testnet");
    loop.type("batch", fixture.recipientFullViewingKey!);
    await loop.client.settle();
    await loop.client.prepare("testnet", "automatic", "batch");
    const { snapshots } = await loop.client.scanBatch("testnet", true, view(), () => {});
    expect(snapshots).toHaveLength(1);
    expect(opened).toHaveLength(1);
    expect(opened[0]!.hex).toBe("");
  });

  it("keeps a new batch's keys when a cancelled batch scan ends after they were prepared", async () => {
    const fvk = fixture.recipientFullViewingKey!;
    // The scan yields its turn between two pages, where Cancel cannot reach it, until resumed.
    const { loop, resume } = heldBoundary();
    loop.client.selectDashType("orchard", "testnet");
    loop.type("batch", fvk);
    await loop.client.settle();
    await loop.client.prepare("testnet", "automatic", "batch");
    const progress = view();
    const cancelled = expect(
      loop.client.scanBatch("testnet", true, progress, () => {}),
    ).rejects.toMatchObject({ name: "AbortError" });
    await vi.waitFor(() => expect(progress.updateTiming).toHaveBeenCalled());
    loop.client.cancel();
    await cancelled;
    // A new batch is prepared while the cancelled scan still waits between its pages.
    loop.type("batch", fvk.toUpperCase());
    await loop.client.settle();
    await loop.client.prepare("testnet", "automatic", "batch");
    const [first, second] = opened;
    resume();
    // The cancelled scan resumes, stops, and drops only its own key.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(first!.hex).toBe("");
    expect(second!.hex).not.toBe("");
    const { snapshots } = await loop.client.scanBatch("testnet", true, view(), () => {});
    expect(snapshots).toHaveLength(1);
    expect(second!.hex).toBe("");
  });

  it("checks a pool page with one batch key per turn, and no key after Cancel (R67 M-1)", async () => {
    const fvk = fixture.recipientFullViewingKey!;
    // Three distinct lines of one key; the scan waits at its first turn until resumed.
    const { loop, resume } = heldBoundary();
    loop.client.selectDashType("orchard", "testnet");
    loop.type(
      "batch",
      [fvk, fvk.toUpperCase(), `${fvk[0]!.toUpperCase()}${fvk.slice(1)}`].join("\n"),
    );
    await loop.client.settle();
    await loop.client.prepare("testnet", "automatic", "batch");
    const cancelled = expect(
      loop.client.scanBatch("testnet", true, view(), () => {}),
    ).rejects.toMatchObject({ name: "AbortError" });
    await vi.waitFor(() => expect(loop.checked.length).toBeGreaterThan(0));
    // Cancel reaches the boundary as a message, which runs only between two keys' checks.
    loop.client.cancel();
    await cancelled;
    await loop.client.settle();
    resume();
    await new Promise((resolve) => setTimeout(resolve, 20));
    // The first key's check of the first page, and no key after the Cancel.
    expect(loop.checked).toEqual([0n]);
    expect(loop.fetched).toEqual([0n]);
    expect(opened.map((key) => key.hex)).toEqual(["", "", ""]);
    // A batch that is not cancelled checks the page with each of its keys once.
    await loop.client.prepare("testnet", "automatic", "batch");
    const { snapshots } = await loop.client.scanBatch("testnet", true, view(), () => {});
    expect(snapshots).toHaveLength(3);
    expect(loop.checked).toEqual([0n, 0n, 0n, 0n]);
    expect(opened.map((key) => key.hex)).toEqual(["", "", "", "", "", ""]);
  });

  it("checks a batch's keys while timers stand still, as they nearly do in a background tab (R68 Scanner/Viewer M-1)", async () => {
    const fvk = fixture.recipientFullViewingKey!;
    const loop = boundary();
    loop.client.selectDashType("orchard", "testnet");
    loop.type(
      "batch",
      [fvk, fvk.toUpperCase(), `${fvk[0]!.toUpperCase()}${fvk.slice(1)}`].join("\n"),
    );
    await loop.client.settle();
    await loop.client.prepare("testnet", "automatic", "batch");
    vi.useFakeTimers();
    const { complete, snapshots } = await loop.client.scanBatch("testnet", true, view(), () => {});
    // Each key's check of the page with the note, and of none after it, each in its own turn.
    expect(complete).toBe(true);
    expect(snapshots).toHaveLength(3);
    expect(loop.checked).toEqual([0n, 0n, 0n]);
    expect(loop.fetched).toEqual([0n, 2048n, 2048n]);
  });

  it("stops a single scan that still runs when the next lookup starts, and drops its key", async () => {
    const fvk = fixture.recipientFullViewingKey!;
    const { loop, resume } = heldBoundary();
    loop.client.selectDashType("auto", "testnet");
    loop.type("single", fvk);
    await loop.client.prepare("testnet", "detected", "single");
    const progress = view();
    // The page gave up on this scan without a word to the boundary (as after its silence limit,
    // before the cancel that now follows it): the scan runs on, between its pages.
    const scan = loop.client.scanSingle("testnet", progress);
    let failure: unknown;
    scan.catch((cause: unknown) => (failure = cause));
    await vi.waitFor(() => expect(progress.updateTiming).toHaveBeenCalled());
    loop.client.selectDashType("identity", "testnet");
    loop.type("single", "alice.dash");
    await loop.client.prepare("testnet", "none", "single");
    expect(opened[0]!.hex).toBe("");
    resume();
    await vi.waitFor(() => expect(failure).toMatchObject({ name: "AbortError" }));
  });

  it("stops a single scan that still runs on a release, and drops its key", async () => {
    const { loop, resume } = heldBoundary();
    loop.client.selectDashType("auto", "testnet");
    loop.type("single", fixture.recipientFullViewingKey!);
    await loop.client.prepare("testnet", "detected", "single");
    const progress = view();
    const scan = loop.client.scanSingle("testnet", progress);
    let failure: unknown;
    scan.catch((cause: unknown) => (failure = cause));
    await vi.waitFor(() => expect(progress.updateTiming).toHaveBeenCalled());
    loop.client.release();
    await loop.client.settle();
    expect(opened[0]!.hex).toBe("");
    resume();
    await vi.waitFor(() => expect(failure).toMatchObject({ name: "AbortError" }));
  });

  it("ends a pending scan on Cancel and drops what the boundary still sends", async () => {
    const loop = boundary();
    loop.type("single", fixture.recipientFullViewingKey!);
    await loop.client.settle();
    await loop.client.prepare("testnet", "detected", "single");
    const progress = view();
    const scan = loop.client.scanSingle("testnet", progress);
    loop.client.cancel();
    await expect(scan).rejects.toMatchObject({ name: "AbortError" });
    const calls = progress.renderShielded.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(progress.renderShielded.mock.calls.length).toBe(calls);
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
