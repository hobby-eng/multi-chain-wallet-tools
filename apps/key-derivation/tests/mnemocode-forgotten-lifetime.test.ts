// The lifetime of what MnemoCode's Forgotten tab found: the real tab, its real worker job and the
// real candidate table, with MnemoCode's own engine for the size lines. Only the search worker is a
// deferred stand-in that answers one candidate, the public "abandon … about" phrase; the wallet,
// list and date fields, which this search does not use, are inert.
import { afterEach, expect, it, vi } from "vitest";
import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import { MnemoCodeForgottenTab } from "../src/ui/recovery-mnemocode-forgotten.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import type { RecoveryFeatureContext } from "../src/ui/recovery-workspace-shared.js";
import {
  RecoveryTestPage,
  settlePromises,
  type RecoveryTestElement,
} from "./fake-recovery-page.js";
import { clearAll } from "@ckd/test-support/clear-all.js";

const fixture = vi.hoisted(() => ({
  phrase:
    "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
  answers: [] as ((outcome: unknown) => void)[],
}));

vi.mock("../src/workers/mnemocode-worker-client.js", () => ({
  JOB_STOPPED: "Stopped. The worker and its memory were discarded.",
  MnemoCodeWorker: class {
    run(): Promise<unknown> {
      return new Promise((resolve) => fixture.answers.push(resolve));
    }
    terminate(): void {}
  },
}));
vi.mock("../src/ui/recovery-mnemocode-evidence.js", () => ({
  WalletEvidenceField: class {
    choice = "none";
    passphrase = "";
    optional = true;
    listWanted = false;
    request(): undefined {
      return undefined;
    }
  },
}));
vi.mock("../src/ui/recovery-mnemocode-list.js", () => ({
  CandidateListField: class {
    onChange(): void {}
    request(): undefined {
      return undefined;
    }
  },
}));
vi.mock("../src/ui/recovery-mnemocode-forgotten-dates.js", () => ({
  MnemoCodeForgottenDates: class {
    available = false;
    onEdit(): void {}
    size(): string {
      return "";
    }
  },
}));
// The hints below a word field need a browser; recovery-mnemocode-word-hints.test.ts checks them.
vi.mock("../src/ui/recovery-mnemocode-word-hints.js", () => ({
  attachMnemoCodeWordHints: () => undefined,
}));
vi.mock("@ckd/recovery-backup/fingerprint.js", () => ({
  fingerprintWithoutPassphrase: () => "73c5da0a",
}));
vi.mock("../src/ui/recovery-workspace-shared.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/ui/recovery-workspace-shared.js")>()),
  installFieldImports: () => undefined,
}));

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();

afterEach(async () => {
  fixture.answers.length = 0;
  // Typing schedules the search size 150 ms later; let it run while the page still exists.
  await new Promise((resolve) => setTimeout(resolve, 200));
  vi.unstubAllGlobals();
});

/** The tab on a page with Clear all, its word search chosen, a word of the phrase marked "?". */
function mount() {
  const page = new RecoveryTestPage();
  const panel = page.add("mnemocode-forgotten-panel", "section");
  const radio = (name: string, value: string, checked: boolean): void => {
    const input = page.add(`mnemocode-forgotten-${name}-${value}`, "input", panel);
    Object.assign(input, { type: "radio", name: `mnemocode-forgotten-${name}`, value, checked });
  };
  radio("kind", "word", true);
  radio("kind", "code", false);
  radio("kind", "date", false);
  radio("where", "places", true);
  radio("where", "missing", false);
  for (const id of ["word", "code", "date", "count", "dates-note", "status", "result"])
    page.add(`mnemocode-forgotten-${id}`, "div", panel);
  page.add("mnemocode-forgotten-phrase", "textarea", panel).value = fixture.phrase.replace(
    /about$/u,
    "?",
  );
  page.add("toggle-mnemocode-forgotten-phrase", "button", panel);
  page.add("mnemocode-forgotten-open-decode", "button", panel);
  const fields = page.add("mnemocode-forgotten-search-fields", "div", panel);
  const wallet = page.add("mnemocode-forgotten-wallet", "fieldset", fields);
  page.add("mnemocode-forgotten-wallet-fingerprint-choice", "input", wallet);
  page.add("mnemocode-forgotten-search", "button", fields).textContent = "Search";
  page.add("mnemocode-forgotten-stop", "button", fields);
  const jobs = new RecoveryJobGate();
  jobs.setReady(true);
  const context = {
    jobs,
    writeClipboard: vi.fn(async () => undefined),
    useMnemonicInDeriver: vi.fn(),
    mnemonicToSeed: vi.fn(),
    downloadText: vi.fn(),
  } as unknown as RecoveryFeatureContext;
  new MnemoCodeForgottenTab(context);
  const result = page.require("mnemocode-forgotten-result");
  const button = (text: RegExp): RecoveryTestElement | undefined =>
    result.querySelectorAll("button").find((found) => text.test(found.textContent));
  const found = () => result.querySelectorAll(".candidate-found");
  return { page, jobs, result, button, found };
}

/** The worker's answer: the one candidate, and a candidate list of 4 synthetic bytes. */
function answer(list: Uint8Array): unknown {
  return {
    shown: [{ number: 1, phrase: fixture.phrase, found: "about" }],
    count: 1,
    matched: 0,
    warning: undefined,
    listFull: false,
    listEmpty: false,
    list: { bytes: list, description: "synthetic", records: 1, encrypted: false },
  };
}

/** Presses Search; `list` is the candidate list the worker answers with. */
async function search(f: ReturnType<typeof mount>, list: Uint8Array): Promise<void> {
  f.page.require("mnemocode-forgotten-search").click();
  await settlePromises();
  fixture.answers.shift()?.(answer(list));
  await settlePromises();
}

it.each(["Clear all", "pagehide", "readiness loss"] as const)(
  "takes the candidates, their Use and the candidate list back on %s (R66 L-1)",
  async (event) => {
    const f = mount();
    const list = Uint8Array.of(1, 2, 3, 4);
    await search(f, list);
    // AUD-035-SEC001: a concealed candidate holds no word until the table's Show.
    expect(f.found().map((cell) => cell.textContent)).toEqual(["Hidden"]);
    f.button(/^Show /u)?.click();
    expect(f.found().map((cell) => cell.textContent)).toEqual(["about"]);
    expect(f.button(/^Save candidate list$/u)).toBeDefined();
    // The candidate's phrase is shown with the button that loads it into Generate & Derive.
    f.button(/^Use$/u)?.click();
    expect(f.button(/^Use in Generate/u)).toBeDefined();
    if (event === "Clear all") clearAll(f.page);
    else if (event === "pagehide") f.page.window.dispatchEvent(new Event("pagehide"));
    else f.jobs.setReady(false);
    expect(f.result.children).toEqual([]);
    expect(list).toEqual(Uint8Array.of(0, 0, 0, 0));
  },
);

it("shows nothing of a search that ends after the workspace lost readiness (R66 L-1)", async () => {
  const f = mount();
  f.page.require("mnemocode-forgotten-search").click();
  await settlePromises();
  f.jobs.setReady(false);
  fixture.answers.shift()?.(answer(Uint8Array.of(1, 2, 3, 4)));
  await settlePromises();
  expect(f.result.children).toEqual([]);
  expect(f.page.require("mnemocode-forgotten-status").textContent).toBe(
    "The inputs changed while the job ran, so its result was dropped.",
  );
});

it.each(["blur", "hidden"] as const)(
  "hides the candidate words shown again on window %s (R66 L-2)",
  async (event) => {
    const f = mount();
    await search(f, Uint8Array.of(1, 2, 3, 4));
    const reveal = f.button(/words$/u);
    const shown = () => ({
      concealed: f.found().map((cell) => cell.classList.contains("concealed")),
      label: reveal?.textContent,
      pressed: reveal?.getAttribute("aria-pressed"),
    });
    expect(shown()).toMatchObject({ concealed: [true], label: "Show words" });
    reveal?.click();
    expect(shown()).toEqual({ concealed: [false], label: "Hide words", pressed: "true" });
    f.page.hideOrBlur(event);
    expect(shown()).toEqual({ concealed: [true], label: "Show words", pressed: "false" });
  },
);
