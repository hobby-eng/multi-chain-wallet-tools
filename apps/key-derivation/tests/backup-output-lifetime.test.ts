// The shares and records a backup panel creates, and the phrase it restores, belong to the inputs
// they were made from (R63 M-1). The real feature installers and the committed WebAssembly run;
// only the DOM is passive, with each edited field inside its section so that `input` bubbles there.
import { readFileSync } from "node:fs";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { RecoveryFeatureFixture } from "@ckd/test-support/recovery-feature.js";
import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import { edit } from "./fake-recovery-page.js";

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
import type { RecoveryFeature } from "../src/ui/recovery-feature.js";
import { recoveryFeature as slip39 } from "../src/ui/recovery-slip39.js";
import { recoveryFeature as sskr } from "../src/ui/recovery-sskr.js";
import { recoveryFeature as codex32 } from "../src/ui/recovery-codex32.js";
import { recoveryFeature as envelope } from "../src/ui/recovery-gordian-envelope.js";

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
    settings: {},
  },
];

beforeAll(async () => {
  await loadMnemoCode();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function mount(panel: Panel) {
  const fixture = new RecoveryFeatureFixture();
  const { page } = fixture;
  const root = page.add(panel.panel, "section");
  for (const section of [panel.create, panel.restore]) {
    if (section === undefined) continue;
    const element = page.add(section.id, "section", root);
    page.add(section.field, "textarea", element);
    page.add(section.result, "div", element);
  }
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
  const texts = (id: string): string[] =>
    page
      .require(id)
      .querySelectorAll(".share-secret")
      .map((element) => element.textContent ?? "");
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

const RETIREMENTS = ["edit", "source", "gate", "clear", "pagehide"] as const;

it.each(PANELS.flatMap((panel) => RETIREMENTS.map((reason) => ({ ...panel, reason }))))(
  "$name drops what Create made from the phrase on $reason (R63 M-1)",
  (panel) => {
    const view = mount(panel);
    expect(view.create()).toHaveLength(panel.made);
    if (panel.reason === "edit") edit(view.page.require(panel.create.field), OTHER);
    if (panel.reason === "source")
      view.page.dispatchEvent(new CustomEvent("recovery-source-change", { detail: panel.target }));
    if (panel.reason === "gate") view.jobs.setReady(false);
    if (panel.reason === "clear") view.page.require("clear-all").click();
    if (panel.reason === "pagehide") view.page.window.dispatchEvent(new Event("pagehide"));
    expect(view.created()).toEqual([]);
    expect(view.page.require(panel.create.result).children).toHaveLength(0);
  },
);

it.each(PANELS)("$name keeps what Create made when another panel's source changes", (panel) => {
  const view = mount(panel);
  const made = view.create();
  view.page.dispatchEvent(new CustomEvent("recovery-source-change", { detail: "seedqr" }));
  expect(view.created()).toEqual(made);
  expect(made).toHaveLength(panel.made);
});

it.each(
  PANELS.filter((panel) => panel.restore !== undefined).flatMap((panel) =>
    (["edit", "gate"] as const).map((reason) => ({ ...panel, reason })),
  ),
)("$name drops the restored phrase when its shares change ($reason)", (panel) => {
  const restore = panel.restore!;
  const view = mount(panel);
  const field = view.page.require(restore.field);
  field.value = view.create().join("\n");
  view.page.require(restore.button).dispatchEvent(new Event("click"));
  const result = view.page.require(restore.result);
  expect(result.querySelector("textarea")?.value).toBe(PHRASE);
  if (panel.reason === "edit") edit(field, field.value.split("\n").slice(1).join("\n"));
  else view.jobs.setReady(false);
  expect(result.children).toHaveLength(0);
});
