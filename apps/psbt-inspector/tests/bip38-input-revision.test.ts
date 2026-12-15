import { afterEach, describe, expect, it, vi } from "vitest";
import { installBip38Feature } from "../src/bip38-feature.js";
import { CompleteIdPage } from "../../../test/support/complete-id-page.js";
import { clearAll } from "@ckd/test-support/clear-all.js";

const setup = (): CompleteIdPage => {
  const page = new CompleteIdPage();
  page.require("bip38-chain").value = "bitcoin";
  page.require("bip38-network").value = "mainnet";
  // The Encrypt sub-tab installs beside Decrypt and reads its own coin.
  page.require("bip38-encrypt-chain").value = "bitcoin";
  page.require("bip38-encrypt-network").value = "mainnet";
  // Intentionally malformed public input fails before scrypt but settles through the real async API.
  page.require("bip38-encrypted-key").value = "6Psynthetic";
  page.require("bip38-password").value = "synthetic original password";
  installBip38Feature();
  return page;
};
const settle = async (): Promise<void> => {
  for (let index = 0; index < 12; index += 1) await Promise.resolve();
};
afterEach(() => vi.unstubAllGlobals());

describe("Inspector BIP38 input revision ownership", () => {
  it("preserves a newly typed password when an earlier actual decryptor refusal settles", async () => {
    const page = setup();
    page.require("decrypt-bip38").click();
    page.require("bip38-password").value = "synthetic replacement password";
    page.require("bip38-password").dispatchEvent(new Event("input"));
    await settle();
    expect(page.require("bip38-password").value).toBe("synthetic replacement password");
    expect(page.require("bip38-result-list").children).toHaveLength(0);
    expect(page.require("bip38-results").hidden).toBe(true);
  });

  it.each([
    { id: "bip38-encrypted-key", value: "replacement", event: "input" },
    { id: "bip38-network", value: "testnet", event: "change" },
    { id: "bip38-chain", value: "dash", event: "change" },
  ])("retires pending output after $id changes", async ({ id, value, event }) => {
    const page = setup();
    page.require("decrypt-bip38").click();
    page.require(id).value = value;
    page.require(id).dispatchEvent(new Event(event));
    await settle();
    expect(page.require("bip38-result-list").children).toHaveLength(0);
    expect(page.require("bip38-results").hidden).toBe(true);
    expect(page.require("bip38-password").value).toBe("synthetic original password");
  });

  it("checks the literal current fields even when a host changes them without an event", async () => {
    const page = setup();
    page.require("decrypt-bip38").click();
    page.require("bip38-password").value = "synthetic replacement password";
    await settle();
    expect(page.require("bip38-password").value).toBe("synthetic replacement password");
    expect(page.require("bip38-result-list").children).toHaveLength(0);
  });

  it("retires pending work and clears secret fields when the page leaves", async () => {
    const page = setup();
    page.require("decrypt-bip38").click();
    page.window.dispatchEvent(new Event("pagehide"));
    await settle();
    expect(page.require("bip38-result-list").children).toHaveLength(0);
    expect(page.require("bip38-password").value).toBe("");
    expect(page.require("bip38-encrypted-key").value).toBe("");
  });

  it("still shows a current refusal without repeating arbitrary private input", async () => {
    const page = setup();
    page.require("decrypt-bip38").click();
    await settle();
    expect(page.require("bip38-result-list").children).toHaveLength(1);
    expect(page.require("bip38-password").value).toBe("");
    expect(page.require("bip38-result-list").textContent).not.toContain(
      "synthetic original password",
    );
  });
});

describe("Inspector BIP38 Show buttons", () => {
  /** What a Show button and its field say: the button's text, name and state, and the field's. */
  const shown = (page: CompleteIdPage, button: string) => {
    const toggle = page.require(button);
    return [
      toggle.textContent,
      toggle.getAttribute("aria-label"),
      toggle.getAttribute("aria-pressed"),
    ];
  };

  it("shows the keys to encrypt and both passwords, and conceals them on blur and on Clear", () => {
    const page = setup();
    const keys = page.require("bip38-plain-keys");
    const password = page.require("bip38-encrypt-password");
    const repeat = page.require("bip38-encrypt-repeat");
    const concealed = () => [
      keys.classList.contains("concealed"),
      password.type,
      repeat.type,
      shown(page, "toggle-bip38-plain-keys"),
      shown(page, "toggle-bip38-encrypt-password"),
    ];
    const hidden = [
      true,
      "password",
      "password",
      ["Show", "Show private keys", "false"],
      ["Show", "Show both password fields", "false"],
    ];
    expect(concealed()).toEqual(hidden);
    for (const leave of [
      () => page.window.dispatchEvent(new Event("blur")),
      () => clearAll(page),
    ]) {
      page.require("toggle-bip38-plain-keys").click();
      page.require("toggle-bip38-encrypt-password").click();
      expect(concealed()).toEqual([
        false,
        "text",
        "text",
        ["Hide", "Hide private keys", "true"],
        ["Hide", "Hide both password fields", "true"],
      ]);
      leave();
      expect(concealed()).toEqual(hidden);
    }
  });

  it("shows the password to decrypt with and conceals it when the page is hidden", () => {
    const page = setup();
    const password = page.require("bip38-password");
    page.require("toggle-bip38-password").click();
    expect([password.type, shown(page, "toggle-bip38-password")]).toEqual([
      "text",
      ["Hide", "Hide password", "true"],
    ]);
    page.window.dispatchEvent(new Event("pagehide"));
    expect([password.type, shown(page, "toggle-bip38-password")]).toEqual([
      "password",
      ["Show", "Show password", "false"],
    ]);
  });
});
