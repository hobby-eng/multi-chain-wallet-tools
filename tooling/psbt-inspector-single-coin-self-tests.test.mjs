// The Inspector's self-test of a build of one coin, with only that coin's facts composed (as
// tooling/psbt-inspector-composition.mjs replaces apps/psbt-inspector/src/inspector-coins.ts): every
// check the composition selects must pass without the other coins, as in the Dash Community
// Edition. The unit tests of apps/psbt-inspector run with every coin, which cannot show a check
// that leans on another coin.
import { describe, expect, it, vi } from "vitest";
import { PSBT_INSPECTOR_COIN_IDS } from "./psbt-inspector-coins.mjs";
import { selectedSelfTestSource } from "./psbt-inspector-composition.mjs";

const FEATURES = [
  "psbt-decoder",
  "script-decoder",
  "descriptor-decoder",
  "policy-builder",
  "multisig-wallet",
  "message-verification",
  "bip38-decrypt",
];

describe.each(PSBT_INSPECTOR_COIN_IDS)("a build of %s alone", (id) => {
  it("passes every startup and full check its composition selects", async () => {
    vi.resetModules();
    const [coin] = Object.values(await import(`../apps/psbt-inspector/src/coins/${id}.ts`));
    vi.doMock("../apps/psbt-inspector/src/inspector-coins.ts", () => ({ INSPECTOR_COINS: [coin] }));
    const { INSPECTOR_COINS } = await import("../apps/psbt-inspector/src/inspector-coins.ts");
    expect(INSPECTOR_COINS.map((entry) => entry.id)).toEqual([id]);
    const options = {
      hasCoin: (candidate) => candidate === id,
      has: (feature) => FEATURES.includes(feature),
    };
    const { startup, full } = selectedSelfTestSource("/workspace", options);
    expect(startup.length).toBeGreaterThan(0);
    const checks = await import(`../apps/psbt-inspector/src/self-test-${id}.ts`);
    // A failed known answer throws and fails the test, naming its check.
    for (const name of [...startup, ...full]) await checks[name].run();
    vi.doUnmock("../apps/psbt-inspector/src/inspector-coins.ts");
  }, 120_000);
});

it("covers every feature of the Inspector", async () => {
  const { TOOL_MANIFESTS } = await import("./tool-manifests.mjs");
  expect(TOOL_MANIFESTS["psbt-inspector"].features).toEqual(FEATURES);
});
