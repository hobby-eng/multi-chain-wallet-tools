// Actual password controller/fields; the MHFE package edge supplies synthetic password answers.
import { afterEach, expect, it, vi } from "vitest";
import { PassiveQrPage } from "../../../test/support/qr-page.js";
import { settlePromises } from "./fake-recovery-page.js";
import { NewPasswordChoice } from "../src/ui/recovery-mhfe-new-password.js";
import { PasswordField } from "../src/ui/recovery-mhfe-fields.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import { SecretValue } from "@ckd/core/secret-value.js";
import { clearAll, clearTab } from "@ckd/test-support/clear-all.js";
import { CLEAR_SCOPE_ATTRIBUTE } from "@ckd/ui/wipe-registry.js";
const MADE = "public synthetic password five words";

function mount(defer = false) {
  const page = new PassiveQrPage();
  // Every field of this page lies in MHFE's tab, as the page marks it.
  page.body.setAttribute(CLEAR_SCOPE_ATTRIBUTE, "MHFE");
  const kind = page.add("mhfe-encrypt-password-kind", "select");
  kind.value = "own";
  for (const id of ["generate", "copy-help", "made-summary"])
    page.add(`mhfe-encrypt-${id}`, id === "generate" ? "button" : "div");
  const confirmLabel = page.add("confirm-label", "label");
  confirmLabel.setAttribute("for", "mhfe-encrypt-password-confirm");
  confirmLabel.textContent = "Confirm password";
  for (const id of ["made-check-word-note", "made-once", "status"]) page.add(`mhfe-encrypt-${id}`);
  for (const id of ["password", "password-confirm"])
    page.add(`mhfe-encrypt-${id}`, "input").type = "password";
  // One Show button for the password and its repetition.
  page.add("toggle-mhfe-encrypt-passwords", "button");
  // The length and kinds of random characters.
  page.add("mhfe-encrypt-chars");
  page.add("mhfe-encrypt-chars-length", "select");
  for (const kind of ["lower", "upper", "digits", "symbols", "lookalikes"])
    page.add(`mhfe-encrypt-chars-${kind}`, "input");
  const jobs = new RecoveryJobGate();
  jobs.setReady(true);
  let release: () => void = () => {
    throw new Error("No pending generation.");
  };
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  // Resolves once the package has been asked to make a password.
  let asked: () => void = () => undefined;
  const making = new Promise<void>((resolve) => {
    asked = resolve;
  });
  const engine = {
    passwords: async () => ({
      make: async () => {
        asked();
        if (defer) await pending;
        return { password: MADE, bits: 64.625, checkWord: false, weak: false };
      },
    }),
  };
  // This fake implements only the package edge the choice consumes; no crypto module is replaced.
  const choice = new NewPasswordChoice(
    engine,
    "encrypt",
    PasswordField.pair("mhfe-encrypt-password", "both password fields"),
    document.querySelector<HTMLElement>("#mhfe-encrypt-status")!,
    jobs,
  );
  const choose = (value = "words") => {
    kind.value = value;
    kind.dispatchEvent(new Event("change"));
  };
  const generate = async () => {
    page.require("mhfe-encrypt-generate").click();
    await settlePromises();
  };
  const field = () => page.require("mhfe-encrypt-password");
  const repeat = () => page.require("mhfe-encrypt-password-confirm");
  const show = () => page.require("toggle-mhfe-encrypt-passwords").click();
  /** Sets one kind of character, as a click on its checkbox does. */
  const tick = (kind: string, checked: boolean) => {
    const box = page.require(`mhfe-encrypt-chars-${kind}`);
    box.checked = checked;
    box.dispatchEvent(new Event("change"));
  };
  const length = () => page.require("mhfe-encrypt-chars-length");
  return {
    page,
    jobs,
    choice,
    choose,
    generate,
    field,
    repeat,
    show,
    tick,
    length,
    release,
    making,
  };
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each(["blur", "hidden"] as const)(
  "conceals a generated password and its copy on %s and allows deliberate viewing again",
  async (event) => {
    const view = mount();
    view.choose();
    await view.generate();
    expect(view.field().value).toBe(MADE);
    expect(view.field().type).toBe("password");
    view.show();
    expect([view.field().type, view.repeat().type]).toEqual(["text", "text"]);
    view.page.hideOrBlur(event);
    expect([view.field().type, view.repeat().type]).toEqual(["password", "password"]);
    expect(view.page.require("toggle-mhfe-encrypt-passwords").textContent).toBe("Show");
    view.page.visibilityState = "visible";
    view.show();
    expect([view.field().type, view.repeat().type]).toEqual(["text", "text"]);
    expect(view.field().value).toBe(MADE);
  },
);

it("conceals both fields on Clear and keeps a shown pair shown across Generate", async () => {
  const view = mount();
  view.choose();
  await view.generate();
  view.show();
  await view.generate();
  expect([view.field().type, view.repeat().type]).toEqual(["text", "text"]);
  clearAll(view.page);
  expect([view.field().type, view.repeat().type]).toEqual(["password", "password"]);
  expect(view.page.require("toggle-mhfe-encrypt-passwords").getAttribute("aria-pressed")).toBe(
    "false",
  );
});

it.each(["length", "kind of character", "look-alike choice", "clear", "kind"] as const)(
  "retires random characters made by the page on a change of %s",
  async (reason) => {
    const owners: SecretValue<string>[] = [];
    const original = SecretValue.text.bind(SecretValue);
    vi.spyOn(SecretValue, "text").mockImplementation((text) => {
      const owner = original(text);
      owners.push(owner);
      return owner;
    });
    const view = mount();
    view.choose("characters");
    await view.generate();
    expect(owners).toHaveLength(1);
    expect(view.field().value).toHaveLength(16);
    if (reason === "length") {
      view.length().value = "20";
      view.length().dispatchEvent(new Event("change"));
    } else if (reason === "kind of character") view.tick("symbols", false);
    else if (reason === "look-alike choice") view.tick("lookalikes", false);
    else if (reason === "clear") clearAll(view.page);
    else view.choose("own");
    expect(() => owners[0]!.value).toThrow("wiped");
    expect(view.field().value).toBe("");
    expect(view.page.require("mhfe-encrypt-made-summary").hidden).toBe(true);
  },
);

it("keeps one kind of character ticked, moves a short length up and resets on Clear", () => {
  const view = mount();
  view.choose("characters");
  expect(view.page.require("mhfe-encrypt-chars").hidden).toBe(false);
  expect(view.length().value).toBe("16");
  for (const kind of ["lower", "upper", "symbols"]) view.tick(kind, false);
  expect(view.page.require("mhfe-encrypt-chars-digits").disabled).toBe(true);
  // Eight digits without look-alikes need 22 characters for 64 bits.
  expect(view.length().value).toBe("22");
  view.tick("lower", true);
  expect(view.page.require("mhfe-encrypt-chars-digits").disabled).toBe(false);
  // Still allowed for a–z and 0–9, so it stays.
  expect(view.length().value).toBe("22");
  view.tick("lookalikes", false);
  clearAll(view.page);
  expect(view.page.require("mhfe-encrypt-chars").hidden).toBe(true);
  for (const kind of ["lower", "upper", "digits", "symbols", "lookalikes"])
    expect(view.page.require(`mhfe-encrypt-chars-${kind}`).checked).toBe(true);
  expect(view.length().value).toBe("16");
});
it.each(["gate", "kind"] as const)(
  "never publishes a pending password after %s revoked it",
  async (event) => {
    const view = mount(true);
    view.choose();
    const made = view.generate();
    if (event === "kind") view.choose("characters");
    else {
      view.jobs.setReady(false);
      view.jobs.setReady(true);
    }
    view.release();
    await made;
    await settlePromises();
    expect(view.field().value).toBe("");
    expect(view.page.require("mhfe-encrypt-made-summary").hidden).toBe(true);
  },
);
it.each(["clear", "MHFE's Clear", "forget", "kind"] as const)(
  "retires byte-owned generated material on %s",
  async (reason) => {
    const owners: SecretValue<string>[] = [];
    const original = SecretValue.text.bind(SecretValue);
    vi.spyOn(SecretValue, "text").mockImplementation((text) => {
      const owner = original(text);
      owners.push(owner);
      return owner;
    });
    const view = mount();
    view.choose();
    await view.generate();
    expect(owners.length).toBeGreaterThan(0);
    if (reason === "clear") clearAll(view.page);
    else if (reason === "MHFE's Clear") clearTab(view.page, "MHFE");
    else if (reason === "forget") view.choice.forget();
    else view.choose("own");
    for (const owner of owners) expect(() => owner.value).toThrow("wiped");
    expect(view.field().value).toBe("");
  },
);

it("refuses an unknown native menu value without making a password", async () => {
  const view = mount();
  view.choose("synthetic-invalid-kind");
  expect(view.page.require("mhfe-encrypt-status").textContent).toBe(
    "Choose a supported password kind.",
  );
  await view.generate();
  expect(view.field().value).toBe("");
});

it.each(["clear", "MHFE's Clear", "kind"] as const)(
  "wipes a late generated byte owner after %s replaced its request",
  async (reason) => {
    const owners: SecretValue<string>[] = [];
    const original = SecretValue.text.bind(SecretValue);
    vi.spyOn(SecretValue, "text").mockImplementation((text) => {
      const owner = original(text);
      owners.push(owner);
      return owner;
    });
    const view = mount(true);
    view.choose();
    const made = view.generate();
    await view.making;
    if (reason === "clear") clearAll(view.page);
    else if (reason === "MHFE's Clear") clearTab(view.page, "MHFE");
    else view.choose("own");
    view.release();
    await made;
    await settlePromises();
    expect(owners.length).toBeGreaterThan(0);
    for (const owner of owners) expect(() => owner.value).toThrow("wiped");
    expect(view.field().value).toBe("");
  },
);

it("clears the person's own fields on page lifetime end", () => {
  const view = mount();
  view.field().value = MADE;
  view.page.require("mhfe-encrypt-password-confirm").value = MADE;
  view.page.window.dispatchEvent(new Event("pagehide"));
  expect(view.field().value).toBe("");
  expect(view.page.require("mhfe-encrypt-password-confirm").value).toBe("");
});

it("drops a generated password before refusing a later unknown kind", async () => {
  const view = mount();
  view.choose();
  await view.generate();
  expect(view.field().value).toBe(MADE);
  view.choose("unknown");
  expect(view.page.require("mhfe-encrypt-status").textContent).toBe(
    "Choose a supported password kind.",
  );
  expect(view.field().value).toBe("");
});
