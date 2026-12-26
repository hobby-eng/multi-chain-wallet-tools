import { afterEach, describe, expect, it, vi } from "vitest";
import { CompleteIdPage } from "../../../test/support/complete-id-page.js";
import { edit } from "../../key-derivation/tests/fake-recovery-page.js";
import { installPolicyBuilderFeature } from "../src/policy-builder-feature.js";

// The x-only keys of the public secp256k1 generator multiples G, 2G and 3G, in lexicographic order.
const X_ONLY = [
  "79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
  "c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5",
  "f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9",
];
// multi_a(3,G,2G,3G) as BIP342 Tapscript: <key> OP_CHECKSIG (ac), <key> OP_CHECKSIGADD (ba) for
// each further key, then OP_3 (53) OP_NUMEQUAL (9c); each key is pushed by 0x20.
const MULTI_A_LEAF = `20${X_ONLY[0]}ac20${X_ONLY[1]}ba20${X_ONLY[2]}ba539c`;

/** The real policy builder on a synthetic page: the script row with its static Copy button. */
function builderPage(): { page: CompleteIdPage; copied: string[] } {
  const page = new CompleteIdPage();
  const copied: string[] = [];
  vi.stubGlobal("navigator", {
    clipboard: { writeText: (text: string) => Promise.resolve(void copied.push(text)) },
  });
  const row = page.add("redeem-script-row", "div", page.add("builder-panel", "section"));
  page.add("redeem-script", "code", row);
  const copy = page.createElement("button");
  copy.dataset.copy = "redeem-script";
  row.append(copy);
  // The synthetic page has no native select options or validity messages; each menu offers the
  // values its test writes.
  for (const [id, values] of [
    ["builder-wrapper", ["p2wsh", "p2sh", "p2tr", "p2tr-musig2"]],
    ["lock-kind", ["none", "height", "time", "relative-blocks", "relative-time"]],
    ["second-lock-kind", ["height", "time", "relative-blocks", "relative-time"]],
  ] as const)
    Object.assign(page.require(id), {
      options: values.map((value) => ({ value, disabled: false })),
    });
  for (const id of ["public-keys", "recovery-public-key", "emergency-public-keys"])
    Object.assign(page.require(id), { setCustomValidity: () => undefined });
  const values: Readonly<Record<string, string>> = {
    "builder-chain": "bitcoin",
    "builder-network": "mainnet",
    "builder-wrapper": "p2tr-musig2",
    "builder-key-order": "bip67",
    "policy-mode": "locked-multisig",
    "required-signatures": "3",
    "public-keys": X_ONLY.map((key) => `02${key}`).join("\n"),
    "lock-kind": "none",
    // The other menus hold the values the page selects first.
    "time-unit": "days",
    "second-lock-kind": "height",
    "second-time-unit": "days",
    "htlc-hash-kind": "sha256",
    "staged-multipath-choice": "0",
    "custom-miniscript-context": "p2wsh",
  };
  for (const [id, value] of Object.entries(values)) page.require(id).value = value;
  installPolicyBuilderFeature();
  return { page, copied };
}

/** The Copy button of the policy script row. */
const copyButton = (page: CompleteIdPage): HTMLButtonElement =>
  page.require("redeem-script-row").querySelector("button") as unknown as HTMLButtonElement;

describe("the builder offers the policy script only where the output has one (AUD-041-UI010)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("hides the script row of MuSig2 and copies the leaf of a script path, twice over", async () => {
    const { page, copied } = builderPage();
    const build = (): void => {
      page.require("build-policy").click();
      expect(page.require("builder-error").hidden, page.require("builder-error").textContent).toBe(
        true,
      );
      expect(page.require("policy-results").hidden).toBe(false);
    };
    for (let round = 1; round <= 2; round += 1) {
      edit(page.require("builder-wrapper"), "p2tr-musig2", "change");
      build();
      expect(page.require("policy-descriptor").textContent).toMatch(/^tr\(musig\(/u);
      expect(page.require("redeem-script").textContent).toBe("");
      expect(page.require("redeem-script-row").hidden, `MuSig2, round ${round}`).toBe(true);
      // The hidden row's Copy is disabled too, so no route reaches it (AUD-041-UI010).
      expect(copyButton(page).disabled, `MuSig2 Copy, round ${round}`).toBe(true);

      edit(page.require("builder-wrapper"), "p2tr", "change");
      build();
      expect(page.require("redeem-script-row").hidden, `script path, round ${round}`).toBe(false);
      expect(copyButton(page).disabled, `script path Copy, round ${round}`).toBe(false);
      page.require("redeem-script-row").querySelector("button")?.click();
      await vi.waitFor(() => expect(copied).toHaveLength(round));
      expect(copied.at(-1)).toBe(MULTI_A_LEAF);
    }
  });

  it("leaves the policy as it is when a MuSig2 output cannot take the hashlock (AUD-046-UI001)", () => {
    const { page } = builderPage();
    page.require("preimage-phrase").value = "abc";
    page.require("calculate-preimage").click();
    const digest = page.require("preimage-sha256").textContent;
    expect(digest).toMatch(/^[0-9a-f]{64}$/u);
    page.require("use-preimage-builder").click();
    expect(page.require("preimage-error").hidden).toBe(false);
    expect(page.require("preimage-error").textContent).toMatch(/^A MuSig2 output has no script/u);
    expect(page.require("policy-mode").value).toBe("locked-multisig");

    for (const wrapper of ["p2wsh", "p2sh", "p2tr"]) {
      edit(page.require("builder-wrapper"), wrapper, "change");
      page.require("use-preimage-builder").click();
      expect(page.require("preimage-error").hidden, wrapper).toBe(true);
      expect(page.require("policy-mode").value, wrapper).toBe("htlc");
      expect(page.require("htlc-hash-digest").value, wrapper).toBe(digest);
      expect(page.require("lock-kind").value, wrapper).toBe("relative-blocks");
      page.require("policy-mode").value = "locked-multisig";
    }
  });

  it("refuses to copy an empty field instead of clearing the clipboard", async () => {
    const { page, copied } = builderPage();
    // The page writes the error line hidden.
    page.require("builder-error").hidden = true;
    page.require("redeem-script-row").querySelector("button")?.click();
    await vi.waitFor(() => expect(page.require("builder-error").hidden).toBe(false));
    expect(page.require("builder-error").textContent).toBe("There is nothing to copy.");
    expect(copied).toEqual([]);
  });
});
