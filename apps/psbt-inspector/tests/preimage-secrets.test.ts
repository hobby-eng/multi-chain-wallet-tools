import { afterEach, describe, expect, it, vi } from "vitest";
import { bytesToHex } from "@ckd/core/crypto.js";

// Drives the actual calculator of the policy builder with an in-memory form and a synthetic phrase.
const PHRASE = "synthetic audit phrase";
const RAW = `${new TextEncoder().encode(PHRASE).length} bytes · ${bytesToHex(new TextEncoder().encode(PHRASE))}`;

class FormElement {
  readonly listeners = new Map<string, () => void>();
  readonly attributes = new Map<string, string>();
  readonly classes = new Set<string>();
  readonly classList = {
    toggle: (name: string, on: boolean): void => {
      if (on) this.classes.add(name);
      else this.classes.delete(name);
    },
  };
  readonly options: readonly { value: string; disabled: boolean }[] = [];
  value = "";
  type = "password";
  textContent = "";
  hidden = false;
  disabled = false;
  addEventListener(event: string, handler: () => void): void {
    this.listeners.set(event, handler);
  }
  setCustomValidity(): void {}
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  querySelector(): null {
    return null;
  }
  click(): void {
    this.listeners.get("click")?.();
  }
}

const windowListeners = new Map<string, () => void>();
const elements = new Map<string, FormElement>();
function element(id: string): FormElement {
  let found = elements.get(id);
  if (found === undefined) {
    found = new FormElement();
    elements.set(id, found);
  }
  return found;
}
const copied: string[] = [];

vi.mock("../src/ui-common.js", () => ({
  required: element,
  selectedNetwork: () => "testnet",
  syncNetworkChoice: () => undefined,
  copyPlainText: (text: string) => {
    copied.push(text);
    return Promise.resolve();
  },
}));
const { installPolicyBuilderFeature } = await import("../src/policy-builder-feature.js");
const { calculatePhrasePreimage } = await import("../src/preimage.js");

function setup(): void {
  elements.clear();
  windowListeners.clear();
  copied.length = 0;
  vi.stubGlobal(
    "window",
    Object.assign(Object.create(globalThis) as object, {
      addEventListener: (event: string, handler: () => void) => windowListeners.set(event, handler),
    }),
  );
  vi.stubGlobal("document", {
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => undefined,
  });
  for (const [id, value] of Object.entries({
    "builder-chain": "bitcoin",
    "builder-network": "testnet",
    "builder-wrapper": "p2wsh",
    "builder-key-order": "supplied",
    "policy-mode": "htlc",
    "lock-kind": "none",
    "second-lock-kind": "height",
  }))
    element(id).value = value;
  installPolicyBuilderFeature();
  element("preimage-phrase").value = PHRASE;
  element("calculate-preimage").click();
}

const secretOutputs = (): string[] =>
  ["preimage-raw", "preimage-normalized"].map((id) => element(id).textContent);

describe("the preimage calculator keeps its secrets off a masked page (AUD-035-SEC002, SEC003)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("says Hidden and refuses Copy while the phrase is masked", () => {
    setup();
    const { preimageHex } = calculatePhrasePreimage(PHRASE);
    expect(element("preimage-results").hidden).toBe(false);
    expect(secretOutputs()).toEqual(["Hidden", "Hidden"]);
    expect(element("preimage-normalized").attributes.get("aria-hidden")).toBe("true");
    expect(element("copy-preimage-normalized").disabled).toBe(true);
    element("copy-preimage-normalized").click();
    expect(copied).toEqual([]);

    element("toggle-preimage-visibility").click();
    expect(secretOutputs()).toEqual([RAW, preimageHex]);
    expect(element("copy-preimage-normalized").disabled).toBe(false);
    element("copy-preimage-normalized").click();
    expect(copied).toEqual([preimageHex]);

    // Blur masks the phrase again; a click that was already on its way copies nothing.
    windowListeners.get("blur")?.();
    expect(secretOutputs()).toEqual(["Hidden", "Hidden"]);
    element("copy-preimage-normalized").disabled = false;
    element("copy-preimage-normalized").click();
    expect(copied).toEqual([preimageHex]);
  });

  it("empties the phrase and every result on pagehide and keeps calculating after", () => {
    setup();
    element("toggle-preimage-visibility").click();
    windowListeners.get("pagehide")?.();
    expect(element("preimage-phrase").value).toBe("");
    expect(element("preimage-results").hidden).toBe(true);
    for (const id of [
      "preimage-raw",
      "preimage-normalized",
      "preimage-normalization",
      "preimage-sha256",
      "preimage-hash256",
      "preimage-ripemd160",
      "preimage-hash160",
    ])
      expect(element(id).textContent, id).toBe("");
    expect(element("copy-preimage-normalized").disabled).toBe(true);

    element("preimage-phrase").value = PHRASE;
    element("calculate-preimage").click();
    expect(element("preimage-sha256").textContent).toBe(
      calculatePhrasePreimage(PHRASE).commitments.sha256,
    );
    expect(secretOutputs()).toEqual(["Hidden", "Hidden"]);
  });
});

describe("calculatePhrasePreimage wipes its working copies (AUD-035-SEC006)", () => {
  afterEach(() => vi.restoreAllMocks());

  // Shorter than, exactly and longer than the 32 bytes of a Miniscript preimage.
  it.each(["short", "x".repeat(32), "y".repeat(40)])(
    "zeroes the UTF-8 bytes of %j and returns exact hashes",
    (phrase) => {
      const encode = TextEncoder.prototype.encode;
      const captured: Uint8Array[] = [];
      vi.spyOn(TextEncoder.prototype, "encode").mockImplementation(function (
        this: TextEncoder,
        text?: string,
      ) {
        const bytes = encode.call(this, text);
        captured.push(bytes);
        return bytes;
      });
      const result = calculatePhrasePreimage(phrase);
      vi.restoreAllMocks();
      const expected = new TextEncoder().encode(phrase);
      expect(result.rawUtf8Hex).toBe(bytesToHex(expected));
      expect(captured).toHaveLength(1);
      expect(captured[0]?.every((byte) => byte === 0)).toBe(true);
    },
  );

  it("refuses an empty phrase before encoding it", () => {
    const encode = vi.spyOn(TextEncoder.prototype, "encode");
    expect(() => calculatePhrasePreimage("")).toThrow(/Enter a phrase/u);
    expect(encode).not.toHaveBeenCalled();
  });
});
