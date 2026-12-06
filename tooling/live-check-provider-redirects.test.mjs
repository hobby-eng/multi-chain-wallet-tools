// The live provider redirect check without the network: its checks cover every provider origin that
// the builds admit and no other, over HTTPS, only a 3xx answer counts as a redirect, and only a 2xx
// answer as one without a redirect.
import { describe, expect, it } from "vitest";
import {
  admittedOrigins,
  bitcoinEndpoints,
  failureOf,
  outcomeOf,
  providerChecks,
} from "./live-check-provider-redirects.mjs";

describe("the live provider redirect check", () => {
  it("checks every admitted provider origin and no other, over HTTPS", async () => {
    const checks = providerChecks(await bitcoinEndpoints());
    expect(new Set(checks.map(({ url }) => new URL(url).origin))).toEqual(admittedOrigins());
    for (const { url } of checks) expect(new URL(url).protocol, url).toBe("https:");
    expect(new Set(checks.map(({ url }) => url)).size).toBe(checks.length);
  });

  it("refuses checks that miss an admitted origin or name another one", async () => {
    const bitcoin = await bitcoinEndpoints();
    expect(() =>
      providerChecks(bitcoin, new Set([...admittedOrigins(), "https://provider.example"])),
    ).toThrow(/unchecked https:\/\/provider\.example/u);
    const admitted = admittedOrigins();
    admitted.delete("https://blockstream.info");
    expect(() => providerChecks(bitcoin, admitted)).toThrow(
      /not admitted https:\/\/blockstream\.info/u,
    );
  });

  it("asks each JSON-RPC endpoint with the read-only call that the tools POST first", async () => {
    const checks = providerChecks(await bitcoinEndpoints());
    const posted = new Map(
      checks.filter(({ call }) => call !== undefined).map(({ label, call }) => [label, call]),
    );
    expect(posted.get("Ethereum mainnet JSON-RPC")).toEqual([
      { jsonrpc: "2.0", id: "chainId", method: "eth_chainId", params: [] },
    ]);
    expect([...posted.keys()].filter((label) => !label.endsWith(" JSON-RPC"))).toEqual([
      "Solana (solana-rpc)",
      "XRP (xrpl)",
      "NEAR (near-rpc)",
    ]);
    for (const call of posted.values())
      expect([call].flat()[0].method).toMatch(
        /^(?:eth_chainId|getMultipleAccounts|account_info|query)$/u,
      );
  });

  it("reads only a 3xx answer as a redirect, with its Location", () => {
    expect(
      outcomeOf(
        new Response(null, { status: 301, headers: { location: "https://elsewhere.example/" } }),
      ),
    ).toEqual({ kind: "redirect", status: 301, location: "https://elsewhere.example/" });
    for (const status of [302, 303, 307, 308])
      expect(outcomeOf(new Response(null, { status })).kind, String(status)).toBe("redirect");
  });

  it("reads only a 2xx answer as one without a redirect, and a refused or failed one as unknown", () => {
    for (const status of [200, 204])
      expect(outcomeOf(new Response(null, { status }))).toEqual({ kind: "answer", status });
    for (const status of [400, 403, 404, 405, 429, 500, 503])
      expect(outcomeOf(new Response(null, { status }))).toEqual({ kind: "inconclusive", status });
  });

  it("names the cause of a request that got no answer", () => {
    const refused = new TypeError("fetch failed", {
      cause: Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" }),
    });
    expect(failureOf(refused)).toBe("fetch failed (ENOTFOUND)");
    expect(
      failureOf(new DOMException("The operation was aborted due to timeout", "TimeoutError")),
    ).toBe("The operation was aborted due to timeout");
  });
});
