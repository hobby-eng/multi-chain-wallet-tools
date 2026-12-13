// Actual password controller/fields; the MHFE package edge supplies synthetic password answers.
import { afterEach, expect, it, vi } from "vitest";
import { PassiveQrPage } from "../../../test/support/qr-page.js";
import { settlePromises } from "./fake-recovery-page.js";
import { NewPasswordChoice } from "../src/ui/recovery-mhfe-new-password.js";
import { PasswordField } from "../src/ui/recovery-mhfe-fields.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import { SecretValue } from "@ckd/core/secret-value.js";
const MADE = "public synthetic password five words";

function mount(defer = false) {
  const page = new PassiveQrPage();
  const kind = page.add("mhfe-encrypt-password-kind", "select");
  kind.value = "own";
  for (const id of ["generate", "copy-help", "made-summary"])
    page.add(`mhfe-encrypt-${id}`, id === "generate" ? "button" : "div");
  const confirmLabel = page.add("confirm-label", "label");
  confirmLabel.setAttribute("for", "mhfe-encrypt-password-confirm");
  confirmLabel.textContent = "Confirm password";
  for (const id of ["made-check-word-note", "made-once", "status"]) page.add(`mhfe-encrypt-${id}`);
  for (const id of ["password", "password-confirm"]) {
    page.add(`mhfe-encrypt-${id}`, "input").type = "password";
    page.add(`toggle-mhfe-encrypt-${id}`, "button");
  }
  page.add("clear-all", "button");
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
    {
      password: new PasswordField("mhfe-encrypt-password", "password"),
      repeat: new PasswordField("mhfe-encrypt-password-confirm", "password repetition"),
    },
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
  return { page, jobs, choice, choose, generate, field, release, making };
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each(["blur", "hidden"] as const)(
  "conceals a generated password on %s and allows deliberate viewing again",
  async (event) => {
    const view = mount();
    view.choose();
    await view.generate();
    expect(view.field().value).toBe(MADE);
    expect(view.field().type).toBe("password");
    view.page.require("toggle-mhfe-encrypt-password").click();
    expect(view.field().type).toBe("text");
    view.page.hideOrBlur(event);
    expect(view.field().type).toBe("password");
    view.page.visibilityState = "visible";
    view.page.require("toggle-mhfe-encrypt-password").click();
    expect(view.field().type).toBe("text");
    expect(view.field().value).toBe(MADE);
  },
);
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
it.each(["clear", "forget", "kind"] as const)(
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
    if (reason === "clear") view.page.require("clear-all").click();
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

it.each(["clear", "kind"] as const)(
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
    if (reason === "clear") view.page.require("clear-all").click();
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
