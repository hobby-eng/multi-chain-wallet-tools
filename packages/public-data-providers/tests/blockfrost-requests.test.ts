// The Blockfrost reader's requests: where the project ID travels and where it never appears, the
// errors built from statuses, the pace, the one retry after a rate limit, and cancellation.
import { inspect } from "node:util";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BlockfrostReader } from "../src/cardano/blockfrost.js";
import { CardanoProviderError } from "../src/cardano/cardano-facts.js";
import { ProviderKey } from "../src/cardano/provider-key.js";
import {
  ADDRESS,
  ENDPOINT,
  STAKE,
  TEST_KEY,
  errorReply,
  fixture,
  fixtureAnswer,
  fixtureText,
  key,
  paths,
  requestUrl,
  serveBlockfrost,
  type Reply,
} from "../../../test/support/blockfrost-fixture.js";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const fakeClock = () =>
  vi.useFakeTimers({ now: 0, toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });

/** Every read of the reader, each on the fixtures. */
const READS: readonly (readonly [string, (reader: BlockfrostReader) => Promise<unknown>])[] = [
  ["tip", (reader) => reader.tip(key)],
  ["stakeAccounts", (reader) => reader.stakeAccounts([STAKE.ledger, STAKE.unseen], key)],
  ["stakeAccountDetail", (reader) => reader.stakeAccountDetail(STAKE.ledger, key)],
  ["addressSummary", (reader) => reader.addressSummary(ADDRESS.ledgerReceive, key)],
  ["stakeAccountSummary", (reader) => reader.stakeAccountSummary(STAKE.ledger, key)],
];

/** The error that constructing a provider key from `text` throws, or null. */
function keyRefusal(text: string): unknown {
  try {
    new ProviderKey(text);
    return null;
  } catch (cause) {
    return cause;
  }
}

/** The error `read` fails with, which must be a CardanoProviderError. */
async function failure(read: () => Promise<unknown>): Promise<CardanoProviderError> {
  const cause: unknown = await read().then(
    () => null,
    (error: unknown) => error,
  );
  if (!(cause instanceof CardanoProviderError)) throw new Error("No CardanoProviderError.");
  return cause;
}

describe("the Blockfrost project ID", () => {
  it("prints as a placeholder in text, templates, JSON and inspection, and gives its value only to reveal()", () => {
    expect(key.reveal()).toBe(TEST_KEY);
    // oxlint-disable-next-line typescript/restrict-template-expressions -- the case is what a template makes of the key
    const templated = `${key}`;
    for (const text of [
      String(key),
      templated,
      JSON.stringify({ key }),
      inspect(key),
      inspect({ key }, { showHidden: true, depth: 5 }),
      Object.keys(key).join(),
    ])
      expect(text).not.toContain("TESTONLY");
    expect(templated).toBe("[Blockfrost project ID]");
    expect(JSON.stringify({ key })).toBe('{"key":"[Blockfrost project ID]"}');
  });

  it.each([
    ["an empty field", ""],
    ["the key with a space after it", `${TEST_KEY} `],
    ["the key with a space before it", ` ${TEST_KEY}`],
    ["the key with a line break", `${TEST_KEY}\n`],
    ["one character short", TEST_KEY.slice(0, -1)],
    ["one character long", `${TEST_KEY}A`],
    ["a dash in it", `${TEST_KEY.slice(0, -1)}-`],
    ["a capital M", `M${TEST_KEY.slice(1)}`],
    ["a phrase pasted into the field", `${"abandon ".repeat(11)}about`],
    ["a stake address", STAKE.ledger],
  ])("refuses %s with the shape's message, never repeating it", (_name, text) => {
    expect(keyRefusal(text)).toMatchObject({
      name: "CardanoProviderError",
      code: "cardano.key-shape",
      message: "Enter a Blockfrost mainnet project ID: mainnet followed by 32 letters and digits.",
    });
  });

  it.each(["preprod", "preview"])("refuses a %s project ID as Cardano mainnet only", (network) => {
    const refusal = keyRefusal(`${network}${TEST_KEY.slice("mainnet".length)}`);
    if (!(refusal instanceof CardanoProviderError)) throw new Error("No CardanoProviderError.");
    expect(refusal.code).toBe("cardano.key-network");
    expect(refusal.message).toMatch(/^Cardano mainnet only: /u);
    expect(refusal.message).not.toContain("TESTONLY");
  });

  it.each(READS)("goes only into the project_id header of %s's requests", async (_name, read) => {
    const { sent } = serveBlockfrost(fixtureAnswer);
    await read(new BlockfrostReader());
    expect(sent.length).toBeGreaterThan(0);
    for (const { url, init } of sent) {
      const parsed = new URL(url);
      expect(url.startsWith(`${ENDPOINT}/`)).toBe(true);
      expect([parsed.origin, parsed.username, parsed.password, parsed.hash]).toEqual([
        "https://cardano-mainnet.blockfrost.io",
        "",
        "",
        "",
      ]);
      expect(url).not.toContain("TESTONLY");
      expect(
        [...parsed.searchParams.keys()].every((name) => ["count", "page"].includes(name)),
      ).toBe(true);
      expect(init).toMatchObject({
        headers: { project_id: TEST_KEY },
        redirect: "error",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
      });
      expect(Object.keys(init?.headers ?? {})).toEqual(["project_id"]);
      expect([init?.method, init?.body]).toEqual([undefined, undefined]);
    }
  });
});

describe("Blockfrost's error answers", () => {
  const MESSAGES: Readonly<Record<string, string>> = {
    // Both causes of a 403, since the status alone cannot tell the API's refusal of the project ID
    // from the edge's block of the request.
    "cardano.key-refused":
      "Blockfrost refused the request (HTTP 403): the project ID is not valid or not for mainnet, or Blockfrost blocked the request.",
    "cardano.daily-limit":
      "This Blockfrost project has used its requests for today; the count restarts at midnight UTC.",
    "cardano.banned":
      "Blockfrost is refusing requests from this IP address for a while after too many requests.",
    "cardano.rate-limited":
      "Blockfrost is limiting requests from this IP address; try again in a minute.",
  };

  it.each<[string, Reply, string, number]>([
    ["400", errorReply(400), "cardano.http", 1],
    ["402", errorReply(402), "cardano.daily-limit", 1],
    ["403", errorReply(403), "cardano.key-refused", 1],
    [
      "403 as an edge server's HTML page",
      { status: 403, body: fixtureText("error-403.html") },
      "cardano.key-refused",
      1,
    ],
    ["418", errorReply(418), "cardano.banned", 1],
    ["500", errorReply(500), "cardano.http", 1],
    ["502 without a body", { status: 502, body: "" }, "cardano.http", 1],
    ["429 twice", errorReply(429), "cardano.rate-limited", 2],
  ])(
    "fails on %s with a message of its status alone, asked %i time(s)",
    async (_name, reply, code, asked) => {
      fakeClock();
      const { sent } = serveBlockfrost(() => reply);
      const pending = failure(() => new BlockfrostReader().stakeAccounts([STAKE.ledger], key));
      await vi.advanceTimersByTimeAsync(5_000);
      const error = await pending;
      expect([error.code, sent.length]).toEqual([code, asked]);
      expect(error.message).toBe(
        MESSAGES[code] ??
          `Blockfrost answered HTTP ${reply.status}, so this Cardano lookup failed.`,
      );
      // Neither the key nor the provider's own text reaches the message.
      for (const text of ["TESTONLY", "project token", "over limit", "banned for", "Forbidden"])
        expect(error.message).not.toContain(text);
    },
  );

  it("fails on a 200 answer that is not JSON, such as a proxy's page, as unreadable", async () => {
    serveBlockfrost(() => ({ body: fixtureText("error-403.html") }));
    const error = await failure(() => new BlockfrostReader().tip(key));
    expect([error.code, error.message]).toEqual([
      "cardano.response",
      "Blockfrost returned an answer that is not JSON.",
    ]);
  });

  it("fails on a 200 answer over the provider ceiling as too large, not as one that is not JSON", async () => {
    // A length one byte over the 20,000,000-byte ceiling, which the reader refuses unread.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { headers: { "content-length": "20000001" } })),
    );
    const error = await failure(() => new BlockfrostReader().tip(key));
    expect([error.code, error.message]).toEqual([
      "cardano.response",
      "Blockfrost returned an answer too large to read.",
    ]);
  });

  it("asks again once, 1.1 seconds after a 429, and takes the answer of the retry", async () => {
    fakeClock();
    const answers = [errorReply(429), { body: fixture("blocks-latest.json") }];
    const { sent } = serveBlockfrost(() => answers.shift() ?? errorReply(500));
    const tip = new BlockfrostReader().tip(key);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await tip).toBe("15243593");
    expect(sent.map(({ at }) => at)).toEqual([0, 1_100]);
  });

  it.each([
    ["402", 402, "cardano.daily-limit"],
    ["418", 418, "cardano.banned"],
  ])("never asks again after a %s, even when it answers a retry", async (_name, status, code) => {
    fakeClock();
    const answers = [errorReply(429), errorReply(status)];
    const { sent } = serveBlockfrost(
      () => answers.shift() ?? { body: fixture("blocks-latest.json") },
    );
    const pending = failure(() => new BlockfrostReader().tip(key));
    await vi.advanceTimersByTimeAsync(10_000);
    expect([(await pending).code, sent.length]).toEqual([code, 2]);
  });

  it("decides an error answer by its status alone: a 403 whose body never ends fails at once", async () => {
    fakeClock();
    // A body that sends one byte and then never ends, as a stalled connection's would.
    const stalled = new ReadableStream<Uint8Array>({
      start: (stream) => stream.enqueue(new Uint8Array([0x7b])),
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(stalled, { status: 403 })),
    );
    const settled = vi.fn();
    void new BlockfrostReader().tip(key).then(settled, settled);
    await vi.advanceTimersByTimeAsync(100);
    expect(settled).toHaveBeenCalledWith(expect.objectContaining({ code: "cardano.key-refused" }));
  });

  it.each([
    ["a failed connection", new TypeError("fetch failed")],
    ["a refused redirect", new TypeError("Failed to fetch")],
    // An AbortError that no cancellation of this read caused, with the request's text in it.
    [
      "an AbortError of no cancellation",
      new DOMException(`aborted ${ENDPOINT}/blocks/latest ${TEST_KEY}`, "AbortError"),
    ],
  ])("fails on %s as Blockfrost unreachable, without the host's text", async (_name, thrown) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw thrown;
      }),
    );
    const error = await failure(() => new BlockfrostReader().tip(key));
    expect([error.code, error.message]).toEqual([
      "cardano.network",
      "Blockfrost could not be reached: the request failed, was redirected or timed out.",
    ]);
    expect(error.cause).toBeUndefined();
  });

  it("fails on a request that outlasts its deadline as Blockfrost unreachable", async () => {
    fakeClock();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError")),
            );
          }),
      ),
    );
    const pending = failure(() => new BlockfrostReader().tip(key));
    await vi.advanceTimersByTimeAsync(31_000);
    expect((await pending).code).toBe("cardano.network");
  });
});

describe("Blockfrost's pace", () => {
  it("sends one request at a time, 110 ms after the previous one ended, across reads", async () => {
    fakeClock();
    const starts: number[] = [];
    let pending = 0;
    let mostPending = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        starts.push(performance.now());
        pending += 1;
        mostPending = Math.max(mostPending, pending);
        // Each answer takes 50 ms, as over a slow connection.
        await new Promise((resolve) => setTimeout(resolve, 50));
        pending -= 1;
        const url = new URL(requestUrl(input));
        const { status = 200, body } = fixtureAnswer(
          url.pathname.replace(/^\/api\/v0/u, ""),
          url.searchParams,
        );
        return new Response(JSON.stringify(body), { status });
      }),
    );
    const reader = new BlockfrostReader();
    const first = reader.stakeAccounts([STAKE.ledger, STAKE.icarus], key);
    // A read that starts meanwhile waits its turn behind the first.
    const second = reader.tip(key);
    await vi.advanceTimersByTimeAsync(2_000);
    await Promise.all([first, second]);
    expect(mostPending).toBe(1);
    expect(starts).toEqual([0, 160, 320]);
  });

  it("keeps its turn through the rest after a 429, so that no other request comes between", async () => {
    fakeClock();
    const answers = [errorReply(429), { body: fixture("blocks-latest.json") }];
    const { sent } = serveBlockfrost((path, query) =>
      path === "/blocks/latest" ? (answers.shift() ?? errorReply(500)) : fixtureAnswer(path, query),
    );
    const reader = new BlockfrostReader();
    const tip = reader.tip(key);
    const account = reader.stakeAccounts([STAKE.ledger], key);
    await vi.advanceTimersByTimeAsync(3_000);
    await Promise.all([tip, account]);
    expect(paths(sent)).toEqual(["/blocks/latest", "/blocks/latest", `/accounts/${STAKE.ledger}`]);
    // The fake provider answers a tick after each request, so the next pace counts from then.
    const [first, retry, next] = sent.map(({ at }) => at);
    expect([first, retry]).toEqual([0, 1_100]);
    expect(next).toBeGreaterThanOrEqual(1_210);
    expect(next).toBeLessThan(1_220);
  });
});

describe("a cancelled Blockfrost read", () => {
  it("sends nothing when it is cancelled while it waits for its turn", async () => {
    fakeClock();
    const { sent } = serveBlockfrost(fixtureAnswer);
    const reader = new BlockfrostReader();
    const first = reader.tip(key);
    const controller = new AbortController();
    const waiting = reader.stakeAccounts([STAKE.ledger], key, controller.signal).then(
      () => null,
      (cause: unknown) => cause,
    );
    controller.abort();
    await vi.advanceTimersByTimeAsync(1_000);
    await first;
    expect(await waiting).toMatchObject({ name: "AbortError" });
    expect(sent).toHaveLength(1);
  });

  it("sends no retry when it is cancelled during the rest after a 429", async () => {
    fakeClock();
    const { sent } = serveBlockfrost(() => errorReply(429));
    const controller = new AbortController();
    const pending = new BlockfrostReader().tip(key, controller.signal).then(
      () => null,
      (cause: unknown) => cause,
    );
    await vi.advanceTimersByTimeAsync(500);
    controller.abort();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await pending).toMatchObject({ name: "AbortError" });
    expect(sent).toHaveLength(1);
  });

  it("ends as cancelled, not as a network failure, when it is cancelled during its request", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError")),
            );
          }),
      ),
    );
    const controller = new AbortController();
    const pending = new BlockfrostReader().tip(key, controller.signal).then(
      () => null,
      (cause: unknown) => cause,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    controller.abort();
    expect(await pending).toMatchObject({
      name: "AbortError",
      message: "Recovery network operation cancelled.",
    });
  });
});

describe("Blockfrost's stops", () => {
  it.each([
    ["402", 402, "cardano.daily-limit"],
    ["418", 418, "cardano.banned"],
  ])(
    "sends nothing more after a %s: a second read fails at once with the same code",
    async (_name, status, code) => {
      fakeClock();
      const { sent } = serveBlockfrost(() => errorReply(status));
      const reader = new BlockfrostReader();
      const stopping = failure(() => reader.tip(key));
      // Just past the answer, which the fake provider gives a tick after the request.
      await vi.advanceTimersByTimeAsync(1);
      const first = await stopping;
      const settled = vi.fn();
      void failure(() => reader.stakeAccounts([STAKE.ledger], key)).then(settled);
      // Less than the pace: a read that waited for its turn or its pace would not settle yet.
      await vi.advanceTimersByTimeAsync(50);
      expect(settled).toHaveBeenCalledWith(
        expect.objectContaining({ code, message: first.message }),
      );
      expect([first.code, sent.length]).toEqual([code, 1]);
    },
  );

  it("sends nothing for a read that waited for its turn behind the one that met a 402", async () => {
    fakeClock();
    const { sent } = serveBlockfrost(() => errorReply(402));
    const reader = new BlockfrostReader();
    const first = failure(() => reader.tip(key));
    const waiting = failure(() => reader.stakeAccounts([STAKE.ledger], key));
    await vi.advanceTimersByTimeAsync(1_000);
    expect([(await first).code, (await waiting).code]).toEqual([
      "cardano.daily-limit",
      "cardano.daily-limit",
    ]);
    expect(sent).toHaveLength(1);
  });

  it("keeps a 402 to its project: another project ID is still asked, the spent one never again", async () => {
    // 0.1.5 Scanner review L-3: Blockfrost counts each project's requests on its own.
    fakeClock();
    const otherKey = "mainnetOTHERTESTONLYOTHERTESTONLYOTHERT";
    const answers = [errorReply(402)];
    const { sent } = serveBlockfrost(
      (path, query) => answers.shift() ?? fixtureAnswer(path, query),
    );
    const reader = new BlockfrostReader();
    const spent = failure(() => reader.tip(key));
    await vi.advanceTimersByTimeAsync(1_000);
    expect((await spent).code).toBe("cardano.daily-limit");
    const tip = reader.tip(new ProviderKey(otherKey));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await tip).toBe("15243593");
    expect((await failure(() => reader.tip(key))).code).toBe("cardano.daily-limit");
    expect(sent.map(({ init }) => init?.headers)).toEqual([
      { project_id: TEST_KEY },
      { project_id: otherKey },
    ]);
  });

  it("stops every project after a 418, which bans the IP address", async () => {
    fakeClock();
    const { sent } = serveBlockfrost(() => errorReply(418));
    const reader = new BlockfrostReader();
    const banned = failure(() => reader.tip(key));
    await vi.advanceTimersByTimeAsync(1_000);
    expect((await banned).code).toBe("cardano.banned");
    const other = new ProviderKey("mainnetOTHERTESTONLYOTHERTESTONLYOTHERT");
    expect((await failure(() => reader.tip(other))).code).toBe("cardano.banned");
    expect(sent).toHaveLength(1);
  });

  it("tells two projects apart by a digest that holds neither ID", () => {
    const other = new ProviderKey("mainnetOTHERTESTONLYOTHERTESTONLYOTHERT");
    expect(key.projectDigest()).toMatch(/^[0-9a-f]{64}$/u);
    expect(key.projectDigest()).toBe(new ProviderKey(TEST_KEY).projectDigest());
    expect(key.projectDigest()).not.toBe(other.projectDigest());
    expect(key.projectDigest()).not.toContain("TESTONLY");
  });

  it("keeps the stop in its reader: the new reader of a page loaded again asks again", async () => {
    fakeClock();
    const answers = [errorReply(402)];
    const { sent } = serveBlockfrost(
      (path, query) => answers.shift() ?? fixtureAnswer(path, query),
    );
    const stopped = failure(() => new BlockfrostReader().tip(key));
    await vi.advanceTimersByTimeAsync(1_000);
    expect((await stopped).code).toBe("cardano.daily-limit");
    const tip = new BlockfrostReader().tip(key);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await tip).toBe("15243593");
    expect(sent).toHaveLength(2);
  });

  it("waits out the rest after a read that ended rate-limited before it sends the next request", async () => {
    fakeClock();
    const answers = [errorReply(429), errorReply(429)];
    const { sent } = serveBlockfrost(
      (path, query) => answers.shift() ?? fixtureAnswer(path, query),
    );
    const reader = new BlockfrostReader();
    const limited = failure(() => reader.tip(key));
    // Just past the retry's 429 at 1,100 ms, which ends the read.
    await vi.advanceTimersByTimeAsync(1_101);
    expect((await limited).code).toBe("cardano.rate-limited");
    const next = reader.tip(key);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await next).toBe("15243593");
    // The fake provider answers a tick after each request, and the next request waits out the rest
    // that the retry's 429 began then; the pace alone would have sent it at about 1,210 ms.
    const [firstAt, retryAt, nextAt] = sent.map(({ at }) => at);
    expect([firstAt, retryAt]).toEqual([0, 1_100]);
    expect(nextAt).toBeGreaterThanOrEqual(2_200);
    expect(nextAt).toBeLessThan(2_210);
  });

  it("waits out the rest of a read cancelled during it before it sends the next request", async () => {
    fakeClock();
    const answers = [errorReply(429)];
    const { sent } = serveBlockfrost(
      (path, query) => answers.shift() ?? fixtureAnswer(path, query),
    );
    const reader = new BlockfrostReader();
    const controller = new AbortController();
    const cancelled = reader.tip(key, controller.signal).then(
      () => null,
      (cause: unknown) => cause,
    );
    await vi.advanceTimersByTimeAsync(500);
    controller.abort();
    expect(await cancelled).toMatchObject({ name: "AbortError" });
    const next = reader.tip(key);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await next).toBe("15243593");
    // The 429 came within a tick of 0 ms, so its rest ends at about 1,100 ms; the pace alone would
    // have sent the next request at 610 ms.
    const [firstAt, nextAt] = sent.map(({ at }) => at);
    expect([firstAt, sent.length]).toEqual([0, 2]);
    expect(nextAt).toBeGreaterThanOrEqual(1_100);
    expect(nextAt).toBeLessThan(1_110);
  });
});

describe("a Blockfrost answer whose body stalls", () => {
  /** Answers every request with `status` and a body that sends "{" and then stalls until aborted. */
  function stallingBodies(status: number): void {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (_input: RequestInfo | URL, init?: RequestInit) =>
          new Response(
            new ReadableStream<Uint8Array>({
              start(stream) {
                stream.enqueue(new TextEncoder().encode("{"));
                init?.signal?.addEventListener("abort", () =>
                  stream.error(new DOMException("aborted", "AbortError")),
                );
              },
            }),
            { status },
          ),
      ),
    );
  }

  /** The reads of a body: a 200's, and the 404 of an account, whose documented body is read too. */
  const BODY_READS = [
    ["a 200's body", 200, (signal?: AbortSignal) => new BlockfrostReader().tip(key, signal)],
    [
      "the body of an account's 404",
      404,
      (signal?: AbortSignal) => new BlockfrostReader().stakeAccounts([STAKE.unseen], key, signal),
    ],
  ] as const;

  it.each(BODY_READS)(
    "ends as cancelled when it is cancelled while it reads %s",
    async (_name, status, read) => {
      fakeClock();
      stallingBodies(status);
      const controller = new AbortController();
      const pending = read(controller.signal).then(
        () => null,
        (cause: unknown) => cause,
      );
      await vi.advanceTimersByTimeAsync(100);
      controller.abort();
      expect(await pending).toMatchObject({
        name: "AbortError",
        message: "Recovery network operation cancelled.",
      });
    },
  );

  it.each(BODY_READS)(
    "fails as Blockfrost unreachable when its deadline passes while it reads %s",
    async (_name, status, read) => {
      fakeClock();
      stallingBodies(status);
      const pending = failure(() => read());
      await vi.advanceTimersByTimeAsync(31_000);
      expect((await pending).code).toBe("cardano.network");
    },
  );
});
