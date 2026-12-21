import { expect, it } from "vitest";
import { IdentityPageIntegrity } from "../src/identity-pagination.js";

// A synthetic transition hash, in the lower case that Platform Explorer may also send.
const HASH = "ab".repeat(32);

it("retains separate transfer legs sharing a transaction and rejects cross-page overlap", () => {
  const guard = new IdentityPageIntegrity("transfers", "transfers", 4);
  const a = { txHash: HASH, sender: "alice", recipient: "bob", amount: 2 };
  const b = { ...a, recipient: "charlie" };
  guard.accept([a, b], 4, 2, 4);
  expect(guard.loaded).toBe(2);
  expect(() => guard.accept([b, { ...a, amount: 3 }], 4, 2, 4)).toThrow(/repeated/u);
});
it("preserves indistinguishable transfer legs in a single page", () => {
  const guard = new IdentityPageIntegrity("transfers", "transfers", 2);
  const leg = { txHash: HASH, sender: "alice", recipient: "bob", amount: 2 };
  guard.accept([leg, { ...leg }], 2, 100, 100);
  expect(guard.loaded).toBe(2);
});
// Hex digits name the same hash in either letter case, so a movement repeated on the next page in
// the other case is a repeat (AUD-042-FUN011).
it("refuses a transfer movement repeated on the next page with its hash in another case", () => {
  const guard = new IdentityPageIntegrity("transfers", "transfers", 2);
  const leg = { txHash: HASH.toUpperCase(), sender: "alice", recipient: "bob", amount: "2" };
  guard.accept([leg], 2, 1, 2);
  expect(() => guard.accept([{ ...leg, txHash: HASH }], 2, 1, 2)).toThrow(/repeated/u);
});
it.each([
  ["transactions", "hash"],
  ["transfers", "txHash"],
] as const)("refuses %s whose hash is not 64 hex digits", (kind, field) => {
  for (const hash of [undefined, "same", `${HASH}0`]) {
    const guard = new IdentityPageIntegrity(kind, kind, 1);
    expect(() => guard.accept([{ [field]: hash }], 1, 1, 1)).toThrow(/identifier/u);
  }
});
it("checks resource identity rather than metadata and refuses summary mismatch", () => {
  const guard = new IdentityPageIntegrity("documents", "resources", 2);
  guard.accept([{ identifier: "doc", revision: 1 }], null, 1, 2);
  expect(() => guard.accept([{ identifier: "doc", revision: 2 }], null, 1, 2)).toThrow(/repeated/u);
  expect(() =>
    new IdentityPageIntegrity("documents", "resources", 2).accept([], 0, 100, 100),
  ).toThrow(/summary/u);
});
