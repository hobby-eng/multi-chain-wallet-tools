import { afterEach, expect, it, vi } from "vitest";
import { CopyFeedback } from "../src/copy-feedback.js";
import { CompleteIdPage } from "@ckd/test-support/complete-id-page.js";

function fixture(icon: boolean, announced: string[] = []) {
  const page = new CompleteIdPage();
  const button = Object.assign(page.add("copy", "button"), { title: "Original public title" });
  button.textContent = "Copy public data";
  button.title = "Original public title";
  button.dataset.iconButton = String(icon);
  const queued = new Map<number, () => void>();
  const delivered: (() => void)[] = [];
  let next = 0;
  const feedback = new CopyFeedback(
    {
      setTimeout(callback) {
        const deliver = () => callback();
        queued.set(++next, deliver);
        delivered.push(deliver);
        return next;
      },
      clearTimeout(id) {
        queued.delete(id);
      },
    },
    {
      announce: (message) => announced.push(message),
      clear: () => announced.push(""),
    },
  );
  const nativeButton = page.asDocument().querySelector<HTMLButtonElement>("#copy")!;
  return { feedback, button, nativeButton, queued, delivered };
}

afterEach(() => vi.unstubAllGlobals());

it.each([true, false])(
  "restores the original copy control after repeated success (icon %s)",
  (icon) => {
    const setup = fixture(icon);
    setup.feedback.flash(setup.nativeButton);
    setup.feedback.flash(setup.nativeButton);
    expect(setup.queued.size).toBe(1);
    setup.delivered[0]!(); // An already queued obsolete native callback must not shorten new feedback.
    expect(icon ? setup.button.title : setup.button.textContent).toBe(icon ? "Copied" : "Copied ✓");
    expect(setup.button.classList.contains("copied")).toBe(true);
    setup.delivered[1]!();
    expect(setup.button.textContent).toBe("Copy public data");
    expect(setup.button.title).toBe("Original public title");
    expect(setup.button.classList.contains("copied")).toBe(false);
  },
);

it("says Copied to screen readers once per confirmation and takes it back when it ends", () => {
  const announced: string[] = [];
  const setup = fixture(false, announced);
  setup.feedback.flash(setup.nativeButton);
  expect(announced).toEqual(["Copied"]);
  setup.delivered[0]!();
  expect(announced).toEqual(["Copied", ""]);
});

it("confirms only a write that succeeded and passes a refusal on unchanged", async () => {
  const page = new CompleteIdPage();
  const button = page.add("copy-after", "button");
  button.textContent = "Copy";
  const nativeButton = page.asDocument().querySelector<HTMLButtonElement>("#copy-after")!;
  const refusal = new Error("Clipboard access failed.");
  await expect(CopyFeedback.after(nativeButton, Promise.reject(refusal))).rejects.toBe(refusal);
  expect(button.textContent).toBe("Copy");
  expect(button.classList.contains("copied")).toBe(false);
});

it("shows and passes on nothing once its button left the page (AUD-037-API005)", async () => {
  const page = new CompleteIdPage();
  const button = page.add("copy-gone", "button");
  button.textContent = "Copy";
  const nativeButton = page.asDocument().querySelector<HTMLButtonElement>("#copy-gone")!;
  let deliver!: () => void;
  let refuse!: (cause: unknown) => void;
  const success = CopyFeedback.after(nativeButton, new Promise<void>((done) => (deliver = done)));
  const refusal = CopyFeedback.after(
    nativeButton,
    new Promise<void>((_, rejected) => (refuse = rejected)),
  );
  button.remove();
  deliver();
  refuse(new Error("Clipboard access failed."));
  await expect(success).resolves.toBe(false);
  await expect(refusal).resolves.toBe(false);
  expect(button.textContent).toBe("Copy");
  expect(button.classList.contains("copied")).toBe(false);
});

it("changes the live region's text on a repeated copy, so that it is said again", () => {
  vi.useFakeTimers();
  try {
    const page = new CompleteIdPage();
    page.add("copy-twice", "button").textContent = "Copy";
    const document = page.asDocument();
    const button = document.querySelector<HTMLButtonElement>("#copy-twice")!;
    const feedback = CopyFeedback.of(document);
    const spoken: string[] = [];
    for (let copy = 0; copy < 3; copy += 1) {
      feedback.flash(button);
      spoken.push(document.querySelector("[data-copy-announcer]")?.textContent ?? "");
    }
    expect(spoken).toEqual(["Copied", "Copied\u00a0", "Copied"]);
    vi.runAllTimers();
    expect(document.querySelector("[data-copy-announcer]")?.textContent).toBe("");
  } finally {
    vi.useRealTimers();
  }
});

it("attempt confirms a copy, says Copy failed on a refusal, and never rejects (AUD-035-API003)", async () => {
  vi.useFakeTimers();
  try {
    const page = new CompleteIdPage();
    page.add("copy-taken", "button").textContent = "Copy";
    page.add("copy-refused", "button").textContent = "Copy";
    const document = page.asDocument();
    const taken = document.querySelector<HTMLButtonElement>("#copy-taken")!;
    const refused = document.querySelector<HTMLButtonElement>("#copy-refused")!;
    const spoken = () => document.querySelector("[data-copy-announcer]")?.textContent;
    await expect(CopyFeedback.attempt(taken, Promise.resolve())).resolves.toBeUndefined();
    expect(taken.textContent).toBe("Copied ✓");
    expect(spoken()).toBe("Copied");
    await expect(
      CopyFeedback.attempt(refused, Promise.reject(new Error("Clipboard access failed."))),
    ).resolves.toBeUndefined();
    expect(refused.textContent).toBe("Copy failed");
    expect(refused.classList.contains("copied")).toBe(false);
    expect(spoken()).toBe("Copy failed");
    vi.runAllTimers();
    expect([taken.textContent, refused.textContent, spoken()]).toEqual(["Copy", "Copy", ""]);
  } finally {
    vi.useRealTimers();
  }
});

it.each(["copied", "refused"] as const)(
  "attempt shows and says nothing when the write is %s after the button left the page",
  async (outcome) => {
    const page = new CompleteIdPage();
    page.add("copy-cleared", "button").textContent = "Copy";
    const document = page.asDocument();
    const button = document.querySelector<HTMLButtonElement>("#copy-cleared")!;
    let settle: () => void = () => undefined;
    const write = new Promise<void>((resolve, reject) => {
      settle = outcome === "copied" ? resolve : () => reject(new Error("Clipboard access failed."));
    });
    const attempt = CopyFeedback.attempt(button, write);
    // Clear removes the result, and its button, while the browser still writes.
    button.remove();
    settle();
    await expect(attempt).resolves.toBeUndefined();
    expect(button.textContent).toBe("Copy");
    expect(button.classList.contains("copied")).toBe(false);
    expect(document.querySelector("[data-copy-announcer]")?.textContent ?? "").toBe("");
  },
);
