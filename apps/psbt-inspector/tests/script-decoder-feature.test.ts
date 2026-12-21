import { afterEach, describe, expect, it, vi } from "vitest";
import { HDKey } from "@scure/bip32";
import { p2ms, p2sh } from "@scure/btc-signer";
import { CompleteIdPage } from "@ckd/test-support/complete-id-page.js";
import { installScriptDecoderFeature } from "../src/script-decoder-feature.js";
import { BIP390_XPUBS } from "./psbt-fixtures.js";

/** The Script decoder tab on a fake page, with `input` in its field. */
function decoderPage(input: string, role = "spending"): CompleteIdPage {
  const page = new CompleteIdPage();
  page.require("script-chain").value = "bitcoin";
  page.require("script-network").value = "mainnet";
  page.require("script-role").value = role;
  page.require("script-branch").value = "0";
  page.require("script-wildcard-index").value = "0";
  page.require("script-input").value = input;
  installScriptDecoderFeature({ script: true, descriptor: true });
  return page;
}

/** What the page shows after Decode script: the error line, or null when the result shows. */
function decoded(page: CompleteIdPage): string | null {
  page.require("decode-script").click();
  const error = page.require("script-error");
  expect(page.require("script-results").hidden).toBe(!error.hidden);
  return error.hidden ? null : error.textContent;
}

afterEach(() => vi.unstubAllGlobals());

describe("a Script whose pushes run out says where it breaks (AUD-041-UI008)", () => {
  it.each([
    ["050102", "Malformed Script: the push at byte 0 needs 5 bytes, and 2 follow it."],
    ["514c", "Malformed Script: OP_PUSHDATA1 at byte 1 has no length byte."],
    ["4c0501", "Malformed Script: the push at byte 0 needs 5 bytes, and 1 follow it."],
    ["4d01", "Malformed Script: OP_PUSHDATA2 at byte 0 has no two length bytes."],
    ["4d050001", "Malformed Script: the push at byte 0 needs 5 bytes, and 1 follow it."],
    ["4e010000", "Malformed Script: OP_PUSHDATA4 at byte 0 has no four length bytes."],
    ["4e0500000001", "Malformed Script: the push at byte 0 needs 5 bytes, and 1 follow it."],
  ])("shows the parser's reason for %s in both roles", (hex, reason) => {
    expect(decoded(decoderPage(hex))).toBe(reason);
    expect(decoded(decoderPage(hex, "script-pubkey"))).toBe(reason);
  });

  it.each([
    ["   ", "Malformed Script hex: enter at least one byte."],
    ["zz", "Malformed Script hex: only hexadecimal characters and whitespace are allowed."],
    ["515", "Malformed Script hex: odd-length hex is missing one nibble."],
  ])("shows the reason hex %j is no Script in both roles", (text, reason) => {
    expect(decoded(decoderPage(text))).toBe(reason);
    expect(decoded(decoderPage(text, "script-pubkey"))).toBe(reason);
  });

  it("decodes the complete control script", () => {
    const page = decoderPage("51");
    expect(decoded(page)).toBeNull();
    expect(page.require("script-asm").textContent).toBe("OP_1");
  });

  it("keeps the general message for a failure that is no refusal of the input", () => {
    const page = decoderPage("51");
    const operations = page.require("script-operations");
    const clear = operations.replaceChildren.bind(operations);
    // Fault: the browser refuses to insert the rendered operation rows (a DOMException such as
    // HierarchyRequestError), which no input causes; emptying the list still works.
    operations.replaceChildren = (...nodes) => {
      if (nodes.length > 0) throw new DOMException("Refused", "HierarchyRequestError");
      clear();
    };
    expect(decoded(page)).toBe("The decoded result could not be displayed.");
  });
});

describe("a changed branch or index retires the shown output at once (AUD-041-UI002)", () => {
  const [X, Y] = BIP390_XPUBS;
  const RANGED = `sh(multi(2,${X}/<0;1>/*,${Y}/<0;1>/*))`;
  /** The P2SH address of the two child keys at `branch` and `index`, made by Scure BTC Signer. */
  const address = (branch: number, index: number): string => {
    const keys = [X, Y].map(
      (xpub) => HDKey.fromExtendedKey(xpub).deriveChild(branch).deriveChild(index).publicKey!,
    );
    return p2sh(p2ms(2, keys)).address!;
  };
  /** Every text the descriptor's result shows. */
  const shown = (page: CompleteIdPage): string =>
    page
      .require("script-wrappers")
      .descendants()
      .map((element) => element.textContent)
      .join("\n");
  /** The page with the ranged descriptor decoded on branch 0 at index 5. */
  const decodedAtFive = (): CompleteIdPage => {
    const page = decoderPage(RANGED);
    page.require("script-wildcard-index").value = "5";
    expect(decoded(page)).toBeNull();
    expect(shown(page)).toContain(address(0, 5));
    return page;
  };
  /** Sets `id` to `value` as the browser does for a key press, a paste or a spinner step. */
  const edit = (page: CompleteIdPage, id: string, value: string, events: readonly string[]) => {
    const field = page.require(id);
    field.value = value;
    for (const type of events) field.dispatchEvent(new Event(type, { bubbles: true }));
  };

  it.each([
    ["typing", 6, ["input"]],
    ["pasting", 16, ["input"]],
    ["a spinner step", 6, ["input", "change"]],
  ] as const)(
    "hides the index 5 output on %s, before the field loses focus",
    (_, index, events) => {
      const page = decodedAtFive();
      edit(page, "script-wildcard-index", String(index), events);
      expect(page.require("script-results").hidden).toBe(true);
      expect(shown(page)).toBe("");
      // The blur's change event leaves it hidden; Decode script shows the new index.
      edit(page, "script-wildcard-index", String(index), ["change"]);
      expect(page.require("script-results").hidden).toBe(true);
      expect(decoded(page)).toBeNull();
      expect(shown(page)).toContain(address(0, index));
      expect(shown(page)).not.toContain(address(0, 5));
    },
  );

  it("hides the output when the index is cleared and refuses to decode without one", () => {
    const page = decodedAtFive();
    edit(page, "script-wildcard-index", "", ["input"]);
    expect(page.require("script-results").hidden).toBe(true);
    expect(decoded(page)).toBe(
      "Descriptor wildcard index must be an integer from 0 to 2147483647.",
    );
    expect(shown(page)).toBe("");
  });

  it("hides the output when the branch changes", () => {
    const page = decodedAtFive();
    edit(page, "script-branch", "1", ["input"]);
    expect(page.require("script-results").hidden).toBe(true);
    expect(decoded(page)).toBeNull();
    expect(shown(page)).toContain(address(1, 5));
  });
});
