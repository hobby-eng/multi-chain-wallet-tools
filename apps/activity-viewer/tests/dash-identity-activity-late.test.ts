// AUD-036-API004: an Identity history that succeeds after Clear or a newer lookup shows nothing.
import { describe, expect, it, vi } from "vitest";
import { runDashIdentityActivity } from "../src/dash-identity-activity.js";

/** A view whose every method records its call; only the history limit is read. */
function recordingView() {
  const calls: string[] = [];
  const view = new Proxy(
    { historyLimitInput: { value: "20" } },
    {
      get: (target, name) =>
        name in target
          ? target[name as keyof typeof target]
          : (..._args: unknown[]) => calls.push(String(name)),
    },
  );
  return { view, calls };
}

describe("a late Identity history", () => {
  it("fails as cancelled and renders nothing when its lookup was cancelled during the read", async () => {
    const { view, calls } = recordingView();
    let cancelled = false;
    let release: (() => void) | undefined;
    const identity = { identifier: "1".repeat(32) };
    const options = {
      view,
      IdentitySource: class {
        async connect(): Promise<void> {}
        async query() {
          return { identities: [identity], proofs: [], requests: 1 };
        }
      },
      normalizeInput: (value: string) => ({ label: value }),
      queryHistory: vi.fn(
        () =>
          new Promise((resolve) => {
            release = () => resolve({ requests: 1, indexedHeight: 1 });
          }),
      ),
      checkCancellation: () => {
        if (cancelled) throw new DOMException("Cancelled", "AbortError");
      },
    };
    const lookup = runDashIdentityActivity(
      options as unknown as Parameters<typeof runDashIdentityActivity>[0],
      "mainnet",
      "an identity",
      new AbortController().signal,
    );
    await vi.waitFor(() => expect(options.queryHistory).toHaveBeenCalledOnce());
    cancelled = true;
    release?.();
    await expect(lookup).rejects.toMatchObject({ name: "AbortError" });
    expect(calls).not.toContain("renderIdentity");
  });
});
