// The build template and the page write and read the same element IDs; each keeps its own copy of
// the child wallet's ID prefix, as the template imports no page module (CORE-10 deliberate copy).
import { expect, it } from "vitest";
import { CHILD_WALLET_ID_PREFIX as PAGE_PREFIX } from "../apps/key-derivation/src/ui/bip85-child-wallet-feature.ts";
import { CHILD_WALLET_ID_PREFIX as TEMPLATE_PREFIX } from "./profile-template.mjs";

it("gives the BIP85 child wallet's controls the ID prefix that the page reads (AUD-033-ARC003)", () => {
  expect(TEMPLATE_PREFIX).toBe("bip85-wallet-");
  expect(PAGE_PREFIX).toBe(TEMPLATE_PREFIX);
});
