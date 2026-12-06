import { describe, expect, it, vi } from "vitest";
import { FetchAllowlist, FetchRefusedError } from "../src/fetch-allowlist.js";

const allowlist = new FetchAllowlist({
  origins: ["https://provider.example", "https://quorums.example"],
  literalHostPorts: [443, 1443],
});

describe("the fetch allowlist of a build that keeps connect-src https:", () => {
  it.each([
    "https://provider.example/status",
    "https://provider.example:443/address/X?limit=1",
    "https://quorums.example/masternodes",
    "https://8.8.8.8/",
    "https://8.8.8.8:443/org.dash.platform.dapi.v0.Platform/getStatus",
    "https://52.10.20.30:1443/org.dash.platform.dapi.v0.Platform/getStatus",
  ])("admits %s", (url) => {
    expect(allowlist.admits(url)).toBe(true);
  });

  it.each([
    ["another host", "https://attacker.example/collect"],
    ["a subdomain of a listed host", "https://evil.provider.example/"],
    ["a listed host over HTTP", "http://provider.example/status"],
    ["a listed host on another port", "https://provider.example:8443/status"],
    ["credentials in the URL", "https://user:secret@provider.example/"],
    ["a relative URL", "/status"],
    ["a malformed URL", "https://"],
    ["a data URL", "data:text/plain,x"],
    ["an IPv4 host on another port", "https://8.8.8.8:8443/"],
    ["an IPv4 host over HTTP", "http://8.8.8.8:443/"],
    ["loopback", "https://127.0.0.1/"],
    ["loopback written in hex", "https://0x7f.1/"],
    ["a private network", "https://192.168.1.10:1443/"],
    ["a private network", "https://10.1.2.3/"],
    ["a private network", "https://172.31.255.255/"],
    ["link-local", "https://169.254.169.254/"],
    ["shared address space", "https://100.64.0.1/"],
    ["multicast", "https://224.0.0.1/"],
    ["the reserved block", "https://255.255.255.255/"],
    ["an IPv6 literal", "https://[2001:db8::1]/"],
    ["a name that starts like an address", "https://8.8.8.8.attacker.example/"],
  ])("refuses %s (%s)", (_kind, url) => {
    expect(allowlist.admits(url)).toBe(false);
  });

  it("admits the edges of the public ranges next to private ones", () => {
    expect(allowlist.admits("https://172.15.255.255/")).toBe(true);
    expect(allowlist.admits("https://172.32.0.0/")).toBe(true);
    expect(allowlist.admits("https://223.255.255.255/")).toBe(true);
  });

  it("refuses an origin list that is not exact HTTPS origins", () => {
    for (const origin of ["http://provider.example", "https://provider.example/", "provider"])
      expect(() => new FetchAllowlist({ origins: [origin], literalHostPorts: [] })).toThrow(
        "exact HTTPS origins",
      );
  });

  it("never sends a refused request and fails it as fetch fails", async () => {
    const send = vi.fn(async () => Response.json({}));
    const scope = { fetch: send as typeof fetch };
    allowlist.install(scope);
    const refused = scope.fetch("https://attacker.example/?address=X");
    await expect(refused).rejects.toBeInstanceOf(FetchRefusedError);
    await expect(refused).rejects.toBeInstanceOf(TypeError);
    await expect(scope.fetch(new Request("https://attacker.example/"))).rejects.toMatchObject({
      code: "FETCH_REFUSED",
    });
    await expect(scope.fetch(new URL("https://127.0.0.1/"))).rejects.toThrow(FetchRefusedError);
    expect(send).not.toHaveBeenCalled();
  });

  it("sends an admitted request without redirects, credentials or referrer", async () => {
    const send = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json({}));
    const scope = { fetch: send as typeof fetch };
    allowlist.install(scope);
    await scope.fetch("https://provider.example/status", {
      method: "POST",
      body: "{}",
      redirect: "follow",
      credentials: "include",
      referrerPolicy: "unsafe-url",
    });
    await scope.fetch(
      new Request("https://52.10.20.30:1443/getStatus", { method: "POST", redirect: "follow" }),
    );
    expect(send).toHaveBeenCalledTimes(2);
    const [first, second] = send.mock.calls.map(([input]) => input as Request);
    for (const [request, url] of [
      [first, "https://provider.example/status"],
      [second, "https://52.10.20.30:1443/getStatus"],
    ] as const) {
      expect(request).toBeInstanceOf(Request);
      expect(request?.url).toBe(url);
      expect(request?.method).toBe("POST");
      expect(request?.redirect).toBe("error");
      expect(request?.credentials).toBe("omit");
      expect(request?.referrerPolicy).toBe("no-referrer");
      expect(request?.cache).toBe("no-store");
    }
    expect(await first?.text()).toBe("{}");
  });

  it("checks the URL of the request it sends, not a second reading of the input", async () => {
    const send = vi.fn(async () => Response.json({}));
    const scope = { fetch: send as typeof fetch };
    allowlist.install(scope);
    let readings = 0;
    // An input whose text changes from one reading to the next: listed first, another host later.
    const shifting = {
      toString: () =>
        readings++ === 0 ? "https://provider.example/" : "https://attacker.example/",
    };
    await scope.fetch(shifting as unknown as string);
    expect(readings).toBe(1);
    expect((send.mock.calls[0] as unknown[] | undefined)?.[0]).toMatchObject({
      url: "https://provider.example/",
    });
    send.mockClear();
    // An input that cannot become a request fails as fetch fails, without throwing at once.
    const broken = scope.fetch({
      toString: () => {
        throw new Error("no text");
      },
    } as unknown as string);
    await expect(broken).rejects.toThrow(FetchRefusedError);
    expect(send).not.toHaveBeenCalled();
  });
});
