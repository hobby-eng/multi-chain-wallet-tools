// How long the keys that the Orchard boundary opens live: a batch's keys end with Cancel, with the
// scan or with the next lookup, and a pool page is checked with one key per turn.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  boundary,
  closeBoundaries,
  fixture,
  heldBoundary,
  opened,
  view,
} from "./orchard-boundary-fixture.js";

afterEach(closeBoundaries);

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
