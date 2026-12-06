import { afterEach, describe, expect, it, vi } from "vitest";
import { boundedFetch, PROVIDER_REQUEST_POLICY } from "../src/bounded-fetch.js";
import { startRedirectServer } from "@ckd/test-support/redirect-server.js";

const abortError = (): DOMException => new DOMException("cancelled", "AbortError");
const readJson = (response: Response): Promise<unknown> => response.json();

afterEach(() => vi.unstubAllGlobals());

describe("bounded provider requests", () => {
  it("sends no cache, no redirect, no credentials and no referrer whatever the caller asks", async () => {
    const seen: RequestInit[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      seen.push(init);
      return Response.json({ ok: true });
    });
    await boundedFetch("https://provider.invalid/a", {
      signal: undefined,
      init: {
        method: "POST",
        body: "{}",
        cache: "default",
        redirect: "follow",
        credentials: "include",
        referrerPolicy: "unsafe-url",
      },
      timeoutMs: 1_000,
      abortError,
      read: readJson,
    });
    expect(PROVIDER_REQUEST_POLICY).toEqual({
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      method: "POST",
      body: "{}",
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    expect(seen[0]?.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([301, 302, 307, 308])(
    "fails on a %i answer without asking its target",
    async (status) => {
      const server = await startRedirectServer(status);
      try {
        await expect(
          boundedFetch(server.startUrl, {
            signal: undefined,
            init: undefined,
            timeoutMs: 5_000,
            abortError,
            read: readJson,
          }),
        ).rejects.toThrow();
        expect(server.targetRequests()).toBe(0);
      } finally {
        await server.close();
      }
    },
  );
});
