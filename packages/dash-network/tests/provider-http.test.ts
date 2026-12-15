import { describe, expect, it } from "vitest";
import { createProviderHttp, type FetchLike } from "../src/provider-http.js";

const http = createProviderHttp("Example explorer");

describe("a Dash provider request", () => {
  it("carries a deadline even when the caller passes no signal", async () => {
    let seen: AbortSignal | null | undefined;
    const fetcher: FetchLike = async (_url, init) => {
      seen = init?.signal;
      return Response.json({ ok: true });
    };
    await expect(http.fetchJson(fetcher, "https://example.invalid/a")).resolves.toEqual({
      ok: true,
    });
    expect(seen).toBeInstanceOf(AbortSignal);
    expect(seen?.aborted).toBe(false);
  });

  it("stops when the caller cancels, with the caller's reason", async () => {
    const controller = new AbortController();
    const fetcher: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
      });
    const pending = http.fetchJson(fetcher, "https://example.invalid/b", controller.signal);
    controller.abort(new Error("Cancelled by the person."));
    await expect(pending).rejects.toThrow("Cancelled by the person.");
  });
});
