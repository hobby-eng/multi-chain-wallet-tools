import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MAX_RECOVERY_COPY_CHARS,
  RECOVERY_COPY_REQUEST,
  RECOVERY_COPY_RESULT,
  type RecoveryCopyResult,
} from "@ckd/network-boundary/iframe-protocol.js";
import { brokerPublicCopy, userActivated } from "../src/copy-broker.js";

// The vault's end of the link, with the shell played by the test.
const shell = vi.hoisted(() => ({
  handlers: [] as ((data: Record<string, unknown>) => void)[],
  posted: [] as Record<string, unknown>[],
}));
vi.mock("@ckd/network-boundary/shell-link.js", () => ({
  onShellMessage: (handle: (data: Record<string, unknown>) => void) => shell.handlers.push(handle),
  postToShell: (message: Record<string, unknown>) => shell.posted.push(message),
}));
vi.stubGlobal("window", globalThis);
const { requestPublicCopy, RECOVERY_COPY_TIMEOUT_MS } = await import("../src/copy-client.js");
vi.unstubAllGlobals();

const ADDRESS = "XpublicSyntheticAddressForCopyTests";
/** A copy that a press of the user's started. */
const pressed = (): boolean => true;

function answer(result: RecoveryCopyResult): void {
  for (const handle of shell.handlers) handle({ ...result });
}

describe("the shell copies the vault's public values (AUD-035-SEC007)", () => {
  afterEach(() => {
    shell.posted.length = 0;
    vi.useRealTimers();
  });

  it("writes a request's text and answers whether the browser took it", async () => {
    const answers: RecoveryCopyResult[] = [];
    const write = vi.fn(() => Promise.resolve());
    expect(
      brokerPublicCopy(
        { type: RECOVERY_COPY_REQUEST, id: "copy-1", text: ADDRESS },
        (r) => answers.push(r),
        write,
        pressed,
      ),
    ).toBe(true);
    await Promise.resolve();
    expect(write).toHaveBeenCalledExactlyOnceWith(ADDRESS);
    expect(answers).toEqual([{ type: RECOVERY_COPY_RESULT, id: "copy-1", ok: true }]);

    const refused = vi.fn(() => Promise.reject(new Error("NotAllowedError")));
    brokerPublicCopy(
      { type: RECOVERY_COPY_REQUEST, id: "copy-2", text: ADDRESS },
      (r) => answers.push(r),
      refused,
      pressed,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(answers.at(-1)).toEqual({ type: RECOVERY_COPY_RESULT, id: "copy-2", ok: false });
  });

  it.each([
    ["empty", ""],
    ["over the bound", "x".repeat(MAX_RECOVERY_COPY_CHARS + 1)],
    ["not text", 42],
  ])("refuses a request whose text is %s without writing", (_name, text) => {
    const answers: RecoveryCopyResult[] = [];
    const write = vi.fn(() => Promise.resolve());
    brokerPublicCopy(
      { type: RECOVERY_COPY_REQUEST, id: "copy-3", text },
      (r) => answers.push(r),
      write,
      pressed,
    );
    expect(write).not.toHaveBeenCalled();
    expect(answers).toEqual([{ type: RECOVERY_COPY_RESULT, id: "copy-3", ok: false }]);
  });

  it("refuses a request that no press of the user's started, without writing", () => {
    const answers: RecoveryCopyResult[] = [];
    const write = vi.fn(() => Promise.resolve());
    brokerPublicCopy(
      { type: RECOVERY_COPY_REQUEST, id: "copy-4", text: ADDRESS },
      (r) => answers.push(r),
      write,
      () => false,
    );
    expect(write).not.toHaveBeenCalled();
    expect(answers).toEqual([{ type: RECOVERY_COPY_RESULT, id: "copy-4", ok: false }]);
  });

  it("reads the page's transient activation, and refuses where the browser has none", () => {
    vi.stubGlobal("navigator", { userActivation: { isActive: true } });
    expect(userActivated()).toBe(true);
    vi.stubGlobal("navigator", { userActivation: { isActive: false } });
    expect(userActivated()).toBe(false);
    vi.stubGlobal("navigator", {});
    expect(userActivated()).toBe(false);
    vi.unstubAllGlobals();
  });

  it("leaves every other message of the link to the other brokers", () => {
    const write = vi.fn(() => Promise.resolve());
    const answer = vi.fn();
    expect(
      brokerPublicCopy({ type: "ckd-recovery-export-request-v1", id: "x" }, answer, write),
    ).toBe(false);
    expect(brokerPublicCopy({ type: RECOVERY_COPY_REQUEST }, answer, write)).toBe(false);
    expect(write).not.toHaveBeenCalled();
    expect(answer).not.toHaveBeenCalled();
  });

  it("resolves the vault's Copy on the shell's yes and rejects on its no or silence", async () => {
    const copied = requestPublicCopy(ADDRESS);
    const [request] = shell.posted;
    expect(request).toMatchObject({ type: RECOVERY_COPY_REQUEST, text: ADDRESS });
    answer({ type: RECOVERY_COPY_RESULT, id: String(request?.id), ok: true });
    await expect(copied).resolves.toBeUndefined();

    const refused = requestPublicCopy(ADDRESS);
    answer({ type: RECOVERY_COPY_RESULT, id: String(shell.posted[1]?.id), ok: false });
    await expect(refused).rejects.toThrow("Clipboard access failed.");

    vi.useFakeTimers();
    const silent = requestPublicCopy(ADDRESS);
    const late = shell.posted[2]?.id;
    vi.advanceTimersByTime(RECOVERY_COPY_TIMEOUT_MS);
    await expect(silent).rejects.toThrow("Clipboard access failed.");
    // An answer after the deadline settles nothing twice.
    answer({ type: RECOVERY_COPY_RESULT, id: String(late), ok: true });
    await expect(requestPublicCopy("")).rejects.toThrow("Clipboard access failed.");
    expect(shell.posted).toHaveLength(3);
  });

  it("frames the vault without any clipboard grant", () => {
    const shellPage = readFileSync(new URL("../src/shell.html", import.meta.url), "utf8");
    const frame = /<iframe[^>]*id="recovery-secret-vault"[^>]*>/u.exec(shellPage)?.[0] ?? "";
    expect(frame).toContain('sandbox="allow-scripts"');
    expect(frame).not.toMatch(/\ballow=/u);
  });
});
