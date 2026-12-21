// The shares and records a backup panel creates, and the phrase it restores, belong to the inputs
// they were made from (R63 M-1, R65 M-1 for SeedQR Decode), and only to those (R64 L-1 to L-4).
// The real feature installers and the committed WebAssembly run; only the DOM is passive, with
// each edited field inside its section so that `input` bubbles there.
import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { RecoveryFeatureFixture } from "@ckd/test-support/recovery-feature.js";
import { QrImageBoundary } from "@ckd/test-support/qr-image-boundary.js";
import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import type { CompleteIdPage } from "@ckd/test-support/complete-id-page.js";
import { edit, settlePromises, type RecoveryTestElement } from "./fake-recovery-page.js";

// Native asset loading only: the committed WASM bytes run unchanged.
vi.mock("@ckd/recovery-envelope-wasm/recovery_envelope_wasm_bg.wasm", () => ({
  default: readFileSync(
    new URL(
      "../../../packages/recovery-envelope-wasm/generated/recovery_envelope_wasm_bg.wasm",
      import.meta.url,
    ),
  ),
}));
vi.mock("@ckd/recovery-codex32-wasm/recovery_codex32_wasm_bg.wasm", () => ({
  default: readFileSync(
    new URL(
      "../../../packages/recovery-codex32-wasm/generated/recovery_codex32_wasm_bg.wasm",
      import.meta.url,
    ),
  ),
}));
// The SeedQR tab of a build without MnemoCode, as in seedqr-publication.test.ts: Decode's chooser
// is the same; the hidden form's own lifetimes are in seedqr-hidden-lifecycle.test.ts.
vi.mock("../src/ui/recovery-seedqr-hidden-selection.js", () => ({ hiddenSeedQr: undefined }));
vi.mock("../src/ui/recovery-hidden-share-qr-selection.js", () => ({ hiddenShareQrs: undefined }));
import type { RecoveryFeature } from "../src/ui/recovery-feature.js";
import { recoveryFeature as seedQr } from "../src/ui/recovery-seedqr.js";
import { recoveryFeature as slip39 } from "../src/ui/recovery-slip39.js";
import { recoveryFeature as sskr } from "../src/ui/recovery-sskr.js";
import { recoveryFeature as codex32 } from "../src/ui/recovery-codex32.js";
import { recoveryFeature as envelope } from "../src/ui/recovery-gordian-envelope.js";
import { clearAll, clearTab } from "@ckd/test-support/clear-all.js";
import { CLEAR_SCOPE_ATTRIBUTE } from "@ckd/ui/wipe-registry.js";
import { RenderedSecrets } from "../src/ui/secrets.js";
import { jpeg } from "../../../packages/shared-ui/tests/image-headers.js";

const PHRASE = `${"abandon ".repeat(11)}about`;
const OTHER = `${"zoo ".repeat(11)}wrong`;

interface Section {
  readonly id: string;
  readonly field: string;
  readonly button: string;
  readonly result: string;
}

interface Panel {
  readonly name: string;
  readonly feature: RecoveryFeature;
  readonly target: string;
  readonly panel: string;
  readonly create: Section;
  readonly restore?: Section;
  /** The shares or records one Create makes with the settings below. */
  readonly made: number;
  /** The group editor in the create section, and what Create makes after Add group. */
  readonly groups?: { readonly id: string; readonly made: number };
  readonly settings: Readonly<Record<string, string>>;
}

const PANELS: readonly Panel[] = [
  {
    name: "SLIP-39",
    feature: slip39,
    target: "slip39",
    panel: "slip39-panel",
    create: {
      id: "slip39-create-panel",
      field: "slip39-source-mnemonic",
      button: "create-slip39-shares",
      result: "slip39-create-result",
    },
    made: 3,
    settings: { "slip39-threshold": "2", "slip39-count": "3" },
  },
  {
    name: "SSKR",
    feature: sskr,
    target: "sskr",
    panel: "sskr-panel",
    create: {
      id: "sskr-create-panel",
      field: "sskr-source",
      button: "create-sskr",
      result: "sskr-create-result",
    },
    restore: {
      id: "sskr-restore-panel",
      field: "sskr-shares",
      button: "restore-sskr",
      result: "sskr-restore-result",
    },
    made: 3,
    groups: { id: "sskr-groups", made: 6 },
    settings: { "sskr-create-encoding": "ur", "sskr-group-threshold": "1" },
  },
  {
    name: "Codex32",
    feature: codex32,
    target: "codex32",
    panel: "codex32-panel",
    create: {
      id: "codex32-create-panel",
      field: "codex32-source",
      button: "create-codex32",
      result: "codex32-create-result",
    },
    restore: {
      id: "codex32-restore-panel",
      field: "codex32-shares",
      button: "restore-codex32",
      result: "codex32-restore-result",
    },
    made: 3,
    settings: {
      "codex32-identifier": "test",
      "codex32-threshold": "2",
      "codex32-count": "3",
      "codex32-secret-type": "bip39-entropy",
      "codex32-restore-type": "bip39-entropy",
    },
  },
  {
    name: "Gordian Envelope",
    feature: envelope,
    target: "gordian-envelope",
    panel: "gordian-envelope-panel",
    create: {
      id: "gordian-envelope-create-panel",
      field: "envelope-source",
      button: "create-envelope",
      result: "envelope-create-result",
    },
    restore: {
      id: "gordian-envelope-restore-panel",
      field: "envelope-records",
      button: "restore-envelope",
      result: "envelope-restore-result",
    },
    made: 1,
    groups: { id: "envelope-sskr-groups", made: 3 },
    settings: { "envelope-group-threshold": "1" },
  },
];

/** SeedQR: Decode restores the phrase from the payload that Encode made. */
const SEEDQR: Panel = {
  name: "SeedQR",
  feature: seedQr,
  target: "seedqr",
  panel: "seedqr-panel",
  create: {
    id: "seedqr-create-panel",
    field: "seedqr-source",
    button: "create-seedqr",
    result: "seedqr-create-result",
  },
  restore: {
    id: "seedqr-restore-panel",
    field: "seedqr-payload",
    button: "restore-seedqr",
    result: "seedqr-restore-result",
  },
  made: 1,
  settings: { "seedqr-format": "standard", "seedqr-restore-format": "standard" },
};

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** `nest` adds more of the page's fields where they are, before the panel is installed. */
function mount(panel: Panel, nest?: (page: CompleteIdPage) => void) {
  const fixture = new RecoveryFeatureFixture();
  const { page } = fixture;
  const root = page.add(panel.panel, "section");
  // The panel is its tab, as the page marks it, so that its own Clear reaches its parts.
  root.setAttribute(CLEAR_SCOPE_ATTRIBUTE, panel.name);
  for (const section of [panel.create, panel.restore]) {
    if (section === undefined) continue;
    const element = page.add(section.id, "section", root);
    page.add(section.field, "textarea", element);
    page.add(section.result, "div", element);
  }
  if (panel.groups !== undefined) page.add(panel.groups.id, "div", page.require(panel.create.id));
  nest?.(page);
  // The passive identifier field has no constraint validation of its own; the engine checks it.
  Object.assign(page.require("codex32-identifier"), {
    setCustomValidity: () => undefined,
    checkValidity: () => true,
    reportValidity: () => true,
    focus: () => undefined,
  });
  for (const [id, value] of Object.entries(panel.settings)) page.require(id).value = value;
  panel.feature.install(fixture.context);
  fixture.jobs.setReady(true);
  for (const [id, value] of Object.entries(panel.settings)) page.require(id).value = value;
  // AUD-035-SEC001: concealed, an output holds no text; the test reads it as Show reveals it.
  const texts = (id: string): string[] => {
    RenderedSecrets.setVisible(page.require(id) as unknown as HTMLElement, true);
    return page
      .require(id)
      .querySelectorAll(".share-secret")
      .map((element) => element.textContent ?? "");
  };
  return {
    page,
    jobs: fixture.jobs,
    created: () => texts(panel.create.result),
    create(phrase = PHRASE) {
      page.require(panel.create.field).value = phrase;
      page.require(panel.create.button).dispatchEvent(new Event("click"));
      return texts(panel.create.result);
    },
  };
}

const RETIREMENTS = ["edit", "source", "gate", "clear", "tab clear", "pagehide"] as const;

it.each(PANELS.flatMap((panel) => RETIREMENTS.map((reason) => ({ ...panel, reason }))))(
  "$name drops what Create made from the phrase on $reason (R63 M-1)",
  (panel) => {
    const view = mount(panel);
    expect(view.create()).toHaveLength(panel.made);
    if (panel.reason === "edit") edit(view.page.require(panel.create.field), OTHER);
    if (panel.reason === "source")
      view.page.dispatchEvent(new CustomEvent("recovery-source-change", { detail: panel.target }));
    if (panel.reason === "gate") view.jobs.setReady(false);
    if (panel.reason === "clear") clearAll(view.page);
    if (panel.reason === "tab clear") clearTab(view.page, panel.name);
    if (panel.reason === "pagehide") view.page.window.dispatchEvent(new Event("pagehide"));
    expect(view.created()).toEqual([]);
    expect(view.page.require(panel.create.result).children).toHaveLength(0);
  },
);

it.each(PANELS)("$name keeps what Create made when another tab is cleared", (panel) => {
  const view = mount(panel);
  const made = view.create();
  clearTab(view.page, "Generate & Derive");
  expect(view.created()).toEqual(made);
});

it.each(PANELS)("$name keeps what Create made when another panel's source changes", (panel) => {
  const view = mount(panel);
  const made = view.create();
  view.page.dispatchEvent(new CustomEvent("recovery-source-change", { detail: "seedqr" }));
  expect(view.created()).toEqual(made);
  expect(made).toHaveLength(panel.made);
});

it.each(
  [...PANELS.filter((panel) => panel.restore !== undefined), SEEDQR].flatMap((panel) =>
    (["edit", "gate"] as const).map((reason) => ({ ...panel, reason })),
  ),
)("$name drops the restored phrase when its shares change ($reason)", (panel) => {
  const restore = panel.restore!;
  const view = mount(panel);
  const field = view.page.require(restore.field);
  const result = view.page.require(restore.result);
  const shown = restorePhrase(view, panel);
  if (panel.reason === "edit") edit(field, field.value.split("\n").slice(1).join("\n"));
  else view.jobs.setReady(false);
  expect(result.children).toHaveLength(0);
  // The read-only field is emptied, not only removed with the phrase in it (R64 L-3).
  expect(shown.value).toBe("");
});

/** Restores PHRASE from the shares Create makes; returns the read-only field that shows it. */
function restorePhrase(view: ReturnType<typeof mount>, panel: Panel): RecoveryTestElement {
  const restore = panel.restore!;
  view.page.require(restore.field).value = view.create().join("\n");
  view.page.require(restore.button).dispatchEvent(new Event("click"));
  const result = view.page.require(restore.result);
  const shown = result.querySelector("textarea");
  // AUD-035-SEC001: the concealed field holds no phrase until Show.
  expect(shown?.value).toBe("Hidden");
  RenderedSecrets.setVisible(result as unknown as HTMLElement, true);
  expect(shown?.value).toBe(PHRASE);
  return shown!;
}

it.each(["format", "clear", "pagehide"] as const)(
  "SeedQR Decode drops its restored phrase on %s, and its Use then loads nothing (R65 M-1)",
  (reason) => {
    const view = mount(SEEDQR, (page) =>
      page.add("seedqr-restore-format", "select", page.require(SEEDQR.restore!.id)),
    );
    const { page } = view;
    const result = page.require(SEEDQR.restore!.result);
    const shown = restorePhrase(view, SEEDQR);
    const use = result
      .querySelectorAll("button")
      .find((button) => button.textContent === "Use in Generate & Derive");
    if (reason === "format") edit(page.require("seedqr-restore-format"), "compact", "change");
    if (reason === "clear") clearAll(page);
    if (reason === "pagehide") page.window.dispatchEvent(new Event("pagehide"));
    expect(result.children).toHaveLength(0);
    expect(shown.value).toBe("");
    // A press that reached the removed button still loads no phrase into Generate & Derive.
    use!.click();
    expect(page.require("mnemonic").value).toBe("");
  },
);

/**
 * Chooses `file` in Chromium's order (R64 review, browser/order.out): `input` bubbles; `change`
 * runs the chooser's own listener, then a microtask checkpoint, in which the import says a
 * refusal; only then does the same `change`, the chooser its target, reach the label and section.
 */
async function choose(chooser: RecoveryTestElement, file: File): Promise<void> {
  Object.defineProperty(chooser, "files", { configurable: true, value: [file] });
  chooser.dispatchEvent(new Event("input", { bubbles: true }));
  chooser.dispatchEvent(new Event("change"));
  await settlePromises();
  const change = new Event("change", { bubbles: true });
  Object.defineProperty(change, "target", { value: chooser });
  chooser.parentElement!.dispatchEvent(change);
  await settlePromises();
}

const SLIP39_RESTORE: Panel = {
  ...PANELS[0]!,
  restore: {
    id: "slip39-restore-panel",
    field: "slip39-shares",
    button: "restore-slip39-shares",
    result: "slip39-restore-result",
  },
};
const NOT_AN_IMAGE = "Choose a PNG, JPEG, WebP, GIF or BMP image.";
const IMPORTED = "public imported share";

it.each([SLIP39_RESTORE, ...PANELS.filter((panel) => panel.restore !== undefined), SEEDQR])(
  "$name keeps a QR import refusal shown; an import still retires the restored phrase (R64 L-1, R65 M-1)",
  async (panel) => {
    const restore = panel.restore!;
    const view = mount(panel);
    const { pending } = new QrImageBoundary(view.page);
    const field = view.page.require(restore.field);
    const result = view.page.require(restore.result);
    const chooser = view.page
      .require(restore.id)
      .querySelectorAll("input")
      .find((input) => input.type === "file");
    if (chooser === undefined) throw new Error("The actual QR FileChoice input is missing.");
    // SLIP-39 restores in a worker, which does not run here; the other three restore at once.
    const shown = panel === SLIP39_RESTORE ? undefined : restorePhrase(view, panel);
    const shares = field.value;

    await choose(chooser, new File(["public text"], "note.txt", { type: "text/plain" }));
    expect(result.textContent).toBe(NOT_AN_IMAGE);
    expect(result.children).toHaveLength(0);
    expect(field.value).toBe(shares);
    if (shown !== undefined) expect(shown.value).toBe("");

    // A one-pixel JPEG header, which the size admission reads before the decoder.
    await choose(chooser, new File([jpeg(1, 1)], "share.jpg", { type: "image/jpeg" }));
    expect(result.textContent).toBe(NOT_AN_IMAGE);
    pending[0]!.release(IMPORTED);
    await settlePromises();
    // Decode reads one image into its field; the share fields add each image's text.
    expect(field.value).toBe(
      panel === SEEDQR || shares === "" ? IMPORTED : `${shares}\n${IMPORTED}`,
    );
    expect(result.textContent).toBe("");
    expect(result.children).toHaveLength(0);
  },
);

it.each(PANELS.filter((panel) => panel.groups !== undefined))(
  "$name drops what Create made when a group is added or removed (R64 L-2)",
  (panel) => {
    const view = mount(panel);
    const groups = view.page.require(panel.groups!.id);
    const result = view.page.require(panel.create.result);
    expect(view.create()).toHaveLength(panel.made);
    groups
      .querySelectorAll("button")
      .find((button) => button.textContent === "Add group")!
      .click();
    expect(view.created()).toEqual([]);
    expect(result.children).toHaveLength(0);
    expect(view.create()).toHaveLength(panel.groups!.made);
    groups.querySelectorAll("[data-remove-threshold-group]").at(-1)!.click();
    expect(view.created()).toEqual([]);
    expect(result.children).toHaveLength(0);
  },
);

/** The X25519 recipient pair of the public zero phrase with no passphrase. */
const RECIPIENT_PAIR = [
  "ur:agreement-private-key/hdcxjsbamttoynidfyrnyawejohpdtdmhhmdiacmfhghbewkfztygscejprsrkbkwpjedrlnpemo",
  "ur:agreement-public-key/hdcxldlfryhsqzidcpfhrefehkjyhnzmhgeymhjzaalkutdktspyoxjlbdcxettayaaeteltfmfd",
];

it("keeps the Envelope recipient key pair until what it is made from changes (R64 L-4)", () => {
  const envelope = PANELS.find((panel) => panel.name === "Gordian Envelope")!;
  const view = mount(envelope, (page) => {
    const create = page.require(envelope.create.id);
    page.add("envelope-name", "input", create);
    page.add("envelope-public-keys", "textarea", create);
    const recipient = page.add("envelope-recipient-section", "details", create);
    page.add("envelope-bip39-passphrase", "input", recipient);
    page.add("envelope-recipient-result", "div", recipient);
  });
  const { page } = view;
  const keys = () => {
    RenderedSecrets.setVisible(
      page.require("envelope-recipient-result") as unknown as HTMLElement,
      true,
    );
    return page
      .require("envelope-recipient-result")
      .querySelectorAll(".share-secret")
      .map((element) => element.textContent ?? "");
  };
  const derive = () => {
    page.require("derive-envelope-recipient").dispatchEvent(new Event("click"));
    return keys();
  };
  page.require(envelope.create.field).value = PHRASE;
  expect(derive()).toEqual(RECIPIENT_PAIR);
  expect(page.require("envelope-public-keys").value).toBe(RECIPIENT_PAIR[1]);

  // Create's own fields, and Create itself, leave the pair shown.
  edit(page.require("envelope-name"), "public envelope name");
  expect(view.create()).toHaveLength(1);
  expect(keys()).toEqual(RECIPIENT_PAIR);

  // The passphrase it is made from retires it.
  edit(page.require("envelope-bip39-passphrase"), "public recipient passphrase");
  expect(keys()).toEqual([]);
  expect(page.require("envelope-recipient-result").children).toHaveLength(0);

  // A new recipient key goes into the list that Create reads: the records made before go.
  expect(view.create()).toHaveLength(1);
  expect(derive()).toHaveLength(2);
  expect(view.created()).toEqual([]);

  // So does the phrase typed above, the current source.
  edit(page.require(envelope.create.field), OTHER);
  expect(keys()).toEqual([]);
});
