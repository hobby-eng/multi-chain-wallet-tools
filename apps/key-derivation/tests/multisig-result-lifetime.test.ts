// The Multisig wallet's built result belongs to the inputs it was built from (R64 M-1): the
// Basic/Advanced switch only changes how it is shown. The real page module runs; the derivation
// worker is replaced by the same in-process derivation the worker runs (workers/multisig-wallet.ts).
import { afterEach, expect, it, vi } from "vitest";
import { RecoveryFeatureFixture } from "@ckd/test-support/recovery-feature.js";
import type { MultisigWalletOptions } from "@ckd/coins/multisig-wallet.js";
import { ResultMode } from "@ckd/ui/result-mode.js";
import { edit, settlePromises } from "./fake-recovery-page.js";

/** What the page asked of its workers; while `hold` is set, each request waits for release(). */
const worker = vi.hoisted(() => ({
  requests: [] as [number, number][],
  hold: false,
  waiting: [] as (() => void)[],
  release(): void {
    for (const resume of this.waiting.splice(0)) resume();
  },
}));

vi.mock("../src/workers/derive-client.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("../src/workers/derive-client.js")>();
  const { deriveMultisigWallet } = await import("../src/workers/multisig-wallet.js");
  class DerivationWorkerClient {
    #stopped: Error | undefined;
    async deriveMultisigWallet(seeds: readonly Uint8Array[], options: MultisigWalletOptions) {
      worker.requests.push([options.start, options.count]);
      // As the real client, every request carries copies of the seeds, which the worker wipes.
      const copies = seeds.map((seed) => seed.slice());
      if (worker.hold) await new Promise<void>((resume) => worker.waiting.push(resume));
      if (this.#stopped !== undefined) {
        for (const copy of copies) copy.fill(0);
        throw this.#stopped;
      }
      return deriveMultisigWallet(copies, options);
    }
    terminate(cause: Error = new original.DerivationCancelledError("Worker ended.")): void {
      this.#stopped = cause;
    }
    cancel(): void {}
  }
  return { ...original, DerivationWorkerClient };
});
import { recoveryFeature as multisig } from "../src/ui/recovery-multisig.js";

const ZERO = `${"abandon ".repeat(11)}about`;
const LEGAL = "legal winner thank year wave sausage worth useful legal winner thank yellow";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  worker.requests.length = 0;
  worker.hold = false;
  worker.release();
});

/** Turns of the event loop, as the build's batches take them, until `done` or a bound. */
async function turnsUntil(done: () => boolean): Promise<void> {
  for (let turn = 0; turn < 1000 && !done(); turn += 1)
    await new Promise((resume) => setTimeout(resume, 0));
}

function mount() {
  const fixture = new RecoveryFeatureFixture();
  const { page } = fixture;
  const panel = page.add("multisig-panel", "section");
  page.add("multisig-cosigners", "textarea", panel);
  page.add("multisig-passphrases", "textarea", panel);
  const scheme = page.add("multisig-scheme", "select", panel);
  const path = page.add("multisig-path", "select", panel);
  for (const id of ["multisig-required", "multisig-account", "multisig-start", "multisig-count"])
    page.add(id, "input", panel);
  for (const id of ["multisig-network", "multisig-order", "multisig-branch"])
    page.add(id, "select", panel);
  const output = page.add("multisig-output", "div", panel);
  for (const id of ["multisig-summary", "multisig-results", "multisig-notices"])
    page.add(id, "div", output);
  // The page's options for Bitcoin P2WSH with its BIP48 script type 2 path (index.html).
  const option = (value: string, dataset: Record<string, string>) => ({
    value,
    hidden: false,
    disabled: false,
    dataset,
  });
  const paths = [option("bip48-2", { scheme: "bitcoin-p2wsh" })];
  Object.defineProperty(scheme, "selectedOptions", {
    get: () => [option("bitcoin-p2wsh", {})],
  });
  Object.defineProperty(path, "options", { get: () => paths });
  Object.defineProperty(path, "selectedOptions", { get: () => paths });
  scheme.value = "bitcoin-p2wsh";
  path.value = "bip48-2";
  multisig.install(fixture.context);
  fixture.jobs.setReady(true);
  const values = {
    "multisig-required": "2",
    "multisig-account": "0",
    "multisig-start": "0",
    "multisig-count": "3",
    "multisig-network": "mainnet",
    "multisig-order": "sorted",
    "multisig-branch": "0",
  };
  for (const [id, value] of Object.entries(values)) page.require(id).value = value;
  page.require("multisig-cosigners").value = `${ZERO}\n${LEGAL}`;
  const list = page.require("multisig-results");
  const shown = () => ({
    status: page.require("multisig-status").textContent,
    hidden: output.hidden,
    grouped: list.querySelectorAll(".grouped-basic-results").length,
    cards: list.querySelectorAll("article.address-card").length,
  });
  return { page, list, shown };
}

const BUILT = "Bitcoin P2WSH multisig · 2 of 2: 3 addresses.";
// Shown only in advanced mode: the first cosigner's account key, from the public zero phrase.
const COSIGNER_1 =
  "Cosigner 1 · recovery phrase · account key [73c5da0a/48h/0h/0h/2h]xpub6DkFAXWQ2dHxq2vatrt9qyA3bXYU4ToWQwCHbf5XB2mSTexcHZCeKS1VZYcPoBd5X8yVcbXFHJR9R8UCVpt82VX1VhR28mCyxUFL4r6KFrf";

it("shows a built wallet's advanced details, and an edit still removes it (R64 M-1)", async () => {
  const { page, list, shown } = mount();
  page.require("run-multisig").dispatchEvent(new Event("click"));
  await settlePromises();
  expect(shown()).toEqual({ status: BUILT, hidden: false, grouped: 1, cards: 3 });
  expect(page.require("multisig-summary").text).not.toContain(COSIGNER_1);

  // The page's one switch shows the built wallet in Advanced, and changes none of its inputs.
  ResultMode.of(document).set("advanced");
  expect(shown()).toEqual({ status: BUILT, hidden: false, grouped: 0, cards: 3 });
  expect(page.require("multisig-summary").text).toContain(COSIGNER_1);

  edit(page.require("multisig-cosigners"), `${LEGAL}\n${ZERO}`);
  expect(shown()).toEqual({ status: "", hidden: true, grouped: 0, cards: 0 });
  expect(page.require("multisig-summary").children).toHaveLength(0);
  expect(list.children).toHaveLength(0);
});

it("offers no row selection, which the tab has no action for, in either mode (AUD-044-UI005)", async () => {
  const { page, list, shown } = mount();
  page.require("run-multisig").dispatchEvent(new Event("click"));
  await settlePromises();
  const addresses = () =>
    list.querySelectorAll('[data-copy-field="address"]').map((copy) => copy.dataset.copyRow);
  const concealed = () =>
    list.querySelectorAll('[data-secret="true"]').map((copy) => copy.disabled);
  for (const mode of ["basic", "advanced", "basic"] as const) {
    ResultMode.of(document).set(mode);
    expect(list.querySelectorAll("[data-select-row]")).toHaveLength(0);
    // The change of mode keeps the wallet and what it hides.
    expect(shown()).toMatchObject({ status: BUILT, hidden: false, cards: 3 });
    expect(addresses()).toEqual(["0", "1", "2"]);
    expect(concealed().every(Boolean)).toBe(true);
  }
  // A wallet built anew shows its rows without boxes too.
  page.require("run-multisig").dispatchEvent(new Event("click"));
  await settlePromises();
  expect([shown().cards, list.querySelectorAll("[data-select-row]").length]).toEqual([3, 0]);
});

it.each(["blur", "hidden"] as const)(
  "hides a built wallet's private keys again on window %s (R65 L-1)",
  async (event) => {
    const { page, list } = mount();
    page.require("run-multisig").dispatchEvent(new Event("click"));
    await settlePromises();
    const reveal = page.require("toggle-multisig-private");
    const copies = () =>
      list
        .querySelectorAll('[data-secret="true"]')
        .map((button) => (button.disabled ? "disabled" : "enabled"));
    const shown = () => ({
      revealed: list.classList.contains("revealed"),
      summary: page.require("multisig-summary").classList.contains("revealed"),
      pressed: reveal.getAttribute("aria-pressed"),
      label: reveal.textContent,
      copies: [...new Set(copies())],
    });
    reveal.click();
    expect(shown()).toEqual({
      revealed: true,
      summary: true,
      pressed: "true",
      label: "Hide private keys",
      copies: ["enabled"],
    });
    page.hideOrBlur(event);
    expect(shown()).toEqual({
      revealed: false,
      summary: false,
      pressed: "false",
      label: "Show private keys",
      copies: ["disabled"],
    });
  },
);

it("empties every private field it retires, also one someone kept a reference to (AUD-037-SEC003)", async () => {
  const { page, list } = mount();
  page.require("run-multisig").dispatchEvent(new Event("click"));
  await settlePromises();
  page.require("toggle-multisig-private").click();
  const kept = [
    ...list.querySelectorAll(".secret-value"),
    ...page.require("multisig-summary").querySelectorAll(".secret-value"),
  ];
  expect(kept.length).toBeGreaterThan(0);
  expect(kept.some((field) => /^[KL5c]\w{50,}$/u.test(field.textContent ?? ""))).toBe(true);
  edit(page.require("multisig-cosigners"), `${LEGAL}\n${ZERO}`);
  expect(kept.map((field) => field.textContent)).toEqual(kept.map(() => ""));
});

it.each([
  [1, [[0, 1]]],
  [50, [[0, 50]]],
  [
    51,
    [
      [0, 50],
      [50, 1],
    ],
  ],
  [1000, Array.from({ length: 20 }, (_, place) => [place * 50, 50])],
])(
  "builds %i addresses in worker requests of at most 50 (AUD-040-FUN003)",
  async (count, asked) => {
    const { page } = mount();
    page.require("multisig-count").value = String(count);
    const run = page.require("run-multisig");
    run.dispatchEvent(new Event("click"));
    await turnsUntil(() => !run.disabled);
    expect(page.require("multisig-status").textContent).toBe(
      `Bitcoin P2WSH multisig · 2 of 2: ${count} address${count === 1 ? "" : "es"}.`,
    );
    expect(worker.requests).toEqual(asked);
  },
);

it("refuses 1,001 addresses before any worker request", async () => {
  const { page } = mount();
  page.require("multisig-count").value = "1001";
  page.require("run-multisig").dispatchEvent(new Event("click"));
  await settlePromises();
  expect(page.require("multisig-status").textContent).toBe(
    "Number of addresses must be an integer from 1 to 1000.",
  );
  expect(worker.requests).toEqual([]);
});

it("shows the count and the time while it builds, and Cancel stops it between batches", async () => {
  const { page, shown } = mount();
  page.require("multisig-count").value = "1000";
  worker.hold = true;
  const run = page.require("run-multisig");
  run.dispatchEvent(new Event("click"));
  await settlePromises();
  const status = page.require("multisig-status");
  const cancel = page.require("cancel-multisig");
  expect(status.textContent).toMatch(
    /^Building the multisig wallet · 0 of 1000 addresses · \d+ s elapsed$/u,
  );
  expect(cancel.hidden).toBe(false);
  worker.release();
  await turnsUntil(() => worker.requests.length === 2);
  expect(status.textContent).toMatch(
    /^Building the multisig wallet · 50 of 1000 addresses · \d+ s elapsed · about \d+ s left$/u,
  );
  cancel.click();
  worker.release();
  await turnsUntil(() => !run.disabled);
  expect(worker.requests).toEqual([
    [0, 50],
    [50, 50],
  ]);
  expect(cancel.hidden).toBe(true);
  expect(shown()).toEqual({ status: "Build cancelled.", hidden: true, grouped: 0, cards: 0 });
});
