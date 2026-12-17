import { assertPlatformExplorerNetwork } from "../src/provider-json.js";
import { expect, it, vi } from "vitest";
import { readProviderJson } from "../src/provider-json.js";
import { createProviderHttp } from "../src/provider-http.js";
import { startRedirectServer } from "@ckd/test-support/redirect-server.js";

it("rejects oversized declared and chunked responses without parsing them", async () => {
  await expect(
    readProviderJson(new Response("{}", { headers: { "content-length": "100" } }), undefined, 10),
  ).rejects.toThrow("safety limit");
  const cancelled = vi.fn();
  const response = new Response(
    new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode('{"large":"'));
        c.enqueue(new Uint8Array(100));
      },
      cancel: cancelled,
    }),
  );
  await expect(readProviderJson(response, undefined, 20)).rejects.toThrow("safety limit");
  expect(cancelled).toHaveBeenCalledOnce();
});
it("handles UTF-8 split across chunks at the exact byte limit", async () => {
  const bytes = new TextEncoder().encode('"€"');
  const response = new Response(
    new ReadableStream({
      start(c) {
        c.enqueue(bytes.slice(0, 2));
        c.enqueue(bytes.slice(2));
        c.close();
      },
    }),
  );
  expect(await readProviderJson(response, undefined, bytes.length)).toBe("€");
});
it("cancels a stalled body even if a custom fetcher does not relay abort", async () => {
  const caller = new AbortController();
  const cancelled = vi.fn();
  const response = new Response(new ReadableStream({ cancel: cancelled }));
  const result = readProviderJson(response, caller.signal);
  caller.abort();
  await expect(result).rejects.toMatchObject({ name: "AbortError" });
  expect(cancelled).toHaveBeenCalledOnce();
});
// AUD-036-FUN002: every amount an explorer gives is non-negative, so a minus sign is malformed.
it("reads exact non-negative provider amounts and refuses negative or huge ones", () => {
  const provider = createProviderHttp("Test");
  expect(provider.exactInteger("0", "amount")).toBe(0n);
  expect(provider.exactInteger(5, "amount")).toBe(5n);
  expect(provider.exactInteger("9007199254740993", "amount")).toBe(9007199254740993n);
  expect(provider.exactInteger(null, "amount", 0)).toBe(0n);
  for (const value of ["-1", "-123", "-0", -1, -1n, "9".repeat(101), null, 1.5, "01"]) {
    expect(() => provider.exactInteger(value, "amount")).toThrow("invalid");
  }
});

it.each([undefined, "", "unrelated-chain", "devnet", "testnet"])(
  "rejects unknown/wrong mainnet status %s",
  (value) => {
    expect(() => assertPlatformExplorerNetwork(value, "mainnet")).toThrow(/network/iu);
  },
);

it("asks a Dash provider without cache, redirect, credentials or referrer", async () => {
  const seen: (RequestInit | undefined)[] = [];
  const fetcher = async (_url: string, init?: RequestInit): Promise<Response> => {
    seen.push(init);
    return Response.json({ ok: true });
  };
  await createProviderHttp("Test").fetchJson(fetcher, "https://provider.invalid/status");
  // The signal is the request deadline's (provider-http.test.ts).
  expect(seen).toEqual([
    {
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: expect.any(AbortSignal),
    },
  ]);
});

it("fails on a Dash provider's redirect without asking its target", async () => {
  const server = await startRedirectServer();
  try {
    await expect(createProviderHttp("Test").fetchJson(fetch, server.startUrl)).rejects.toThrow();
    expect(server.targetRequests()).toBe(0);
  } finally {
    await server.close();
  }
});
