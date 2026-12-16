// Passive delayed canvas callbacks and synthetic matrices; no image or QR encoding runs.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QrPngExport, createPaymentQrAction, createQrAction } from "../src/payment-qr.js";
import { renderSensitiveShares } from "../../../apps/key-derivation/src/ui/recovery-workspace-shared.js";
import { RenderedSecrets } from "../../../apps/key-derivation/src/ui/secrets.js";
import {
  concealedContainer,
  concealedWith,
  repairCard,
} from "../../../apps/key-derivation/src/ui/recovery-mhfe-cards.js";
import { QrActionLifecycle } from "../src/qr-action-lifecycle.js";
import { PassiveQrPage } from "@ckd/test-support/qr-page.js";
import { RecoveryJobGate } from "../../../apps/key-derivation/src/ui/recovery-job-gate.js";
import {
  type RecoveryTestElement,
  settlePromises,
} from "../../../apps/key-derivation/tests/fake-recovery-page.js";

const PUBLIC_PAYLOAD = "public synthetic QR payload";
const PUBLIC_BLOB = new Blob(["public passive PNG fixture"], { type: "image/png" });
const trace = vi.hoisted(() => ({
  encode: vi.fn(),
  download: vi.fn(),
  matrices: [] as { matrix: boolean[][]; rows: boolean[][] }[],
}));

vi.mock("uqr", () => ({ encode: trace.encode }));
vi.mock("@ckd/export/download.js", () => ({ downloadBlob: trace.download }));
vi.mock("@ckd/ui/qr-image-import.js", () => ({ installQrImageImport: vi.fn() }));

let page: PassiveQrPage;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  trace.matrices.length = 0;
  trace.encode.mockImplementation(() => {
    const matrix = [
      [true, false],
      [false, true],
    ];
    trace.matrices.push({ matrix, rows: [...matrix] });
    return { data: matrix };
  });
  page = new PassiveQrPage();
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function attach(element: HTMLElement): void {
  page.body.append(element as unknown as RecoveryTestElement);
}

function control(root: HTMLElement, selector: string): HTMLButtonElement {
  const button = root.querySelector<HTMLButtonElement>(selector);
  if (button === null) throw new Error(`Passive QR fixture lacks ${selector}.`);
  return button;
}

/** MHFE's card of public synthetic repair words, concealed until shown; MHFE offers no QR code. */
function repairWords(access: Parameters<typeof repairCard>[2]): {
  grid: HTMLElement;
  actions: HTMLElement;
} {
  const card = repairCard("public synthetic words", "PUBLIC-TEST-PROFILE", access);
  attach(card);
  const grid = card.querySelector<HTMLElement>(".mhfe-repair-grid");
  const actions = card.querySelector<HTMLElement>(".share-secret-actions");
  if (grid === null || actions === null) throw new Error("The repair card is incomplete.");
  return { grid, actions };
}

/** The card's Save PNG of its QR code. */
function savePng(root: HTMLElement): HTMLButtonElement {
  const save = [...root.querySelectorAll<HTMLButtonElement>(".secret-copy-action")].find(
    (button) => button.textContent === "Save PNG",
  );
  if (save === undefined) throw new Error("The share card has no Save PNG.");
  return save;
}

/** Every canvas drawn from `start` on, such as a PNG export's, is cleared. */
function expectCleared(start = 0): void {
  for (const canvas of page.canvases.slice(start)) {
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
  }
  for (const { matrix, rows } of trace.matrices) {
    expect(matrix).toHaveLength(0);
    expect(rows.every((row) => row.every((value) => value === false))).toBe(true);
  }
}

it.each(["blur", "hidden", "pagehide"] as const)(
  "conceals MHFE repair words and their companion after %s, with no QR code to close",
  (event) => {
    const jobs = new RecoveryJobGate();
    jobs.setReady(true);
    const { grid: output, actions } = repairWords({
      jobs,
      writeClipboard: async () => undefined,
    });
    expect(actions.querySelector(".qr-trigger, .payment-qr-action")).toBeNull();
    const companion = page.createElement("p");
    companion.textContent = "public synthetic repaired words";
    concealedWith(companion as unknown as HTMLElement, output, actions);
    page.body.append(companion);
    control(actions, "button").click();
    expect(companion.classList.contains("concealed")).toBe(false);
    if (event === "pagehide") page.window.dispatchEvent(new Event("pagehide"));
    else page.hideOrBlur(event);
    expect(output.classList.contains("concealed")).toBe(true);
    expect(companion.classList.contains("concealed")).toBe(true);
  },
);

it("shows a share's QR code inside its card, concealed with its text, with a Save PNG that waits for Show", () => {
  const container = page.add("public-share-result");
  renderSensitiveShares(container as unknown as HTMLElement, [PUBLIC_PAYLOAD], async () => {});
  const root = container as unknown as HTMLElement;
  const card = root.querySelector<HTMLElement>("article")!;
  expect(card.querySelector(".qr-trigger, .payment-qr-action")).toBeNull();
  const image = card.querySelector<HTMLElement>(".qr-image")!;
  expect(image.classList.contains("concealed")).toBe(true);
  expect(card.querySelector(".share-secret")!.classList.contains("concealed")).toBe(true);
  const save = savePng(card);
  expect(save.getAttribute("aria-label")).toBe("Save the QR code of share 1 as PNG");
  expect(save.disabled).toBe(true);
});

it("keeps the text of a record too long for one QR code, with a note in place of its QR and Save PNG", () => {
  const container = page.add("public-long-record");
  // 2,332 bytes, one more than version 40 holds in byte mode at error correction M (ISO/IEC 18004
  // table 7: 2,331).
  const long = `ur:envelope/${"x".repeat(2332 - "ur:envelope/".length)}`;
  renderSensitiveShares(
    container as unknown as HTMLElement,
    // 2,331 bytes still fit; one more does not.
    [long.slice(1), long],
    async () => {},
  );
  const cards = [...(container as unknown as HTMLElement).querySelectorAll<HTMLElement>("article")];
  expect(cards).toHaveLength(2);
  expect(cards[0]!.querySelector(".qr-image")).not.toBeNull();
  expect(cards[1]!.querySelector(".qr-image")).toBeNull();
  // AUD-035-SEC001: the concealed card holds no record until Show.
  const text = cards[1]!.querySelector<HTMLElement>(".share-secret")!;
  expect(text.textContent).toBe("Hidden");
  RenderedSecrets.present(text, true);
  expect(text.textContent).toBe(long);
  expect(cards[1]!.querySelector(".field-note")!.textContent).toBe(
    "Too long for one QR code: keep the text.",
  );
  expect(
    [...cards[1]!.querySelectorAll("button")].some((button) => button.textContent === "Save PNG"),
  ).toBe(false);
});

it("registers one Window lifecycle for repeated public widgets and disposes detached results", () => {
  const add = vi.spyOn(page.window, "addEventListener");
  const container = page.add("replaceable-qr-result");
  for (let count = 0; count < 12; count += 1) {
    const action = createPaymentQrAction(page.asDocument(), PUBLIC_PAYLOAD, "Public fixture");
    container.append(action as unknown as RecoveryTestElement);
    control(action, ".qr-trigger").click();
    expect(action.querySelector(".payment-qr-payload")).not.toBeNull();
    container.replaceChildren();
    page.deliverRemoved(action as unknown as RecoveryTestElement);
    expect(action.querySelector(".payment-qr-payload")).toBeNull();
    expect(action.dataset.qrAction).toBeUndefined();
    // A retained, reattached widget stays revoked; a fresh widget gets its own authority.
    container.append(action as unknown as RecoveryTestElement);
    control(action, ".qr-trigger").click();
    expect(control(action, ".qr-trigger").getAttribute("aria-expanded")).toBe("false");
    QrActionLifecycle.disposeWithin(action);
    container.replaceChildren();
  }
  expect(add.mock.calls.filter(([name]) => name === "pagehide")).toHaveLength(1);
  expect(add.mock.calls.filter(([name]) => name === "resize")).toHaveLength(1);
});

it.each(["blur", "hidden"] as const)("conceals an MHFE card after %s", (event) => {
  const jobs = new RecoveryJobGate();
  jobs.setReady(true);
  const access = { jobs, writeClipboard: vi.fn(async () => undefined) };
  const { output, actions } = concealedContainer(PUBLIC_PAYLOAD, access);
  attach(output);
  attach(actions);
  control(actions, "button").click();
  expect(output.classList.contains("concealed")).toBe(false);
  page.hideOrBlur(event);
  expect(output.classList.contains("concealed")).toBe(true);
  expect(control(actions, ".secret-action").disabled).toBe(true);
});

it("refuses before encoding when its current predicate is false", async () => {
  const current = vi.fn(() => false);
  await expect(
    new QrPngExport(page.asDocument()).save(PUBLIC_PAYLOAD, "M", "Public", current),
  ).resolves.toBe(false);
  expect(current).toHaveBeenCalledOnce();
  expect(trace.encode).not.toHaveBeenCalled();
  expect(page.canvases).toHaveLength(0);
  expect(trace.download).not.toHaveBeenCalled();
});

it("checks permission again after delayed encoding and clears cancelled buffers", async () => {
  let allowed = true;
  const current = vi.fn(() => allowed);
  const saving = new QrPngExport(page.asDocument()).save(PUBLIC_PAYLOAD, "M", "Public", current);
  expect(page.pending).toHaveLength(1);
  expect(page.canvases[0]!.width).toBeGreaterThan(0);
  allowed = false;
  page.pending[0]!(PUBLIC_BLOB);
  await expect(saving).resolves.toBe(false);
  expect(current).toHaveBeenCalledTimes(2);
  expect(trace.download).not.toHaveBeenCalled();
  expectCleared();
});

it("publishes once when current and clears successful buffers", async () => {
  const current = vi.fn(() => true);
  const saving = new QrPngExport(page.asDocument()).save(PUBLIC_PAYLOAD, "M", "Public", current);
  page.pending[0]!(PUBLIC_BLOB);
  await expect(saving).resolves.toBe(true);
  expect(current).toHaveBeenCalledTimes(2);
  expect(trace.download).toHaveBeenCalledExactlyOnceWith(PUBLIC_BLOB, "public-qr.png");
  expectCleared();
});

it("clears buffers when toBlob returns null", async () => {
  const saving = new QrPngExport(page.asDocument()).save(PUBLIC_PAYLOAD, "M", "Public");
  page.pending[0]!(null);
  await expect(saving).rejects.toThrow("could not encode the QR image");
  expect(trace.download).not.toHaveBeenCalled();
  expectCleared();
});

it.each(["context", "blob"] as const)("clears buffers after a %s failure", async (failure) => {
  page.failure = failure;
  await expect(
    new QrPngExport(page.asDocument()).save(PUBLIC_PAYLOAD, "M", "Public"),
  ).rejects.toThrow();
  expect(trace.download).not.toHaveBeenCalled();
  expectCleared();
});

it("clears buffers when publication throws", async () => {
  trace.download.mockImplementationOnce(() => {
    throw new Error("Synthetic publication failure.");
  });
  const saving = new QrPngExport(page.asDocument()).save(PUBLIC_PAYLOAD, "M", "Public");
  page.pending[0]!(PUBLIC_BLOB);
  await expect(saving).rejects.toThrow("Synthetic publication failure.");
  expectCleared();
});

it("requires both connected actions and caller permission before Show or Save", async () => {
  let allowed = true;
  const action = createQrAction(page.asDocument(), PUBLIC_PAYLOAD, "Public", PUBLIC_PAYLOAD, {
    current: () => allowed,
  });
  const trigger = control(action, ".qr-trigger");
  trigger.click();
  expect(trace.encode).not.toHaveBeenCalled();
  attach(action);
  allowed = false;
  trigger.click();
  expect(trace.encode).not.toHaveBeenCalled();
  allowed = true;
  trigger.click();
  expect(trace.encode).toHaveBeenCalledOnce();
  allowed = false;
  control(action, ".payment-qr-save").click();
  await settlePromises();
  expect(page.canvases).toHaveLength(0);
  expect(trace.download).not.toHaveBeenCalled();
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expectCleared();
});

it.each(["owner", "detached", "pagehide"])(
  "does not label an export Saved after %s invalidation",
  async (reason) => {
    let allowed = true;
    const action = createQrAction(page.asDocument(), PUBLIC_PAYLOAD, "Public", PUBLIC_PAYLOAD, {
      current: () => allowed,
    });
    attach(action);
    control(action, ".qr-trigger").click();
    const save = control(action, ".payment-qr-save");
    save.click();
    if (reason === "owner") allowed = false;
    else if (reason === "pagehide") page.window.dispatchEvent(new Event("pagehide"));
    else action.remove();
    page.pending[0]!(PUBLIC_BLOB);
    await settlePromises();
    expect(trace.download).not.toHaveBeenCalled();
    expect(save.textContent).toBe("Save as PNG");
    expect(control(action, ".qr-trigger").getAttribute("aria-expanded")).toBe("false");
    expectCleared();
  },
);

it("keeps departed widgets revoked while allowing a fresh public widget", () => {
  const old = createPaymentQrAction(page.asDocument(), PUBLIC_PAYLOAD, "Old payment");
  attach(old);
  control(old, ".qr-trigger").click();
  page.window.dispatchEvent(new Event("pagehide"));
  control(old, ".qr-trigger").click();
  expect(control(old, ".qr-trigger").getAttribute("aria-expanded")).toBe("false");
  const fresh = createPaymentQrAction(page.asDocument(), PUBLIC_PAYLOAD, "New payment");
  attach(fresh);
  control(fresh, ".qr-trigger").click();
  expect(control(fresh, ".qr-trigger").getAttribute("aria-expanded")).toBe("true");
  expect(trace.encode).toHaveBeenCalledTimes(2);
  expectCleared();
});

it("keeps public payment PNG export working without an optional predicate", async () => {
  const action = createPaymentQrAction(page.asDocument(), "bitcoin:public-fixture", "Payment");
  attach(action);
  control(action, ".qr-trigger").click();
  const save = control(action, ".payment-qr-save");
  save.click();
  page.pending[0]!(PUBLIC_BLOB);
  await settlePromises();
  expect(trace.download).toHaveBeenCalledExactlyOnceWith(PUBLIC_BLOB, "payment-qr.png");
  expect(save.textContent).toBe("Saved PNG");
  expectCleared();
});

it.each(["concealed", "owner", "detached", "pagehide"])(
  "uses the real sensitive-card predicate after %s invalidation",
  async (reason) => {
    let allowed = true;
    const container = page.add("public-share-result");
    renderSensitiveShares(
      container as unknown as HTMLElement,
      [PUBLIC_PAYLOAD],
      vi.fn(async () => undefined),
      [],
      [],
      () => allowed,
    );
    const root = container as unknown as HTMLElement;
    const text = root.querySelector<HTMLElement>(".share-secret")!;
    text.classList.remove("concealed");
    // The card's own QR image stays drawn while the card does; the export's canvas is cleared.
    const exported = page.canvases.length;
    const save = savePng(root);
    save.dispatchEvent(new Event("click"));
    if (reason === "concealed") text.classList.add("concealed");
    else if (reason === "owner") allowed = false;
    else if (reason === "pagehide") page.window.dispatchEvent(new Event("pagehide"));
    else container.replaceChildren();
    page.pending[0]!(PUBLIC_BLOB);
    await settlePromises();
    expect(trace.download).not.toHaveBeenCalled();
    expectCleared(exported);
  },
);

it("guards sensitive Copy, Copy all and Save PNG against unrevealed or stale cards", async () => {
  let allowed = true;
  const copy = vi.fn(async () => undefined);
  const container = page.add("public-share-result");
  renderSensitiveShares(
    container as unknown as HTMLElement,
    [PUBLIC_PAYLOAD, "second public synthetic payload"],
    copy,
    [],
    [],
    () => allowed,
  );
  const root = container as unknown as HTMLElement;
  const cards = [...root.querySelectorAll<HTMLElement>("article")];
  const texts = [...root.querySelectorAll<HTMLElement>(".share-secret")];
  const buttons = [...root.querySelectorAll<HTMLButtonElement>(".secret-copy-action")].filter(
    (button) => button.textContent !== "Save PNG",
  );
  const saves = [...root.querySelectorAll<HTMLButtonElement>(".secret-copy-action")].filter(
    (button) => button.textContent === "Save PNG",
  );
  expect(saves).toHaveLength(2);
  // Dispatch bypasses disabled buttons to prove the callback's predicate, not presentation alone.
  const pressCopy = (): void => {
    for (const button of buttons) button.dispatchEvent(new Event("click"));
  };
  const encodedBefore = trace.encode.mock.calls.length;
  pressCopy();
  for (const save of saves) save.dispatchEvent(new Event("click"));
  expect(copy).not.toHaveBeenCalled();
  // Each card drew its own QR code once; a concealed card's Save PNG encodes nothing more.
  expect(trace.encode.mock.calls.length).toBe(encodedBefore);
  texts[0]!.classList.remove("concealed");
  pressCopy();
  await settlePromises();
  expect(copy).toHaveBeenCalledExactlyOnceWith(PUBLIC_PAYLOAD);
  copy.mockClear();
  texts[1]!.classList.remove("concealed");
  buttons[2]!.dispatchEvent(new Event("click"));
  await settlePromises();
  expect(copy).toHaveBeenCalledExactlyOnceWith(
    `${PUBLIC_PAYLOAD}\nsecond public synthetic payload`,
  );
  copy.mockClear();
  allowed = false;
  pressCopy();
  expect(copy).not.toHaveBeenCalled();
  allowed = true;
  cards[0]!.remove();
  buttons[0]!.dispatchEvent(new Event("click"));
  buttons[2]!.dispatchEvent(new Event("click"));
  expect(copy).not.toHaveBeenCalled();
});
