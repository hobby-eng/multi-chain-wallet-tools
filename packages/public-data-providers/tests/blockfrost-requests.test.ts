// The Cardano reader's requests to Demeter: where the key travels and where it never appears, the
// errors built from statuses, the pace, the one retry after a rate limit, and cancellation.
import { inspect } from "node:util";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BlockfrostReader } from "../src/cardano/blockfrost.js";
import { CARDANO_TEXTS, CardanoProviderError } from "../src/cardano/cardano-facts.js";
import { ProviderKey } from "../src/cardano/provider-key.js";
import { readProviderKey } from "../src/cardano/provider-key-input.js";
import {
  ADDRESS,
  ENDPOINT,
  STAKE,
  TEST_KEY,
  emptyReply,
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

/** The error that `read`, by default the constructor of a provider key, throws on `text`, or null. */
function keyRefusal(text: string, read = (value: string) => new ProviderKey(value)): unknown {
  try {
    read(text);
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

/** Demeter's 429, with an empty body and the Retry-After of `seconds`. */
const rateLimited = (seconds: string): Reply => emptyReply(429, { "Retry-After": seconds });

describe("the Demeter API key", () => {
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
    expect(templated).toBe("[Demeter API key]");
    expect(JSON.stringify({ key })).toBe('{"key":"[Demeter API key]"}');
  });

  it.each([
    ["16 characters", "TESTONLY-TESTONL"],
    ["128 characters", "T".repeat(128)],
    ["letters, digits, '-' and '_'", "dmtr_TESTONLY-0123456789abcdefXYZ"],
  ])("admits %s", (_name, text) => {
    expect(new ProviderKey(text).reveal()).toBe(text);
  });

  it.each([
    ["an empty field", ""],
    ["the key with a space after it", `${TEST_KEY} `],
    ["the key with a space before it", ` ${TEST_KEY}`],
    ["the key with a line break", `${TEST_KEY}\n`],
    ["15 characters", "TESTONLY-TESTON"],
    ["129 characters", "T".repeat(129)],
    ["a dot in it", `${TEST_KEY}.host`],
    ["a phrase pasted into the field", `${"abandon ".repeat(11)}about`],
    ["one word of a phrase", "abandon"],
  ])("refuses %s with the shape's message, never repeating it", (_name, text) => {
    expect(keyRefusal(text)).toMatchObject({
      name: "CardanoProviderError",
      code: "cardano.key-shape",
      message:
        'Enter your Demeter API key of a Cardano mainnet Blockfrost-compatible port, from demeter.run: 16 to 128 letters, digits, "-" or "_".',
    });
  });

  // Public vectors only, each of the key's shape: what a person may paste from the Deriver.
  it.each([
    [
      "BIP32 test vector 1's xprv",
      "xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi",
    ],
    ["an uncompressed WIF", "5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ"],
    ["a private key in hex", "0c28fca386c7a227600b2fe50b7cae11ec86d3bf1fbe471be89827e19d72aa1d"],
    [
      "the hex seed of abandon … about",
      "5eb00bbddcf069084889a8ab9155568165f5c453ccb85e70811aaed6f6da5fc19a5ac40b389cd370d086206dec8aa6c43daea6690f20ad3d8d48b2d2ce9e38e4",
    ],
    ["16 bytes of entropy in hex", "00000000000000000000000000000000"],
    ["an Ed25519 extended secret key text", `ed25519e_sk1${"q".repeat(103)}`],
    ["a phrase run together", `${"abandon".repeat(11)}about`],
  ])(
    "refuses %s as private material when a page reads the field, never repeating it",
    (_name, text) => {
      expect(keyRefusal(text, readProviderKey)).toMatchObject({
        name: "CardanoProviderError",
        code: "cardano.key-private",
        message:
          "This is not a Demeter API key: it reads as a recovery phrase, a seed or a private key, so it was not sent. Enter your Demeter API key.",
      });
      // The field's reading admits a key of the shape that is none of them.
      expect(readProviderKey(TEST_KEY).reveal()).toBe(TEST_KEY);
    },
  );

  it.each(READS)("goes only into the project_id header of %s's requests", async (_name, read) => {
    const { sent } = serveBlockfrost(fixtureAnswer);
    await read(new BlockfrostReader());
    expect(sent.length).toBeGreaterThan(0);
    for (const { url, init } of sent) {
      const parsed = new URL(url);
      expect(url.startsWith(`${ENDPOINT}/`)).toBe(true);
      expect([parsed.origin, parsed.username, parsed.password, parsed.hash]).toEqual([
        "https://cardano-mainnet.blockfrost-m1.dmtr.host",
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

describe("Demeter's error answers", () => {
  const MESSAGES: Readonly<Record<string, string>> = {
    "cardano.key-refused":
      "Demeter refused the key (HTTP 401): it is missing, unknown or deleted, or not of a Cardano mainnet port. Get a free key at demeter.run.",
    "cardano.rate-limited":
      "Demeter is limiting this key's requests: the free tier's request limit was reached. Try again later.",
    "cardano.invalid-request":
      "Demeter refused the request as invalid (HTTP 400). This is a defect of this tool: the lookup was stopped.",
  };

  it.each<[string, Reply, string, number]>([
    [
      "400 of an unsupported path",
      { status: 400, body: "Invalid path" },
      "cardano.invalid-request",
      1,
    ],
    ["400 of a bad request", errorReply(400), "cardano.invalid-request", 1],
    ["401 with an empty body", emptyReply(401), "cardano.key-refused", 1],
    ["403", errorReply(403), "cardano.http", 1],
    [
      "403 as an edge server's HTML page",
      { status: 403, body: fixtureText("error-403.html") },
      "cardano.http",
      1,
    ],
    ["500", errorReply(500), "cardano.http", 1],
    ["502 without a body", { status: 502, body: "" }, "cardano.http", 1],
    ["429 twice", rateLimited("1"), "cardano.rate-limited", 2],
    ["429 that asks for over a minute", rateLimited("61"), "cardano.rate-limited", 1],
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
        MESSAGES[code] ?? `Demeter answered HTTP ${reply.status}, so this Cardano lookup failed.`,
      );
      // Neither the key nor the provider's own text reaches the message.
      for (const text of ["TESTONLY", "Invalid path", "Forbidden"])
        expect(error.message).not.toContain(text);
    },
  );

  it("fails on a 200 answer that is not JSON, such as a proxy's page, as unreadable", async () => {
    serveBlockfrost(() => ({ body: fixtureText("error-403.html") }));
    const error = await failure(() => new BlockfrostReader().tip(key));
    expect([error.code, error.message]).toEqual([
      "cardano.response",
      "Demeter returned an answer that is not JSON.",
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
      "Demeter returned an answer too large to read.",
    ]);
  });

  it("asks again once, after the wait a 429's Retry-After asks for, which a listener hears", async () => {
    fakeClock();
    const answers = [rateLimited("2"), { body: fixture("blocks-latest.json") }];
    const { sent } = serveBlockfrost(() => answers.shift() ?? errorReply(500));
    const reader = new BlockfrostReader();
    const heard: string[] = [];
    const unlisten = reader.onWait((status) => heard.push(status));
    const tip = reader.tip(key);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await tip).toBe("15243593");
    unlisten();
    // The fake provider answers a tick after each request, so the wait counts from then.
    const [firstAt, retryAt] = sent.map(({ at }) => at);
    expect([firstAt, sent.length]).toEqual([0, 2]);
    expect(retryAt).toBeGreaterThanOrEqual(2_000);
    expect(retryAt).toBeLessThan(2_010);
    expect(heard).toEqual([CARDANO_TEXTS.rateLimitWait(2)]);
  });

  it("waits a minute after a 429 whose Retry-After a page cannot read", async () => {
    fakeClock();
    const answers = [emptyReply(429), { body: fixture("blocks-latest.json") }];
    const { sent } = serveBlockfrost(() => answers.shift() ?? errorReply(500));
    const tip = new BlockfrostReader().tip(key);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(await tip).toBe("15243593");
    expect(sent[1]?.at).toBeGreaterThanOrEqual(60_000);
    expect(sent[1]?.at).toBeLessThan(60_010);
  });

  it("decides an error answer by its status alone: a 401 whose body never ends fails at once", async () => {
    fakeClock();
    // A body that sends one byte and then never ends, as a stalled connection's would.
    const stalled = new ReadableStream<Uint8Array>({
      start: (stream) => stream.enqueue(new Uint8Array([0x7b])),
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(stalled, { status: 401 })),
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
  ])("fails on %s as Demeter unreachable, without the host's text", async (_name, thrown) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw thrown;
      }),
    );
    const error = await failure(() => new BlockfrostReader().tip(key));
    expect([error.code, error.message]).toEqual([
      "cardano.network",
      "Demeter could not be reached: the request failed, was redirected or timed out.",
    ]);
    expect(error.cause).toBeUndefined();
  });

  it("fails on a request that outlasts its deadline as Demeter unreachable", async () => {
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

describe("the reader's pace", () => {
  it("sends one request at a time, 210 ms after the previous one ended, across reads", async () => {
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
    expect(starts).toEqual([0, 260, 520]);
  });

  it("keeps its turn through the wait after a 429, so that no other request comes between", async () => {
    fakeClock();
    const answers = [rateLimited("1"), { body: fixture("blocks-latest.json") }];
    const { sent } = serveBlockfrost((path, query) =>
      path === "/blocks/latest" ? (answers.shift() ?? errorReply(500)) : fixtureAnswer(path, query),
    );
    const reader = new BlockfrostReader();
    const tip = reader.tip(key);
    const account = reader.stakeAccounts([STAKE.ledger], key);
    await vi.advanceTimersByTimeAsync(3_000);
    await Promise.all([tip, account]);
    expect(paths(sent)).toEqual(["/blocks/latest", "/blocks/latest", `/accounts/${STAKE.ledger}`]);
    // The fake provider answers a tick after each request; the wait and the pace count from then.
    const [first, retry, next] = sent.map(({ at }) => at);
    expect(first).toBe(0);
    expect(retry).toBeGreaterThanOrEqual(1_000);
    expect(retry).toBeLessThan(1_010);
    expect(next).toBeGreaterThanOrEqual(1_210);
    expect(next).toBeLessThan(1_230);
  });

  it("waits out the wait after a read that ended rate-limited before it sends the next request", async () => {
    fakeClock();
    const answers = [rateLimited("1"), rateLimited("1")];
    const { sent } = serveBlockfrost(
      (path, query) => answers.shift() ?? fixtureAnswer(path, query),
    );
    const reader = new BlockfrostReader();
    const limited = failure(() => reader.tip(key));
    await vi.advanceTimersByTimeAsync(1_100);
    expect((await limited).code).toBe("cardano.rate-limited");
    const next = reader.tip(key);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await next).toBe("15243593");
    // The next request waits out the wait that the retry's 429 began; the pace alone would have
    // sent it about 210 ms after that 429.
    const [, retryAt = 0, nextAt] = sent.map(({ at }) => at);
    expect(nextAt).toBeGreaterThanOrEqual(retryAt + 1_000);
    expect(nextAt).toBeLessThan(retryAt + 1_020);
  });

  it("waits a minute before the next request after a 429 that asks for longer, which ended its read", async () => {
    fakeClock();
    const answers = [rateLimited("3600")];
    const { sent } = serveBlockfrost(
      (path, query) => answers.shift() ?? fixtureAnswer(path, query),
    );
    const reader = new BlockfrostReader();
    const limited = failure(() => reader.tip(key));
    await vi.advanceTimersByTimeAsync(100);
    expect((await limited).code).toBe("cardano.rate-limited");
    const next = reader.tip(key);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(await next).toBe("15243593");
    expect(sent[1]?.at).toBeGreaterThanOrEqual(60_000);
    expect(sent[1]?.at).toBeLessThan(60_010);
  });

  it("keeps the wait in its reader: the new reader of a page loaded again asks at once", async () => {
    fakeClock();
    const answers = [rateLimited("1"), rateLimited("1")];
    const { sent } = serveBlockfrost(
      (path, query) => answers.shift() ?? fixtureAnswer(path, query),
    );
    const limited = failure(() => new BlockfrostReader().tip(key));
    await vi.advanceTimersByTimeAsync(1_100);
    expect((await limited).code).toBe("cardano.rate-limited");
    const start = performance.now();
    const tip = new BlockfrostReader().tip(key);
    await vi.advanceTimersByTimeAsync(100);
    expect(await tip).toBe("15243593");
    expect(sent[2]?.at).toBe(start);
  });
});

describe("a cancelled Cardano read", () => {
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

  it("sends no retry when it is cancelled during the wait after a 429", async () => {
    fakeClock();
    const { sent } = serveBlockfrost(() => rateLimited("1"));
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

  it("waits out the wait of a read cancelled during it before it sends the next request", async () => {
    fakeClock();
    const answers = [rateLimited("1")];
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
    // The 429 came within a tick of 0 ms, so its wait ends at about 1,000 ms; the pace alone would
    // have sent the next request at about 710 ms.
    const [firstAt, nextAt] = sent.map(({ at }) => at);
    expect([firstAt, sent.length]).toEqual([0, 2]);
    expect(nextAt).toBeGreaterThanOrEqual(1_000);
    expect(nextAt).toBeLessThan(1_010);
  });
});

describe("a Demeter answer whose body stalls", () => {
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
    "fails as Demeter unreachable when its deadline passes while it reads %s",
    async (_name, status, read) => {
      fakeClock();
      stallingBodies(status);
      const pending = failure(() => read());
      await vi.advanceTimersByTimeAsync(31_000);
      expect((await pending).code).toBe("cardano.network");
    },
  );
});
