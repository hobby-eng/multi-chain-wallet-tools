import { afterEach, expect, it, vi } from "vitest";
import { MhfePasswordTab, type MhfePasswordEngine } from "../src/ui/recovery-mhfe-password.js";
import { RecoveryJobGate, bindJobGate } from "../src/ui/recovery-job-gate.js";
import { RecoveryTestPage, settlePromises } from "./fake-recovery-page.js";

afterEach(() => vi.unstubAllGlobals());

/** The Password tab's elements on a passive page, with its Make button and the job gate. */
function passwordPage() {
  const page = new RecoveryTestPage();
  const panel = page.add("mhfe-password-panel");
  for (const suffix of [
    "kind",
    "count",
    "count-label",
    "dice",
    "rolls",
    "result",
    "make",
    "count-field",
    "rolls-field",
  ])
    page.add(
      `mhfe-password-${suffix}`,
      suffix === "make"
        ? "button"
        : suffix === "count"
          ? "input"
          : suffix === "kind"
            ? "select"
            : "div",
      panel,
    );
  page.add("toggle-mhfe-password-rolls", "button", panel);
  // The length and kinds of random characters.
  page.add("mhfe-password-chars", "div", panel);
  page.add("mhfe-password-chars-length", "select", panel);
  for (const kind of ["lower", "upper", "digits", "symbols", "lookalikes"])
    page.add(`mhfe-password-chars-${kind}`, "input", panel);
  page.require("mhfe-password-count").value = "5";
  const button = document.querySelector<HTMLButtonElement>("#mhfe-password-make")!;
  const jobs = new RecoveryJobGate();
  jobs.setReady(true);
  bindJobGate(jobs, [button], document.createElement("p"));
  return { page, button, jobs };
}

it.each([
  { stage: "package", lost: true, reopened: false },
  { stage: "make", lost: true, reopened: false },
  { stage: "make", lost: false, reopened: false },
  { stage: "make", lost: true, reopened: true },
])(
  "keeps password publication current at $stage (lost=$lost, reopened=$reopened)",
  async ({ stage, lost, reopened }) => {
    const { page, button, jobs } = passwordPage();
    let release: (() => void) | undefined;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const make = vi.fn(async () => {
      if (stage === "make") await pending;
      return { password: "public synthetic password", bits: 64, weak: false, checkWord: false };
    });
    const passwords = vi.fn(async () => {
      if (stage === "package") await pending;
      return { make };
    });
    const engine: MhfePasswordEngine = {
      whenPassed() {},
      passwordParameters: async () => {
        throw new Error("This fixture does not load startup parameters.");
      },
      passwords,
    };
    new MhfePasswordTab({ jobs, writeClipboard: async () => undefined }, engine);
    page.require("mhfe-password-make").click();
    await settlePromises();
    if (lost) jobs.setReady(false);
    if (reopened) jobs.setReady(true);
    if (release === undefined) throw new Error("The pending boundary was not installed.");
    release();
    await settlePromises();
    expect(page.require("mhfe-password-result").querySelectorAll("textarea")).toHaveLength(
      lost ? 0 : 1,
    );
    expect(make).toHaveBeenCalledTimes(stage === "package" && lost ? 0 : 1);
    expect(button.disabled).toBe(lost && !reopened);
    if (lost && !reopened) {
      button.dispatchEvent(new Event("click"));
      await settlePromises();
    }
    expect(passwords).toHaveBeenCalledOnce();
  },
);

it("keeps a password shown with Show shown when Make another replaces it", async () => {
  const { page, jobs } = passwordPage();
  let made = 0;
  const make = vi.fn(async () => {
    made += 1;
    return {
      password: `public synthetic password ${made}`,
      bits: 64,
      weak: false,
      checkWord: false,
    };
  });
  const engine: MhfePasswordEngine = {
    whenPassed() {},
    passwordParameters: async () => {
      throw new Error("This fixture does not load startup parameters.");
    },
    passwords: async () => ({ make }),
  };
  new MhfePasswordTab({ jobs, writeClipboard: async () => undefined }, engine);
  const result = page.require("mhfe-password-result");
  const output = () => result.querySelectorAll("textarea")[0]!;
  // Show acts only on a field on the page: the passive elements say so as native ones do.
  const element = Object.getPrototypeOf(result) as object;
  Object.defineProperty(element, "isConnected", {
    configurable: true,
    get(this: Parameters<typeof page.body.contains>[0]) {
      return page.body.contains(this);
    },
  });
  try {
    page.require("mhfe-password-make").click();
    await settlePromises();
    expect(output().classList.contains("concealed")).toBe(true);
    // The first button of the result is its Show.
    result.querySelectorAll("button")[0]!.click();
    expect(output().classList.contains("concealed")).toBe(false);
    page.require("mhfe-password-make").click();
    await settlePromises();
    expect(output().value).toBe("public synthetic password 2");
    expect(output().classList.contains("concealed")).toBe(false);
  } finally {
    Reflect.deleteProperty(element, "isConnected");
  }
});

it("makes random characters itself, of the length and kinds chosen, without MHFE", async () => {
  const { page, jobs } = passwordPage();
  const passwords = vi.fn(async () => {
    throw new Error("Random characters do not reach MHFE.");
  });
  const engine: MhfePasswordEngine = {
    whenPassed() {},
    passwordParameters: async () => {
      throw new Error("This fixture does not load startup parameters.");
    },
    passwords,
  };
  new MhfePasswordTab({ jobs, writeClipboard: async () => undefined }, engine);
  const kind = page.require("mhfe-password-kind");
  kind.value = "characters";
  kind.dispatchEvent(new Event("change"));
  // The length and kinds replace the count of words, and dice make words only.
  expect(page.require("mhfe-password-chars").hidden).toBe(false);
  expect(page.require("mhfe-password-count").hidden).toBe(true);
  expect(page.require("mhfe-password-count-label").hidden).toBe(true);
  expect(page.require("mhfe-password-dice").disabled).toBe(true);
  for (const unticked of ["upper", "symbols"]) {
    const box = page.require(`mhfe-password-chars-${unticked}`);
    box.checked = false;
    box.dispatchEvent(new Event("change"));
  }
  const length = page.require("mhfe-password-chars-length");
  expect(length.value).toBe("16");
  length.value = "13";
  page.require("mhfe-password-make").click();
  await settlePromises();
  const result = page.require("mhfe-password-result");
  const output = result.querySelectorAll("textarea")[0]!;
  // Concealed, the field holds no character of the password.
  expect(output.classList.contains("concealed")).toBe(true);
  expect(output.value).toBe("Hidden");
  // Show acts only on a field on the page: the passive elements say so as native ones do.
  const element = Object.getPrototypeOf(result) as object;
  Object.defineProperty(element, "isConnected", {
    configurable: true,
    get(this: Parameters<typeof page.body.contains>[0]) {
      return page.body.contains(this);
    },
  });
  try {
    // The first button of the result is its Show.
    result.querySelectorAll("button")[0]!.click();
  } finally {
    Reflect.deleteProperty(element, "isConnected");
  }
  // Without look-alikes: no l, no 0 and no 1.
  expect(output.value).toMatch(/^(?=.*[a-z])(?=.*[2-9])[a-km-z2-9]{13}$/u);
  expect(result.text).toContain("13 characters (a–z, 0–9, no look-alikes), about 65.5 bits.");
  expect(passwords).not.toHaveBeenCalled();
  // Back to words, the count returns and the characters hide.
  kind.value = "words";
  kind.dispatchEvent(new Event("change"));
  expect(page.require("mhfe-password-chars").hidden).toBe(true);
  expect(page.require("mhfe-password-count").hidden).toBe(false);
});

it("refuses a length of characters the list does not offer and shows no password", async () => {
  const { page, jobs } = passwordPage();
  const engine: MhfePasswordEngine = {
    whenPassed() {},
    passwordParameters: async () => {
      throw new Error("This fixture does not load startup parameters.");
    },
    passwords: vi.fn(),
  };
  new MhfePasswordTab({ jobs, writeClipboard: async () => undefined }, engine);
  const kind = page.require("mhfe-password-kind");
  kind.value = "characters";
  kind.dispatchEvent(new Event("change"));
  page.require("mhfe-password-chars-length").value = "65";
  page.require("mhfe-password-make").click();
  await settlePromises();
  const result = page.require("mhfe-password-result");
  expect(result.querySelectorAll("textarea")).toHaveLength(0);
  expect(result.text).toContain("Choose a length from 11 to 64 characters for these characters.");
});
