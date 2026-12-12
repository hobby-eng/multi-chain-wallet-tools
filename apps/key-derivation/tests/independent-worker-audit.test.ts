import { afterEach, describe, expect, it, vi } from "vitest";
import { DerivationCancelledError, DerivationWorkerClient } from "../src/workers/derive-client.js";
import type { WorkerMessage, WorkerRequest } from "../src/workers/protocol.js";
import type { MultisigWalletOptions } from "@ckd/coins/multisig-wallet.js";
import { DerivationResultFixture } from "@ckd/test-support/derivation-result.js";

class FakeWorker {
  static latest: FakeWorker;
  readonly requests: WorkerRequest[] = [];
  readonly listeners = new Map<
    string,
    (event: { data?: WorkerMessage; message?: string }) => void
  >();
  readonly terminate = vi.fn();
  constructor() {
    FakeWorker.latest = this;
  }
  addEventListener(
    type: string,
    listener: (event: { data?: WorkerMessage; message?: string }) => void,
  ): void {
    this.listeners.set(type, listener);
  }
  static refusePost = false;
  postMessage(request: WorkerRequest): void {
    this.requests.push(request);
    if (FakeWorker.refusePost) throw new Error("Synthetic DataCloneError");
  }
  reply(message: WorkerMessage): void {
    this.listeners.get("message")!({ data: message });
  }
}

function client(ready = true): DerivationWorkerClient {
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal("__DERIVATION_WORKER_SOURCE__", "");
  const result = new DerivationWorkerClient();
  if (ready) FakeWorker.latest.reply({ type: "ready" });
  return result;
}

afterEach(() => {
  FakeWorker.refusePost = false;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe("derivation worker readiness contract", () => {
  it("releases a late derivation payload whose cancelled request has no receiver", async () => {
    const worker = client();
    const pending = worker.derive("bitcoin-legacy", {
      seed: new Uint8Array(64),
      network: "mainnet",
      account: 0,
      branch: 0,
      start: 0,
      count: 1,
    });
    const rejected = expect(pending).rejects.toBeInstanceOf(DerivationCancelledError);
    worker.terminate();
    await rejected;
    const late = DerivationResultFixture.create();
    const field = late.rows[0]!.advanced[0]!;
    FakeWorker.latest.reply({ id: 1, type: "derive", ok: true, result: late });
    expect(field.value).toBe("");
    expect(late.rows).toHaveLength(0);
    expect(late.accountDescriptors?.privateText).toBe("");
  });

  it("retains the stable refusal code across the real client's message handling", async () => {
    const worker = client();
    const result = worker.deriveBip85(new Uint8Array(64), {
      application: "hex",
      bytes: 16,
      index: 0,
    });
    const refused = expect(result).rejects.toMatchObject({
      code: "bip85.bytes",
      message: "bip85.bytes",
    });
    FakeWorker.latest.reply({ id: 1, ok: false, error: "bip85.bytes", errorCode: "bip85.bytes" });
    await refused;
    worker.terminate();
  });

  it("releases a script URL when the browser refuses to construct its worker", () => {
    vi.stubGlobal("__DERIVATION_WORKER_SOURCE__", "public test source");
    vi.stubGlobal(
      "Worker",
      class {
        constructor() {
          throw new Error("synthetic worker admission failure");
        }
      },
    );
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:public-derivation-worker");
    const revoked = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    expect(() => new DerivationWorkerClient()).toThrow("synthetic worker admission failure");
    expect(revoked).toHaveBeenCalledExactlyOnceWith("blob:public-derivation-worker");
  });

  it("settles readiness and queued work when the worker never loads", async () => {
    vi.useFakeTimers();
    const revoked = vi.spyOn(URL, "revokeObjectURL");
    const worker = client(false);
    const ready = worker.ready();
    const source = new Uint8Array(64).fill(9);
    const result = worker.deriveBip85(source, { application: "hex", bytes: 16, index: 0 });
    const rejected = Promise.all([
      expect(ready).rejects.toThrow("did not become ready in time"),
      expect(result).rejects.toThrow("did not become ready in time"),
    ]);
    vi.advanceTimersByTime(15_000);
    await rejected;
    expect(FakeWorker.latest.requests).toEqual([]);
    expect(FakeWorker.latest.terminate).toHaveBeenCalledOnce();
    expect(revoked).toHaveBeenCalledOnce();
    expect(source).toEqual(new Uint8Array(64).fill(9));
    FakeWorker.latest.reply({ type: "ready" });
    expect(FakeWorker.latest.terminate).toHaveBeenCalledOnce();
    await expect(worker.ready()).rejects.toThrow("no longer available");
  });

  it("queues sensitive requests until the worker reports ready", async () => {
    const worker = client(false);
    const ready = worker.ready();
    const result = worker.deriveBip85(new Uint8Array(64).fill(3), {
      application: "hex",
      bytes: 16,
      index: 0,
    });
    expect(FakeWorker.latest.requests).toEqual([]);
    FakeWorker.latest.reply({ type: "ready" });
    await expect(ready).resolves.toBeUndefined();
    expect(FakeWorker.latest.requests).toHaveLength(1);
    FakeWorker.latest.reply({
      id: 1,
      ok: true,
      type: "bip85",
      result: { kind: "hex", path: "ready", value: "03" },
    });
    await expect(result).resolves.toMatchObject({ path: "ready" });
    worker.terminate();
  });

  it("cancels before ready without posting secrets or terminating a booting worker", async () => {
    const worker = client(false);
    const ready = worker.ready();
    const result = worker.deriveBip85(new Uint8Array(64).fill(4), {
      application: "hex",
      bytes: 16,
      index: 0,
    });
    const rejectedReady = expect(ready).rejects.toBeInstanceOf(DerivationCancelledError);
    const rejectedResult = expect(result).rejects.toBeInstanceOf(DerivationCancelledError);
    worker.terminate();
    expect(FakeWorker.latest.requests).toEqual([]);
    expect(FakeWorker.latest.terminate).not.toHaveBeenCalled();
    await Promise.all([rejectedReady, rejectedResult]);
    FakeWorker.latest.reply({ type: "ready" });
    expect(FakeWorker.latest.requests).toEqual([]);
    expect(FakeWorker.latest.terminate).toHaveBeenCalledOnce();
  });
});

describe("independent derivation worker lifecycle audit", () => {
  it("correlates out-of-order replies rather than the current request", async () => {
    const worker = client();
    try {
      const first = worker.deriveBip85(new Uint8Array(64).fill(1), {
        application: "hex",
        bytes: 16,
        index: 0,
      });
      const second = worker.deriveBip85(new Uint8Array(64).fill(2), {
        application: "hex",
        bytes: 16,
        index: 1,
      });
      const ids = FakeWorker.latest.requests.map((request) => request.id);
      FakeWorker.latest.reply({
        id: ids[1]!,
        ok: true,
        type: "bip85",
        result: { kind: "hex", path: "second", value: "02" },
      });
      FakeWorker.latest.reply({
        id: ids[0]!,
        ok: true,
        type: "bip85",
        result: { kind: "hex", path: "first", value: "01" },
      });
      await expect(first).resolves.toMatchObject({ path: "first" });
      await expect(second).resolves.toMatchObject({ path: "second" });
    } finally {
      worker.terminate();
    }
  });

  it("rejects every pending request on cancellation and ignores stale success replies", async () => {
    const worker = client();
    const seed = new Uint8Array(64).fill(7);
    const first = worker.deriveBip85(seed, { application: "hex", bytes: 16, index: 0 });
    const second = worker.deriveSilentPayment(seed, "mainnet", 0);
    const firstRejected = expect(first).rejects.toBeInstanceOf(DerivationCancelledError);
    const secondRejected = expect(second).rejects.toBeInstanceOf(DerivationCancelledError);
    worker.terminate();
    FakeWorker.latest.reply({
      id: 1,
      ok: true,
      type: "bip85",
      result: { kind: "hex", path: "stale", value: "00" },
    });
    await Promise.all([firstRejected, secondRejected]);
    expect(seed).toEqual(new Uint8Array(64).fill(7));
    expect(FakeWorker.latest.terminate).toHaveBeenCalledTimes(1);
    await expect(worker.selfTest()).rejects.toThrow("no longer available");
  });

  it("rejects pending and future requests after worker failure", async () => {
    const worker = client();
    const pending = worker.selfTest();
    const rejected = expect(pending).rejects.toThrow("public simulated crash");
    FakeWorker.latest.listeners.get("error")!({ message: "public simulated crash" });
    await rejected;
    await expect(worker.selfTest()).rejects.toThrow("no longer available");
  });
});

describe("multisig seed copies the client never delivers (R65 L-1)", () => {
  /** Public parameters; the client never reads them, the request is never derived. */
  const options: MultisigWalletOptions = {
    schemeId: "p2wsh",
    network: "mainnet",
    required: 2,
    order: "sorted",
    pathId: "bip48",
    account: 0,
    branch: 0,
    start: 0,
    count: 1,
    cosigners: [{ seed: 0 }, { seed: 1 }],
  };

  it("wipes every cosigner seed copy of a request cancelled while the worker boots", async () => {
    const copies: Uint8Array[] = [];
    const slice = Uint8Array.prototype.slice;
    vi.spyOn(Uint8Array.prototype, "slice").mockImplementation(function (
      this: Uint8Array,
      ...range: [number?, number?]
    ) {
      const copy = slice.apply(this, range);
      copies.push(copy);
      return copy;
    });
    const worker = client(false);
    const sources = [new Uint8Array(64).fill(0x11), new Uint8Array(64).fill(0x22)];
    const result = worker.deriveMultisigWallet(sources, options);
    vi.mocked(Uint8Array.prototype.slice).mockRestore();
    const rejected = expect(result).rejects.toBeInstanceOf(DerivationCancelledError);
    worker.terminate();
    await rejected;
    expect(FakeWorker.latest.requests).toEqual([]);
    expect(copies).toEqual([new Uint8Array(64), new Uint8Array(64)]);
    expect(sources).toEqual([new Uint8Array(64).fill(0x11), new Uint8Array(64).fill(0x22)]);
  });

  it("wipes every cosigner seed copy when the browser refuses to send the request", async () => {
    const worker = client();
    FakeWorker.refusePost = true;
    const result = worker.deriveMultisigWallet([new Uint8Array(64).fill(0x44)], options);
    await expect(result).rejects.toThrow("Synthetic DataCloneError");
    const [request] = FakeWorker.latest.requests;
    expect(request?.type === "multisig" ? request.seeds : undefined).toEqual([new Uint8Array(64)]);
    worker.terminate();
  });
});
