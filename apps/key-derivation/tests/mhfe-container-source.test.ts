import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

// The card's MHFE client is replaced by synthetic results, so the package's WebAssembly is never
// compiled; the import only needs a value.
vi.mock("@ckd/recovery-mhfe-wasm/runtime/mhfe.wasm", () => ({ default: new Uint8Array() }));

import { MhfeError } from "@ckd/recovery-mhfe-wasm/runtime/runtime.js";
import { MHFE_ZERO_12 } from "@ckd/test-support/mhfe-zero-12.js";
import { CONTAINER_SOURCE_TARGETS } from "@ckd/recovery/recovery-source.js";
import { NewContainerResult } from "../src/ui/recovery-mhfe-cards.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import { LinkedSources } from "../src/ui/recovery-linked-sources.js";
import type { RecoveryPhraseSlot } from "../src/ui/recovery-feature.js";
import type { RecoverySourceTarget } from "../src/ui/recovery-source-link.js";
import { type RecoveryTestElement, RecoveryTestPage } from "./fake-recovery-page.js";

// "Use in Recover & Back Up" on the card of a new MHFE container, driven through the real card,
// the real owner of linked phrases (LinkedSources) and the real job gate on a passive page. Only
// the MHFE engine and its run, the worker edge, are synthetic. Public data: MHFE's zero-12 vector.

const { container: CONTAINER, containerFingerprint: FINGERPRINT } = MHFE_ZERO_12;

/** What the package seals for the container (mhfe web/client.d.ts), without repair words. */
const SEALED = {
  container: CONTAINER,
  containerFingerprint: FINGERPRINT,
  suiteId: "MHFE-BIP39-256-EXPERIMENTAL-3",
  otherLengths: [],
  repairWords: null,
  repairProfile: null,
  keep: [{ item: "containerWords", words: 24 }, { item: "password" }, { item: "passphraseIfAny" }],
};

/** The destinations of the page's menu, as its template lists them (index.html). */
const MENU = [
  ["mnemocode", "MnemoCode"],
  ["seedqr", "SeedQR"],
  ["slip39", "SLIP-39 shares"],
  ["sskr", "Shamir shares (SSKR)"],
  ["gordian-envelope", "Seed Envelope"],
  ["codex32", "Codex32"],
] as const;

/** The destinations of the menu as the page's template writes them, in order. */
function templateTargets(): string[] {
  const page = readFileSync(new URL("../src/index.html", import.meta.url), "utf8");
  const template =
    /<template id="mhfe-container-source-menu-template">([\s\S]*?)<\/template>/u.exec(page);
  if (template === null) throw new Error("The page has no container menu template.");
  return [...(template[1] ?? "").matchAll(/data-recovery-target="([^"]+)"/gu)].map(
    (match) => match[1] ?? "",
  );
}

describe("the container menu's destinations", () => {
  it("are those of CONTAINER_SOURCE_TARGETS, in its order, in the page and in this test", () => {
    expect(templateTargets()).toEqual([...CONTAINER_SOURCE_TARGETS]);
    expect(MENU.map(([target]) => target)).toEqual([...CONTAINER_SOURCE_TARGETS]);
  });
});

/** A synthetic engine and run: the card asks only for the same-length suite's name. */
const ENGINE = {
  coreParameters: async () => ({ sameLengthSuiteId: "MHFE-BIP39-LP-EXPERIMENTAL-4" }),
} as never;
const RUN = { step: async (work: () => Promise<unknown>) => work() } as never;

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup() {
  const page = new RecoveryTestPage();
  page.add("mhfe-unverified-help-template", "template");
  const template = page.add("mhfe-container-source-menu-template", "template");
  const menu = page.createElement("details");
  menu.className = "recovery-source-menu";
  const items = page.createElement("div");
  items.className = "recovery-source-menu-items";
  for (const [target, label] of MENU) {
    const button = page.createElement("button");
    button.dataset.recoveryTarget = target;
    button.textContent = label;
    items.append(button);
  }
  const summary = page.createElement("summary");
  summary.textContent = "Use in Recover & Back Up";
  menu.append(summary, items);
  template.append(menu);
  const slots: RecoveryPhraseSlot[] = (["mnemocode", "seedqr"] as const).map((target) => ({
    target,
    panelId: `${target}-panel`,
    phraseField: `#${target}-source`,
    linkedNote: "Only mnemonic entropy is backed up.",
  }));
  for (const slot of slots) page.add(slot.phraseField.slice(1), "textarea", page.add(slot.panelId));
  const links = new LinkedSources(slots);
  links.install();
  const jobs = new RecoveryJobGate();
  jobs.setReady(true);
  const writeClipboard = vi.fn(async () => undefined);
  const target = page.add("mhfe-encrypt-result");
  const result = new NewContainerResult(target as never, ENGINE, {
    jobs,
    writeClipboard,
    useRecoverySource: (reference, to) => links.use(reference, to),
    recoverySourceRetired: () => links.expire(),
  });
  const changes: unknown[] = [];
  page.addEventListener("recovery-source-change", (event) =>
    changes.push((event as CustomEvent<RecoverySourceTarget>).detail),
  );
  /** The card's menu now; a card that replaced another has its own. */
  const card = () => {
    const details = target.querySelector("details.recovery-source-menu");
    const shown = target.querySelector("summary");
    if (details === null || shown === null) throw new Error("The card has no menu.");
    const choice = (to: RecoverySourceTarget) => {
      const button = details.querySelector(`button[data-recovery-target="${to}"]`);
      if (button === null) throw new Error(`The menu has no ${to}.`);
      return button;
    };
    return { details, summary: shown, choice };
  };
  /** A click as a person makes it, which the page receives even on a button it disabled. */
  const press = (button: RecoveryTestElement) =>
    button.dispatchEvent(new Event("click", { bubbles: true }));
  const linkedCard = (to: RecoverySourceTarget) =>
    page.querySelector(`[data-linked-source-for="${to}"]`);
  return { page, links, jobs, result, target, writeClipboard, changes, card, press, linkedCard };
}

/** The container shown before its check ends, as the package's onUnverified gives it. */
function unverified(tab: ReturnType<typeof setup>, container: string = CONTAINER): void {
  tab.result.unverified({ container, containerFingerprint: FINGERPRINT });
}

describe("a new MHFE container goes to another backup as a linked phrase, never as a QR code", () => {
  it("offers Show, Copy and the menu, and no QR code of the container", () => {
    const tab = setup();
    unverified(tab);
    expect(tab.target.querySelectorAll(".qr-trigger, .payment-qr-action")).toHaveLength(0);
    expect(
      tab.target.querySelectorAll(".share-secret-actions button").map((b) => b.textContent),
    ).toEqual(["Show container", "Copy", ...MENU.map(([, label]) => label)]);
  });

  it("offers Show and Copy on the repair card, and no QR code of the repair words", async () => {
    const tab = setup();
    unverified(tab);
    const repair = { repairWords: "alpha bravo charlie delta", repairProfile: "MHFE-REPAIR-1" };
    await tab.result.seal({ ...SEALED, ...repair } as never, TEXTS, RUN);
    const card = tab.target.querySelector(".mhfe-repair-card");
    if (card === null) throw new Error("The result has no repair card.");
    expect(card.querySelectorAll(".qr-trigger, .payment-qr-action")).toHaveLength(0);
    expect(card.querySelectorAll("button").map((b) => b.textContent)).toEqual([
      "Show repair words",
      "Copy",
    ]);
  });

  for (const outcome of ["verified", "wrong", "unfinished"] as const)
    it(`keeps the menu closed until the container is verified (${outcome})`, async () => {
      const tab = setup();
      unverified(tab);
      const before = tab.card();
      expect(before.summary.getAttribute("aria-disabled")).toBe("true");
      expect(MENU.every(([to]) => before.choice(to).disabled)).toBe(true);
      tab.press(before.choice("mnemocode"));
      expect(tab.linkedCard("mnemocode")).toBeNull();
      expect(tab.links.linkedValue("mnemocode")).toBeNull();
      if (outcome === "verified") await tab.result.seal(SEALED as never, TEXTS, RUN);
      else if (outcome === "wrong")
        tab.result.failed(new MhfeError("VERIFICATION_FAILED", "synthetic fault"));
      else tab.result.failed(new Error("synthetic stop"));
      const open = outcome === "verified";
      const after = tab.card();
      expect(after.summary.getAttribute("aria-disabled")).toBe(open ? null : "true");
      expect(MENU.every(([to]) => after.choice(to).disabled === !open)).toBe(true);
      tab.press(after.choice("mnemocode"));
      expect(tab.links.linkedValue("mnemocode")).toEqual(
        open ? { mnemonic: CONTAINER, passphrase: "" } : null,
      );
    });

  it("links the verified container while it stays concealed, without the clipboard", async () => {
    const tab = setup();
    unverified(tab);
    await tab.result.seal(SEALED as never, TEXTS, RUN);
    const { details, choice } = tab.card();
    // The passive page's details element keeps `open` as a plain property.
    Reflect.set(details, "open", true);
    tab.press(choice("mnemocode"));
    expect(Reflect.get(details, "open")).toBe(false);
    expect(tab.target.querySelector("textarea")?.classList.contains("concealed")).toBe(true);
    expect(tab.links.linkedValue("mnemocode")).toEqual({ mnemonic: CONTAINER, passphrase: "" });
    const linked = tab.linkedCard("mnemocode");
    expect(linked?.querySelector("strong")?.textContent).toBe("Using MHFE container phrase");
    expect(linked?.querySelectorAll("span").map((span) => span.textContent)).toEqual([
      "Sent from MHFE: the encrypted container's words, not your wallet's phrase. A backup of them opens the wallet only with the MHFE password.",
      "Only mnemonic entropy is backed up.",
    ]);
    // A second destination gets a link of its own to the same container.
    tab.press(choice("seedqr"));
    expect(tab.links.linkedValue("seedqr")).toEqual({ mnemonic: CONTAINER, passphrase: "" });
    expect(tab.writeClipboard).not.toHaveBeenCalled();
  });

  const retirements = {
    "a new run removes the card": (tab: ReturnType<typeof setup>) => tab.result.reset(),
    "a new container replaces the card": (tab: ReturnType<typeof setup>) =>
      unverified(tab, "synthetic other container"),
    "the operation fails after the check": (tab: ReturnType<typeof setup>) =>
      tab.result.failed(new Error("synthetic stop")),
  };
  for (const [retirement, retire] of Object.entries(retirements))
    it(`ends every link to the container when ${retirement}`, async () => {
      const tab = setup();
      unverified(tab);
      await tab.result.seal(SEALED as never, TEXTS, RUN);
      const old = tab.card();
      tab.press(old.choice("mnemocode"));
      const linked = tab.linkedCard("mnemocode");
      const phrase = linked?.querySelector("textarea");
      const toggle = linked
        ?.querySelectorAll("button")
        .find((b) => b.textContent === "Show phrase");
      if (phrase === null || phrase === undefined || toggle === undefined)
        throw new Error("The linked card is incomplete.");
      // The passive page keeps no connection state; the linked card is in it.
      Object.defineProperty(toggle, "isConnected", { value: true });
      toggle.click();
      expect(phrase.value).toBe(CONTAINER);
      tab.changes.length = 0;
      retire(tab);
      // The shown words leave the linked card, the panel drops what it made, and a use refuses.
      expect(phrase.value).toBe("");
      expect(phrase.hidden).toBe(true);
      expect(tab.changes).toContain("mnemocode");
      expect(() => tab.links.linkedValue("mnemocode")).toThrow(/changed or was cleared/u);
      expect(old.summary.getAttribute("aria-disabled")).toBe("true");
      tab.press(old.choice("seedqr"));
      expect(tab.links.linkedValue("seedqr")).toBeNull();
    });

  it("sends nothing once the self-test gate has closed", async () => {
    const tab = setup();
    unverified(tab);
    await tab.result.seal(SEALED as never, TEXTS, RUN);
    tab.jobs.setReady(false);
    tab.jobs.setReady(true);
    tab.press(tab.card().choice("mnemocode"));
    expect(tab.links.linkedValue("mnemocode")).toBeNull();
  });
});

describe("the card of a linked phrase names its source as a sentence goes on", () => {
  it.each([
    ["Original recovery phrase", "Using original recovery phrase"],
    ["BIP85 child phrase · index 0", "Using BIP85 child phrase · index 0"],
    ["MHFE container phrase", "Using MHFE container phrase"],
  ])("titles %s as “%s”", (label, title) => {
    const tab = setup();
    tab.links.use({ label, read: () => ({ mnemonic: CONTAINER, passphrase: "" }) }, "seedqr");
    const linked = tab.linkedCard("seedqr");
    expect(linked?.querySelector("strong")?.textContent).toBe(title);
    expect(linked?.querySelector("span")?.textContent).toBe("Selected in Generate & Derive.");
  });
});

/** What the card says once sealed; its words are not under test here. */
const TEXTS = { verified: "Verified.", next: "Rehearse the recovery." };

it("shows a container without the menu in a build that has no destination for it (AUD-045-UI010)", () => {
  const tab = setup();
  tab.page.require("mhfe-container-source-menu-template").replaceChildren();
  unverified(tab);
  expect(tab.target.querySelector("details.recovery-source-menu")).toBeNull();
  expect(tab.target.text).toContain("Copy unlocks once it is verified.");
});
