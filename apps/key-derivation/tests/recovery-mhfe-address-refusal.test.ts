import { afterEach, describe, expect, it, vi } from "vitest";

// The test never compiles the package's WebAssembly; the import only needs a value.
vi.mock("@ckd/recovery-mhfe-wasm/runtime/mhfe.wasm", () => ({ default: new Uint8Array() }));

import * as registry from "@ckd/coins/registry.js";
import { MhfeError } from "@ckd/recovery-mhfe-wasm/runtime/runtime.js";
import { detectMultiChainMatcherTargets } from "@ckd/recovery/matcher-targets-multichain.js";
import { MhfeAddressRefusal } from "../src/ui/recovery-mhfe-address-refusal.js";
import type { MhfeEngine } from "../src/ui/recovery-mhfe-engine.js";
import { SearchReference } from "../src/ui/recovery-mhfe-search-reference.js";
import { installPage } from "./fake-mhfe-page.js";

// MHFE's refusal of an address that its own comparison does not read (INVALID_ADDRESS), said in
// plain words: an address of another coin of the Deriver, which the Wallet Matcher's real target
// detection reads; any other keeps MHFE's own reason, such as a wrong checksum or form, or a script
// address of its own coin. Public vectors: the first Hedera
// Ed25519 alias and Solana address of "abandon … about"
// (packages/wallet-recovery/tests/single-key-matcher.test.ts).

const HEDERA_ALIAS =
  "0.0.302a300506032b657003210010fcec8c5db29aeab62272a08be39b1ec75eba50624351fba9948ff5d3d78ecf";
const SOLANA = "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk";
/** The first native SegWit address of the zero-12 container with its last character changed. */
const BROKEN = "bc1qpph2gpw6eyuhl0gm6w5hcml80rvy3th3l0l9qx";
const FINGERPRINT = "The wallet's master key fingerprint works for any coin.";
const REFUSED = new MhfeError("INVALID_ADDRESS", "the address cannot be used for the check");

/** MHFE's coins of an address search, as its parameters give them, in MHFE's order. */
const walletParameters = async () => ({
  coins: [
    { id: "ethereum", name: "Ethereum", addressForms: "0x…" },
    { id: "bitcoin", name: "Bitcoin", addressForms: "1…, 3…, bc1q… or bc1p…" },
    { id: "dash", name: "Dash", addressForms: "X… or 7…" },
  ],
});
const ENGINE = { walletParameters } as unknown as MhfeEngine;
const CONTEXT = { registry, detectTargets: detectMultiChainMatcherTargets } as never;

describe("MHFE's refusal of an address, in plain words", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  for (const [coin, address] of [
    ["Hedera", HEDERA_ALIAS],
    ["Solana", SOLANA],
  ] as const)
    it(`names ${coin}, the coins MHFE compares in the Coin menu's order, and the fingerprint`, async () => {
      const said = await new MhfeAddressRefusal(ENGINE, CONTEXT).explain(
        REFUSED,
        ` ${address} `,
        FINGERPRINT,
      );
      expect(said).toMatchObject({
        code: "wallet.mhfe-address.coin",
        message: `${coin} addresses are not searched here: MHFE's search compares addresses of Bitcoin, Dash or Ethereum only. ${FINGERPRINT}`,
      });
    });

  for (const [what, address] of [
    ["a wrong checksum", BROKEN],
    // A Bitcoin Cash P2SH CashAddr (the CashAddr specification's vector): valid, but a script
    // address, which MHFE names and the Wallet Matcher does not read.
    [
      "a script address of MHFE's own coin",
      "bitcoincash:ppm2qsznhks23z7629mms6s4cwef74vcwvn0h829pq",
    ],
  ] as const)
    it(`keeps MHFE's own reason for an address no coin of the page reads: ${what}`, async () => {
      const said = await new MhfeAddressRefusal(ENGINE, CONTEXT).explain(
        REFUSED,
        address,
        FINGERPRINT,
      );
      expect(said).toBe(REFUSED);
    });

  it("passes every other cause on as it is", async () => {
    const other = new MhfeError("INVALID_FINGERPRINT", "invalid master key fingerprint");
    const refusal = new MhfeAddressRefusal(ENGINE, CONTEXT);
    expect(await refusal.explain(other, HEDERA_ALIAS, FINGERPRINT)).toBe(other);
    const plain = new Error("Type an address of the wallet.");
    expect(await refusal.explain(plain, HEDERA_ALIAS, FINGERPRINT)).toBe(plain);
  });

  it("keeps MHFE's own reason for an address of one of its coins, which says what is wrong", async () => {
    const refusal = new MhfeAddressRefusal(ENGINE, CONTEXT);
    // A valid Bitcoin address that MHFE refuses for another reason, such as a coin chosen that is
    // not the address's.
    const own = new MhfeError("INVALID_ADDRESS", "it is not an address of Litecoin");
    expect(
      await refusal.explain(own, "bc1qpph2gpw6eyuhl0gm6w5hcml80rvy3th3l0l9qu", FINGERPRINT),
    ).toBe(own);
  });

  it("keeps MHFE's own reason in a build without the Wallet Matcher, which cannot read the coin", async () => {
    vi.resetModules();
    vi.doMock("../src/ui/recovery-mhfe-matcher-route-selection.js", () => ({
      mhfeMatcherRoute: undefined,
    }));
    try {
      const { MhfeAddressRefusal: WithoutMatcher } =
        await import("../src/ui/recovery-mhfe-address-refusal.js");
      // The modules are loaded anew, so the refusal is made with their own error class.
      const { MhfeError: LoadedAnew } = await import("@ckd/recovery-mhfe-wasm/runtime/runtime.js");
      const own = new LoadedAnew("INVALID_ADDRESS", "the address cannot be used for the check");
      expect(
        await new WithoutMatcher(ENGINE, CONTEXT).explain(own, HEDERA_ALIAS, FINGERPRINT),
      ).toBe(own);
    } finally {
      vi.doUnmock("../src/ui/recovery-mhfe-matcher-route-selection.js");
      vi.resetModules();
    }
  });

  it("says the refusal in the search line before any work, with whose fingerprint serves", async () => {
    vi.useFakeTimers();
    try {
      const prefix = "mhfe-repair-missing";
      const element = installPage();
      const engine = {
        walletParameters,
        wallet: async () => ({
          describeAddress: async () => {
            throw REFUSED;
          },
        }),
      } as unknown as MhfeEngine;
      const reference = new SearchReference(
        engine,
        prefix,
        new MhfeAddressRefusal(engine, CONTEXT),
      );
      element(`#${prefix}-coin`).value = "from-address";
      reference.show({ form: "address", wallet: "container" });
      element(`#${prefix}-reference`).value = HEDERA_ALIAS;
      element(`#${prefix}-reference`).dispatchEvent(new Event("input"));
      await vi.advanceTimersByTimeAsync(400);
      expect(element(`#${prefix}-search`).textContent).toBe(
        "Hedera addresses are not searched here: MHFE's search compares addresses of Bitcoin, Dash or Ethereum only. " +
          "The master key fingerprint of the container's own wallet works for any coin: eight hex digits, shown on the container's card when it was made.",
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
