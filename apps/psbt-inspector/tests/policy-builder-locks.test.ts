import { afterEach, describe, expect, it, vi } from "vitest";

// Drive the actual Build button and real policy compiler with an in-memory form. No signing,
// generated private keys or derived expectations: these are public secp256k1 generator multiples.
const PRIMARY = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
const RECOVERY = "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5";
const EMERGENCY = "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9";
// The master tpub of BIP32 test vector 1's seed, for a staged ranged key on the testnet form.
const ACCOUNT =
  "tpubD6NzVbkrYhZ4XgiXtGrdW5XDAPFCL9h7we1vwNCpn8tGbBcgfVYjXyhWo4E1xkh56hjod1RhGjxbaTLV3X4FyWuejifB9jusQ46QzG87VKp";

class BuilderElement {
  readonly listeners = new Map<string, () => void>();
  readonly attributes = new Map<string, string>();
  readonly classes = new Set<string>();
  readonly classList = {
    toggle: (name: string, on: boolean): void => {
      if (on) this.classes.add(name);
      else this.classes.delete(name);
    },
  };
  // A select's options; the in-memory form offers every value its test writes.
  readonly options: readonly { value: string; disabled: boolean }[] = [];
  value = "";
  textContent = "";
  hidden = false;
  disabled = false;
  // A number field's state: badInput while its text is no number, which no test types.
  readonly validity = { badInput: false };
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

/** The window's listeners the page adds, by event. */
const windowListeners = new Map<string, () => void>();
const elements = new Map<string, BuilderElement>();
function element(id: string): BuilderElement {
  let found = elements.get(id);
  if (found === undefined) {
    found = new BuilderElement();
    elements.set(id, found);
  }
  return found;
}

vi.mock("../src/ui-common.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/ui-common.js")>()),
  required: element,
  selectedNetwork: () => "testnet",
  syncNetworkChoice: () => undefined,
}));
const { installPolicyBuilderFeature } = await import("../src/policy-builder-feature.js");

function setup(chain = "bitcoin"): void {
  elements.clear();
  // Copy feedback takes the page window's timers; Node's global timers are the same functions. The
  // page masks the preimage phrase on the window's blur and the document's hiding.
  vi.stubGlobal(
    "window",
    Object.assign(Object.create(globalThis) as object, {
      addEventListener: (event: string, handler: () => void) => windowListeners.set(event, handler),
    }),
  );
  vi.stubGlobal("document", {
    // The custom Miniscript fields, which pages without Bitcoin leave out, are found by selector.
    querySelector: (selector: string) =>
      selector.startsWith("#custom-miniscript") ? element(selector.slice(1)) : null,
    querySelectorAll: () => [],
    addEventListener: () => undefined,
  });
  const values: Record<string, string> = {
    "builder-chain": chain,
    "builder-network": "testnet",
    "builder-wrapper": "p2wsh",
    "builder-key-order": "supplied",
    "policy-mode": "staged-recovery",
    "required-signatures": "1",
    "public-keys": PRIMARY,
    "recovery-public-key": RECOVERY,
    "recovery-required": "1",
    "emergency-public-keys": EMERGENCY,
    "emergency-required": "1",
    "lock-kind": "relative-time",
    "lock-value": "1",
    "time-unit": "seconds",
    "second-lock-kind": "relative-time",
    "second-lock-value": "2",
    "second-time-unit": "seconds",
    // Each select holds one of its options, as on the page.
    "htlc-hash-kind": "sha256",
    "custom-miniscript-context": "p2wsh",
  };
  for (const [id, value] of Object.entries(values)) element(id).value = value;
  installPolicyBuilderFeature();
}

/** The delay of a BIP68 time-based operand: its low 16 bits count 512-second units. */
const encodedSeconds = (operand: number): string => `${(operand & 0xffff) * 512} seconds`;

/**
 * Builds the staged recovery of the form and checks both locks: their operands, and the expression
 * naming each as older() with the delay the operand encodes (AUD-041-UI004).
 */
function expectPolicy(
  firstOperand: number,
  secondOperand: number,
  delay: (operand: number) => string = encodedSeconds,
): void {
  element("build-policy").click();
  expect(element("builder-error").hidden, element("builder-error").textContent).toBe(true);
  expect(element("policy-results").hidden).toBe(false);
  expect(element("policy-expression").textContent).toBe(
    `or(primary-key,older(${delay(firstOperand)},first-recovery-key),older(${delay(secondOperand)},second-recovery-key))`,
  );
  expect(element("policy-miniscript").textContent).toBe(
    `or_d(pk(${PRIMARY}),or_i(and_v(v:pkh(${RECOVERY}),older(${firstOperand})),and_v(v:pkh(${EMERGENCY}),older(${secondOperand}))))`,
  );
}

describe("both policy-builder locks use the same time-unit owner (AUD-024-ARC003)", () => {
  afterEach(() => vi.unstubAllGlobals());

  // Literal expectations use the builder's 30-day month and BIP68's upward 512-second rounding.
  // The form's values are 1 and 2 of each unit.
  const cases = [
    { unit: "seconds", firstOperand: 4_194_305, secondOperand: 4_194_305 },
    { unit: "minutes", firstOperand: 4_194_305, secondOperand: 4_194_305 },
    { unit: "hours", firstOperand: 4_194_312, secondOperand: 4_194_319 },
    { unit: "days", firstOperand: 4_194_473, secondOperand: 4_194_642 },
    { unit: "months", firstOperand: 4_199_367, secondOperand: 4_204_429 },
  ];
  for (const chain of ["bitcoin", "dash"]) {
    for (const { unit, firstOperand, secondOperand } of cases) {
      it(`builds both ${chain} recovery branches in ${unit}`, () => {
        setup(chain);
        element("time-unit").value = unit;
        element("second-time-unit").value = unit;
        expectPolicy(firstOperand, secondOperand);
      });
    }
  }

  it("keeps separate selectors and rounds each delay up", () => {
    setup();
    element("time-unit").value = "days";
    element("second-time-unit").value = "months";
    expectPolicy(4_194_473, 4_204_429);
    expect(element("policy-requirement").textContent).toContain(
      "86528 seconds (169 × 512-second units)",
    );
    expect(element("policy-requirement").textContent).toContain(
      "5184000 seconds (10125 × 512-second units)",
    );
  });

  it("does not multiply block delays even with an irrelevant time selector", () => {
    setup();
    element("lock-kind").value = "relative-blocks";
    element("second-lock-kind").value = "relative-blocks";
    element("time-unit").value = "months";
    element("second-time-unit").value = "weeks";
    expectPolicy(1, 2, (blocks) => `${blocks} ${blocks === 1 ? "block" : "blocks"}`);
  });

  it("accepts the largest BIP68 duration through both controls", () => {
    setup();
    element("lock-value").value = "33553920";
    element("second-lock-value").value = "33553920";
    expectPolicy(4_259_839, 4_259_839);
  });

  for (const second of [false, true]) {
    const prefix = second ? "second-" : "";
    const name = second ? "second" : "first";
    for (const unit of ["weeks", "constructor", ""]) {
      it(`refuses unsupported ${name} time unit ${JSON.stringify(unit)}`, () => {
        setup();
        element(`${prefix}time-unit`).value = unit;
        element("build-policy").click();
        expect(element("policy-results").hidden).toBe(true);
        expect(element("builder-error").hidden).toBe(false);
        expect(element("builder-error").textContent).toBe("Unsupported relative time unit.");
      });
    }
    for (const value of ["-1", "0.5", "33553921"]) {
      it(`refuses invalid ${name} relative-time value ${value}`, () => {
        setup();
        element(`${prefix}lock-value`).value = value;
        element("build-policy").click();
        expect(element("policy-results").hidden).toBe(true);
        expect(element("builder-error").hidden).toBe(false);
        expect(element("builder-error").textContent).toBe(
          value === "33553921"
            ? "Relative time delay is too large."
            : value === "0.5"
              ? "Lock value must be a whole number."
              : "Lock value is outside the supported script-number range.",
        );
      });
    }
  }
});

describe("the threshold row reads the compiled branches, not unused form fields (AUD-034-UI001)", () => {
  afterEach(() => vi.unstubAllGlobals());

  function build(values: Record<string, string>, chain = "bitcoin"): void {
    setup(chain);
    for (const [id, value] of Object.entries(values)) element(id).value = value;
    element("build-policy").click();
    expect(element("builder-error").hidden, element("builder-error").textContent).toBe(true);
  }

  it("shows the HTLC fallback threshold and ignores a key left in the emergency field", () => {
    const digest = "11".repeat(32);
    build({
      "policy-mode": "htlc",
      "recovery-public-key": `${RECOVERY}\n${EMERGENCY}`,
      "recovery-required": "2",
      "lock-kind": "relative-blocks",
      "lock-value": "144",
      "htlc-hash-kind": "sha256",
      "htlc-hash-digest": digest,
    });
    expect(element("policy-miniscript").textContent).toBe(
      `andor(pk(${PRIMARY}),sha256(${digest}),and_v(v:older(144),multi(2,${RECOVERY},${EMERGENCY})))`,
    );
    expect(element("policy-requirement").textContent).toContain(
      "1-of-1 plus an exact 32-byte sha256 preimage immediately OR 2-of-2 after:",
    );
    expect(element("policy-threshold").textContent).toBe("Primary: 1 of 1\nRecovery: 2 of 2");
  });

  it("keeps staged recovery at 1-of-1 after an escalating threshold was entered", () => {
    build({ "recovery-required": "2", "emergency-required": "3" });
    expect(element("policy-threshold").textContent).toBe(
      "Primary: 1 of 1\nRecovery: 1 of 1\nEmergency: 1 of 1",
    );
  });

  it("counts the primary keys for the decayed branch and every key for the expanded one", () => {
    const lock = { "lock-kind": "relative-blocks", "lock-value": "144" };
    build(
      {
        ...lock,
        "policy-mode": "decaying-multisig",
        "public-keys": `${PRIMARY}\n${RECOVERY}\n${EMERGENCY}`,
        "required-signatures": "2",
        "recovery-required": "1",
      },
      "dash",
    );
    expect(element("policy-expression").textContent).toBe(
      "or(2-of-3,older(144 blocks,decayed:1-of-3))",
    );
    expect(element("policy-threshold").textContent).toBe("Primary: 2 of 3\nDecayed: 1 of 3");
    build(
      {
        ...lock,
        "policy-mode": "expanding-multisig",
        "public-keys": `${PRIMARY}\n${RECOVERY}`,
        "required-signatures": "2",
        "recovery-public-key": EMERGENCY,
        "recovery-required": "2",
      },
      "dash",
    );
    expect(element("policy-expression").textContent).toBe(
      "or(2-of-2,older(144 blocks,expanded:2-of-3))",
    );
    expect(element("policy-threshold").textContent).toBe("Primary: 2 of 2\nExpanded: 2 of 3");
  });
});

describe("the Build button reads the chain the page offers (R64 M-1)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("refuses a blank chain instead of building a Bitcoin output", () => {
    // A select whose value has no option reads "": in a build without Bitcoin, setting the chain
    // to "bitcoin" leaves it so.
    setup("");
    element("build-policy").click();
    expect(element("builder-error").hidden).toBe(false);
    expect(element("builder-error").textContent).toBe("Select a supported Inspector chain.");
    expect(element("policy-results").hidden).toBe(true);
    expect(element("policy-address").textContent).toBe("");
  });
});

describe("a refused policy leaves nothing of the policy built before it (AUD-039-FUN001)", () => {
  afterEach(() => vi.unstubAllGlobals());

  const outputs = [
    "policy-address",
    "policy-threshold",
    "policy-requirement",
    "policy-compatibility",
    "policy-descriptor",
    "policy-miniscript",
    "policy-miniscript-asm",
    "policy-miniscript-analysis",
    "policy-expression",
    "redeem-script",
    "policy-script-pubkey",
  ];

  // The edits below raise no input event, so only Build itself can retire the earlier output.
  function buildThenRefuse(edit: () => void, message: string): void {
    element("build-policy").click();
    expect(element("builder-error").hidden, element("builder-error").textContent).toBe(true);
    expect(element("policy-address").textContent).not.toBe("");
    edit();
    element("build-policy").click();
    expect(element("builder-error").hidden).toBe(false);
    expect(element("builder-error").textContent).toBe(message);
    expect(element("policy-results").hidden).toBe(true);
    for (const id of outputs) expect(element(id).textContent, id).toBe("");
  }

  for (const context of ["p2wsh", "tapscript"]) {
    it(`after a custom ${context} Miniscript`, () => {
      setup();
      const key = context === "tapscript" ? PRIMARY.slice(2) : PRIMARY;
      element("policy-mode").value = "custom-miniscript";
      element("custom-miniscript-context").value = context;
      element("custom-miniscript").value = `and_v(v:pk(${key}),hash160(${"11".repeat(20)}))`;
      buildThenRefuse(() => {
        element("custom-miniscript").value = `and_v(v:pk(${key}),hash160(${"11".repeat(21)}))`;
      }, "Invalid hashlock: hash160() requires exactly 20 digest bytes encoded as hexadecimal.");
    });
  }

  for (const context of ["p2wsh", "tapscript"]) {
    it(`after a custom ${context} key check without a complete top level`, () => {
      setup();
      const key = context === "tapscript" ? PRIMARY.slice(2) : PRIMARY;
      element("policy-mode").value = "custom-miniscript";
      element("custom-miniscript-context").value = context;
      element("custom-miniscript").value = `pk(${key})`;
      buildThenRefuse(() => {
        element("custom-miniscript").value = `pk_h(${key})`;
      }, "Bitcoin Core refuses this Miniscript policy: its top level is not a complete Miniscript expression (type B). Nothing was built.");
    });
  }

  for (const wrapper of ["p2wsh", "p2sh", "p2tr"]) {
    it(`after an HTLC preset in ${wrapper}`, () => {
      setup();
      for (const [id, value] of Object.entries({
        "builder-wrapper": wrapper,
        "policy-mode": "htlc",
        "lock-kind": "relative-blocks",
        "lock-value": "144",
        "htlc-hash-kind": "sha256",
        "htlc-hash-digest": "11".repeat(32),
      }))
        element(id).value = value;
      buildThenRefuse(() => {
        element("htlc-hash-digest").value = "11".repeat(31);
      }, "Invalid hashlock: sha256() requires exactly 32 digest bytes encoded as hexadecimal.");
    });
  }
});

describe("the hashlock preimage phrase", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is masked again when the page loses focus, as the BIP38 fields are", () => {
    setup();
    const phrase = element("preimage-phrase") as BuilderElement & { type?: string };
    element("toggle-preimage-visibility").click();
    expect(phrase.type).toBe("text");
    windowListeners.get("blur")?.();
    expect(phrase.type).toBe("password");
  });
});

describe("the builder reads its typed numbers exactly (AUD-041-FUN004)", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Builds with the form of setup() changed by `values`; the error shown, or "" for a result. */
  function buildWith(values: Record<string, string>): string {
    setup();
    for (const [id, value] of Object.entries(values)) element(id).value = value;
    element("build-policy").click();
    expect(element("policy-results").hidden).toBe(!element("builder-error").hidden);
    return element("builder-error").hidden ? "" : element("builder-error").textContent;
  }
  const locked = {
    "policy-mode": "locked-multisig",
    "public-keys": `${PRIMARY}\n${RECOVERY}\n${EMERGENCY}`,
    "required-signatures": "2",
    "lock-kind": "relative-blocks",
    "lock-value": "144",
  };
  const decaying = { ...locked, "policy-mode": "decaying-multisig", "recovery-required": "1" };
  const escalating = {
    ...locked,
    "policy-mode": "escalating-recovery",
    "public-keys": PRIMARY,
    "required-signatures": "1",
    "recovery-public-key": RECOVERY,
    "recovery-required": "1",
    "emergency-public-keys": EMERGENCY,
    "emergency-required": "1",
    "second-lock-kind": "relative-blocks",
    "second-lock-value": "288",
  };

  it("refuses a number that only rounds to a whole one, or another notation", () => {
    expect(buildWith({ ...locked, "required-signatures": "2.0000000000000000001" })).toBe(
      "Required signatures must be a whole number from 1 to 3.",
    );
    for (const value of ["144.0000000000000000001", "0x90", "1e-1"])
      expect(buildWith({ ...locked, "lock-value": value }), value).toBe(
        "Lock value must be a whole number.",
      );
    expect(buildWith({ ...decaying, "recovery-required": "1.5" })).toBe(
      "Decayed signatures must be a whole number from 1 to 1.",
    );
    expect(buildWith({ ...escalating, "emergency-required": "1.0000000000000000001" })).toBe(
      "Emergency signatures must be a whole number from 1 to 1.",
    );
  });

  it("refuses a blank number the policy reads in words of its own, never as 0", () => {
    expect(buildWith({ ...locked, "required-signatures": "" })).toBe(
      "Enter how many signatures are required.",
    );
    expect(buildWith({ ...locked, "lock-value": " " })).toBe("Enter the lock value.");
    expect(buildWith({ ...decaying, "recovery-required": "" })).toBe(
      "Enter how many recovery signatures are required.",
    );
    expect(buildWith({ ...escalating, "second-lock-value": "" })).toBe(
      "Enter the second lock value.",
    );
    expect(buildWith({ ...escalating, "emergency-required": "" })).toBe(
      "Enter how many emergency signatures are required.",
    );
  });

  it("keeps the exact forms, and leaves unread the numbers a policy does not use", () => {
    expect(buildWith({ ...locked, "lock-value": "1.44e2", "required-signatures": "2.0" })).toBe("");
    expect(element("policy-miniscript").textContent).toBe(
      `and_v(v:older(144),multi(2,${PRIMARY},${RECOVERY},${EMERGENCY}))`,
    );
    expect(buildWith(escalating)).toBe("");
    // Hidden fields of other presets stay unread, blank or not.
    const unused = { "recovery-required": "", "second-lock-value": "", "emergency-required": "" };
    expect(buildWith({ ...locked, ...unused })).toBe("");
    expect(buildWith({ ...locked, ...unused, "lock-kind": "none", "lock-value": "" })).toBe("");
  });

  it("reads the staged wildcard index by the same rule", () => {
    const staged = {
      "public-keys": `${ACCOUNT}/<0;1>/*`,
      "recovery-public-key": `${ACCOUNT}/<2;3>/*`,
      "emergency-public-keys": `${ACCOUNT}/<4;5>/*`,
      "staged-multipath-choice": "0",
    };
    expect(buildWith({ ...staged, "staged-wildcard-index": "" })).toBe("Enter a wildcard index.");
    for (const index of ["1.5", "0x7", "-1"])
      expect(buildWith({ ...staged, "staged-wildcard-index": index }), index).toBe(
        "Enter the wildcard index as a whole number.",
      );
  });
});
