import { describe, expect, it, vi } from "vitest";
import { headerLines, withBrowserAndLauncher } from "./launcher-session.mjs";

function processes() {
  const browser = { close: vi.fn(async () => undefined) };
  const launcher = { child: { kill: vi.fn(() => true) } };
  return { browser, launcher, start: vi.fn(() => launcher) };
}

describe("the launcher check ends both of its processes on every path (AUD-035-SEC009)", () => {
  it("starts no launcher when the browser fails to start", async () => {
    const { start } = processes();
    await expect(
      withBrowserAndLauncher(() => Promise.reject(new Error("no browser")), start, vi.fn()),
    ).rejects.toThrow("no browser");
    expect(start).not.toHaveBeenCalled();
  });

  it("kills the launcher and closes the browser when a check fails", async () => {
    const { browser, launcher, start } = processes();
    await expect(
      withBrowserAndLauncher(
        async () => browser,
        start,
        async () => {
          throw new Error("assertion");
        },
      ),
    ).rejects.toThrow("assertion");
    expect(launcher.child.kill).toHaveBeenCalledOnce();
    expect(browser.close).toHaveBeenCalledOnce();
  });

  it("closes the browser when the launcher fails to spawn", async () => {
    const { browser } = processes();
    const start = vi.fn(() => {
      throw new Error("spawn");
    });
    await expect(withBrowserAndLauncher(async () => browser, start, vi.fn())).rejects.toThrow(
      "spawn",
    );
    expect(browser.close).toHaveBeenCalledOnce();
  });

  it("kills the launcher even when the browser fails to close", async () => {
    const { browser, launcher, start } = processes();
    browser.close.mockRejectedValueOnce(new Error("close"));
    await expect(
      withBrowserAndLauncher(
        async () => browser,
        start,
        async () => "ok",
      ),
    ).rejects.toThrow("close");
    expect(launcher.child.kill).toHaveBeenCalledOnce();
  });
});

describe("a header is found as a whole line, the last one too (AUD-035-BLD009)", () => {
  const head = "HTTP/1.1 200 OK\r\nX-Frame-Options: DENY\r\nCache-Control: no-store";

  it("finds the last header, which no line break follows", () => {
    expect(headerLines(head)).toContain("Cache-Control: no-store");
    expect(headerLines(head)).toContain("X-Frame-Options: DENY");
  });

  it("misses a header that is absent or only a prefix of a line", () => {
    expect(headerLines(head)).not.toContain("Cache-Control: no");
    expect(headerLines(head)).not.toContain("Referrer-Policy: no-referrer");
    expect(headerLines(head)).not.toContain("HTTP/1.1 200 OK");
  });
});
