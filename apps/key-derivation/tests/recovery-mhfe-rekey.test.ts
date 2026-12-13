import { afterEach, describe, expect, it, vi } from "vitest";

// The test replaces the engine's client and password review, so the package's WebAssembly is
// never compiled; the import only needs a value.
vi.mock("@ckd/recovery-mhfe-wasm/runtime/mhfe.wasm", () => ({ default: new Uint8Array() }));

import { MhfeError } from "@ckd/recovery-mhfe-wasm/core/client.js";
import { CANCELLED } from "@ckd/recovery-mhfe-wasm/runtime/runtime.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import { MhfeEngine } from "../src/ui/recovery-mhfe-engine.js";
import { KEEP_FOR_OTHER_WALLETS, MhfeRekeyTab } from "../src/ui/recovery-mhfe-rekey.js";
import { rekeyPassesWalletCheck } from "../src/ui/recovery-mhfe-status.js";
import {
  type FakeElement,
  elementByText,
  findElement,
  installPage,
  settle,
  texts,
  withPackageValues,
} from "./fake-mhfe-page.js";

// The rekey tab's regression tests for AUD-022-API004 (what a rekey is told about the wallet's
// BIP39 passphrase) and AUD-022-API007 (the owner's phrase on every way out), driven through the
// real tab and its fields with a synthetic client (AUD-023-ARC001). No WebAssembly or Argon2 runs.

/** The lists of answers the tab offers or hides, with the value of each answer. */
const ANSWERS: Readonly<Record<string, readonly [string, string][]>> = {
  "mhfe-rekey-reference-kind": [
    ["mhfe-rekey-ref-address", "address"],
    ["mhfe-rekey-ref-fingerprint", "fingerprint"],
    ["mhfe-rekey-ref-owner", "owner"],
  ],
};

/** The new container that the synthetic client seals. */
const SEALED = {
  container: "synthetic new container",
  containerFingerprint: "00000000",
  suiteId: "MHFE-BIP39-256-EXPERIMENTAL-3",
  builtInCheck: true,
  repairWords: null,
  repairProfile: null,
  keep: [{ item: "containerWords", words: 12 }, { item: "password" }],
};

type RekeyRequest = Record<string, unknown> & {
  confirmation: { owner?: (check: { phrase: string }) => Promise<boolean> };
};

/**
 * The tab over a synthetic client: `confirmation` is what readContainer reports for 12 words, and
 * `rekey` decides what client.rekey does with each request.
 */
function setup(
  confirmation: "builtInCheck" | "walletOrOwner",
  rekey: (request: RekeyRequest, cancelled: Promise<unknown>) => Promise<unknown> = async () =>
    SEALED,
  waitBeforeNewPassword?: Promise<void>,
) {
  const element = installPage(ANSWERS);
  const gate = new RecoveryJobGate();
  gate.setReady(true);
  const engine = new MhfeEngine();
  withPackageValues(engine);
  element("#mhfe-rekey-repair-count").value = "0";
  const requests: RekeyRequest[] = [];
  let reviews = 0;
  // As MhfeClient.cancel does: the running operation resolves to CANCELLED.
  let cancel!: () => void;
  const cancelled = new Promise<unknown>((resolve) => (cancel = () => resolve(CANCELLED)));
  engine.cancelCore = () => cancel();
  // A container phrase as typed is read first; these are valid containers.
  engine.repair = (async () => ({
    inspectContainer: async () => ({ reading: "container", wordCount: 12, unreadable: [] }),
  })) as never;
  engine.client = (async () => ({
    readContainer: async (container: string) => ({
      container,
      suiteId: "SYNTHETIC",
      containerFingerprint: "00000000",
      builtInCheckLengths: confirmation === "builtInCheck" ? [12] : [],
      phraseLengths: [12],
      confirmationFor: { 12: confirmation },
    }),
    rekey: (request: RekeyRequest) => {
      requests.push(request);
      return rekey(request, cancelled);
    },
  })) as never;
  // A synthetic review that needs no answer.
  engine.passwords = (async () => ({
    make: async () => ({
      password: "public made password five words",
      bits: 64,
      weak: false,
      checkWord: false,
    }),
    // The old password is reviewed first; a test may hold the rekey there.
    review: async () => {
      reviews += 1;
      if (reviews === 1) await waitBeforeNewPassword;
      return {
        profile: "MHFE-PASSWORD-CHECK-1",
        reading: "notThisShape",
        correction: null,
        correctionText: null,
        offersCorrection: false,
        repairsFirst: false,
        repairs: [],
      };
    },
    strength: async () => ({ weak: false }),
  })) as never;
  new MhfeRekeyTab({ jobs: gate, writeClipboard: async () => undefined } as never, engine);
  const fill = (): void => {
    element("#mhfe-rekey-words").value = "12";
    element("#mhfe-rekey-container").value = "synthetic old container";
    element("#mhfe-rekey-password").value = "synthetic old password";
    element("#mhfe-rekey-new-password").value = "synthetic new password";
    element("#mhfe-rekey-new-password-confirm").value = "synthetic new password";
  };
  const reference = (kind: "fingerprint" | "owner"): void => {
    element("#mhfe-rekey-reference-kind").value = kind;
    element("#mhfe-rekey-fingerprint").value = "73c5da0a";
  };
  const answer = (hasPassphrase: boolean | undefined): void => {
    element("#mhfe-rekey-wallet-passphrase-answer").value =
      hasPassphrase === undefined ? "" : hasPassphrase ? "yes" : "no";
  };
  const start = async (): Promise<void> => {
    element("#mhfe-rekey").click();
    await settle();
  };
  return {
    element,
    gate,
    requests,
    reviews: () => reviews,
    fill,
    reference,
    answer,
    start,
    status: () => element("#mhfe-rekey-status").textContent,
    owner: element("#mhfe-rekey-owner"),
    cancel: () => element("#mhfe-rekey-stop").onclick?.(),
  };
}

describe("an MHFE password change is told about the wallet's BIP39 passphrase (AUD-022-API004)", () => {
  it("says to keep the old container and passes the old and the new settings", async () => {
    const tab = setup("builtInCheck");
    tab.fill();
    tab.answer(false);
    tab.element("#mhfe-rekey-pim").value = "3";
    tab.element("#mhfe-rekey-pim-choice").value = "other";
    tab.element("#mhfe-rekey-new-pim").value = "7";
    tab.element("#mhfe-rekey-new-pim-choice").value = "other";
    await tab.start();
    expect(tab.element("#mhfe-rekey-keep-old").textContent).toBe(KEEP_FOR_OTHER_WALLETS);
    expect(tab.requests[0]).toMatchObject({ pim: 3, newPim: 7 });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  for (const hasPassphrase of [true, false])
    it(`passes the answer "${hasPassphrase ? "yes" : "no"}" with the built-in check`, async () => {
      const tab = setup("builtInCheck");
      tab.fill();
      tab.answer(hasPassphrase);
      await tab.start();
      expect(tab.requests).toHaveLength(1);
      expect(tab.requests[0]).toMatchObject({
        confirmation: { builtInCheck: true },
        walletHasPassphrase: hasPassphrase,
      });
      expect(tab.requests[0]).not.toHaveProperty("passphrase");
    });

  it("compares a fingerprint with the passphrase of a wallet that has one", async () => {
    const tab = setup("walletOrOwner");
    tab.fill();
    tab.reference("fingerprint");
    tab.answer(true);
    tab.element("#mhfe-rekey-passphrase").value = "TREZOR";
    await tab.start();
    expect(tab.requests[0]).toMatchObject({
      confirmation: { fingerprint: "73c5da0a" },
      passphrase: "TREZOR",
      walletHasPassphrase: true,
    });
  });

  it("sends no passphrase for a wallet without one, whatever the hidden field holds", async () => {
    const tab = setup("walletOrOwner");
    tab.fill();
    tab.reference("fingerprint");
    tab.answer(false);
    tab.element("#mhfe-rekey-passphrase").value = "stale text";
    await tab.start();
    expect(tab.requests[0]).toMatchObject({ walletHasPassphrase: false });
    expect(tab.requests[0]).not.toHaveProperty("passphrase");
  });

  it("refuses before any work when the question is not answered, or the passphrase is missing", async () => {
    const unanswered = setup("builtInCheck");
    unanswered.fill();
    await unanswered.start();
    expect(unanswered.requests).toHaveLength(0);
    expect(unanswered.status()).toContain("has a BIP39 passphrase");

    vi.unstubAllGlobals();
    const empty = setup("walletOrOwner");
    empty.fill();
    empty.reference("fingerprint");
    empty.answer(true);
    await empty.start();
    expect(empty.requests).toHaveLength(0);
    expect(empty.status()).toContain("Type the wallet's BIP39 passphrase");
  });
});

describe("a password change whose length several readings pass (AMBIGUOUS_LENGTH)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("says the library's message and asks for an address, the fingerprint or the owner", async () => {
    const tab = setup("builtInCheck", async () => {
      throw new MhfeError(
        "AMBIGUOUS_LENGTH",
        "The built-in check passes for 12 and 21 words by accident: state the word count of the original seed phrase, which encryption asked to keep",
      );
    });
    tab.fill();
    tab.answer(false);
    await tab.start();
    expect(tab.status()).toBe(
      "The built-in check passes for 12 and 21 words by accident: state the word count of the original seed phrase, which encryption asked to keep.",
    );
    // The built-in check alone no longer confirms: the confirmation choice opens (mhfe 0.6.0).
    expect(tab.element("#mhfe-rekey-reference").hidden).toBe(false);
    expect(tab.element("#mhfe-rekey-builtin-note").hidden).toBe(true);
  });
});

describe("the owner's phrase question closes on every way out (AUD-022-API007)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** A rekey that shows the owner the phrase and waits, until Cancel or `fail`. */
  function asksOwner(fail?: Promise<never>) {
    return (request: RekeyRequest, cancelled: Promise<unknown>) => {
      void request.confirmation.owner?.({ phrase: "synthetic recovered phrase" });
      return Promise.race([cancelled, ...(fail === undefined ? [] : [fail])]);
    };
  }

  it("empties the phrase and releases the job after Cancel", async () => {
    const tab = setup("walletOrOwner", asksOwner());
    tab.fill();
    tab.reference("owner");
    tab.answer(false);
    await tab.start();
    expect(tab.owner.children.length).toBeGreaterThan(0);
    expect(tab.gate.runningJob).toBe("MHFE password change");
    tab.cancel();
    await settle();
    expect(tab.owner.children).toHaveLength(0);
    expect(tab.gate.runningJob).toBeNull();
  });

  it("empties the phrase and releases the job after a failure", async () => {
    let fail!: (cause: unknown) => void;
    const failure = new Promise<never>((_, reject) => (fail = reject));
    const tab = setup("walletOrOwner", asksOwner(failure));
    tab.fill();
    tab.reference("owner");
    tab.answer(false);
    await tab.start();
    expect(tab.owner.children.length).toBeGreaterThan(0);
    fail(new MhfeError("VERIFICATION_FAILED", "Synthetic failure"));
    await settle();
    expect(tab.owner.children).toHaveLength(0);
    expect(tab.gate.runningJob).toBeNull();
  });
});

describe("the warning about the wallets of other passwords (mhfe 0.6.0's wording)", () => {
  it("keeps the old container and gives no advice to destroy it", () => {
    expect(KEEP_FOR_OTHER_WALLETS).toBe(
      "Wallets that other passwords open on the old container do not move to the new one: keep the old container, its passwords and its settings until you have moved their funds.",
    );
    expect(KEEP_FOR_OTHER_WALLETS).not.toMatch(/destroy|delete/u);
  });
});

type ConfirmAgain = (refusal: {
  error: MhfeError;
  ownerLengths: number[];
}) => Promise<Record<string, unknown> | null>;

/** A rekey that asks to confirm again once, keeps the answer and seals unless it is null. */
function confirmsAgain(error: MhfeError, ownerLengths: number[], answers: unknown[]) {
  return async (request: RekeyRequest) => {
    const answer = await (request.onConfirmAgain as ConfirmAgain)({ error, ownerLengths });
    answers.push(answer);
    if (answer === null) throw error;
    return SEALED;
  };
}

/** Presses the button below `host` that reads `text`. */
const clickButton = (host: FakeElement, text: string): void => elementByText(host, text).click();

describe("a password change confirmed again on the same recovery (mhfe 0.6.0 onConfirmAgain)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks for an address or the fingerprint after LENGTH_DIFFERS, without the owner", async () => {
    const answers: unknown[] = [];
    const refusal = new MhfeError("LENGTH_DIFFERS", "The built-in check finds 12 words");
    const tab = setup("builtInCheck", confirmsAgain(refusal, [], answers));
    tab.fill();
    tab.answer(false);
    await tab.start();
    expect(tab.status()).toMatch(
      /finds 12 words.*receiving address or the master key fingerprint/u,
    );
    expect(tab.element("#mhfe-rekey-reference").hidden).toBe(false);
    // The choice is a question of the running job: answering it does not drop the job.
    expect(tab.element("#mhfe-rekey-reference").dataset.jobQuestion).toBe("");
    tab.reference("fingerprint");
    clickButton(tab.owner, "Confirm");
    await settle();
    expect(answers).toEqual([{ fingerprint: "73c5da0a" }]);
    expect(tab.requests).toHaveLength(1);
    expect(tab.element("#mhfe-rekey-reference").dataset.jobQuestion).toBeUndefined();
  });

  it("keeps the question open for a passphrase longer than MHFE takes, and sends the longest", async () => {
    const answers: unknown[] = [];
    const refusal = new MhfeError("LENGTH_DIFFERS", "The built-in check finds 12 words");
    const tab = setup("builtInCheck", confirmsAgain(refusal, [], answers));
    tab.fill();
    // The wallet has a passphrase: the answer compares the fingerprint with it.
    tab.answer(true);
    await tab.start();
    tab.reference("fingerprint");
    // é is two bytes of UTF-8: 4,097 of them make 8,194 bytes, which MHFE would refuse inside its
    // callback (SECRET_TOO_LONG), ending the change and discarding what it recovered.
    tab.element("#mhfe-rekey-passphrase").value = "é".repeat(4097);
    clickButton(tab.owner, "Confirm");
    await settle();
    expect(answers).toEqual([]);
    expect(tab.status()).toBe("The BIP39 passphrase is longer than 8,192 bytes: shorten it.");
    expect(tab.element("#mhfe-rekey-reference").dataset.jobQuestion).toBe("");
    // Refused, it stays in its field, to be shortened.
    expect(tab.element("#mhfe-rekey-passphrase").value).toBe("é".repeat(4097));
    const longest = "é".repeat(4096);
    tab.element("#mhfe-rekey-passphrase").value = longest;
    clickButton(tab.owner, "Confirm");
    await settle();
    expect(answers).toEqual([{ fingerprint: "73c5da0a", passphrase: longest }]);
    expect(tab.element("#mhfe-rekey-reference").dataset.jobQuestion).toBeUndefined();
  });

  it("lets the owner pick one of several lengths after AMBIGUOUS_LENGTH", async () => {
    const answers: unknown[] = [];
    const refusal = new MhfeError("AMBIGUOUS_LENGTH", "Several lengths pass by accident");
    const tab = setup("builtInCheck", confirmsAgain(refusal, [12, 21], answers));
    tab.fill();
    tab.answer(false);
    await tab.start();
    tab.reference("owner");
    // Nothing is preselected: Confirm without a word count is refused on the page.
    clickButton(tab.owner, "Confirm");
    await settle();
    expect(tab.status()).toMatch(/Choose the word count/u);
    const words = findElement(tab.owner, (node) => node.id === "mhfe-rekey-again-words");
    if (words === undefined) throw new Error("No word count is asked.");
    words.value = "21";
    clickButton(tab.owner, "Confirm");
    await settle();
    expect(answers).toHaveLength(1);
    expect(answers[0]).toMatchObject({ words: 21 });
    expect(typeof (answers[0] as { owner: unknown }).owner).toBe("function");
  });

  it("ends with the original refusal when the person stops", async () => {
    const answers: unknown[] = [];
    const refusal = new MhfeError("LENGTH_DIFFERS", "The built-in check finds 12 words");
    const tab = setup("builtInCheck", confirmsAgain(refusal, [], answers));
    tab.fill();
    tab.answer(false);
    await tab.start();
    clickButton(tab.owner, "Stop");
    await settle();
    expect(answers).toEqual([null]);
    expect(tab.status()).toMatch(/finds 12 words/u);
    expect(tab.owner.childElementCount).toBe(0);
  });
});

it("changes the password to one Generate made, once its copy is typed back exactly", async () => {
  const tab = setup("builtInCheck");
  tab.fill();
  tab.answer(false);
  const kind = tab.element("#mhfe-rekey-new-password-kind");
  kind.value = "words";
  kind.dispatchEvent(new Event("change"));
  // A made kind empties the typed fields and needs no repetition.
  expect(tab.element("#mhfe-rekey-new-password").value).toBe("");
  expect(tab.element("#mhfe-rekey-new-password").readOnly).toBe(true);
  expect(tab.element("#mhfe-rekey-new-password-confirm").value).toBe("");
  await tab.start();
  expect(tab.requests).toHaveLength(0);
  expect(tab.status()).toBe("Press Generate to make the password first.");
  tab.element("#mhfe-rekey-new-generate").click();
  await settle();
  expect(tab.element("#mhfe-rekey-new-password").value).toBe("public made password five words");
  expect(tab.element("#mhfe-rekey-new-made-summary").hidden).toBe(false);
  // The copy typed back from the written one must match exactly.
  tab.element("#mhfe-rekey-new-password-confirm").value = "public made password five word";
  await tab.start();
  expect(tab.requests).toHaveLength(0);
  expect(tab.status()).toBe(
    "That is not the password generated: correct your copy from what you wrote down.",
  );
  tab.element("#mhfe-rekey-new-password-confirm").value = "public made password five words";
  await tab.start();
  expect(tab.requests).toHaveLength(1);
  expect(tab.requests[0]).toMatchObject({
    newPassword: "public made password five words",
    newPasswordRepeat: "public made password five words",
  });
});

describe("a password change says when its recovered phrase passes the wallet check", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // The package's walletCheck of the recovered reading: true or false for 24 words, null for other
  // lengths. As mhfe rekey records it, only a pass is said, and never as a confirmation.
  for (const walletCheck of [true, false, null])
    it(`shows the 16-bit check in the new container's card only when it passes (walletCheck: ${walletCheck})`, async () => {
      const tab = setup("builtInCheck", async () => ({ ...SEALED, walletCheck }));
      tab.fill();
      tab.answer(false);
      await tab.start();
      expect(tab.status()).toMatch(/^Password changed in/u);
      const shown = texts(tab.element("#mhfe-rekey-result"));
      expect(shown).toContain("Checked: the new container turns back into the recovered phrase.");
      if (walletCheck === true) {
        expect(shown).toContain("Recovered phrase");
        expect(shown).toContain(rekeyPassesWalletCheck(16));
        expect(rekeyPassesWalletCheck(16)).toMatch(/does not confirm the change/u);
      } else {
        expect(shown).not.toContain("Recovered phrase");
        expect(shown.join(" ")).not.toMatch(/16-bit/u);
      }
    });
});

describe("a second confirmation keeps the first answer about the wallet's passphrase", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  for (const hasPassphrase of [true, false])
    it(`keeps the first answer about the passphrase, so that the fields open in the question (${hasPassphrase ? "yes" : "no"})`, async () => {
      const answers: unknown[] = [];
      const refusal = new MhfeError("LENGTH_DIFFERS", "The built-in check finds 12 words");
      const tab = setup("builtInCheck", confirmsAgain(refusal, [], answers));
      tab.fill();
      tab.answer(hasPassphrase);
      await tab.start();
      // The question says the built-in check alone does not confirm; the note must not say it does.
      expect(tab.element("#mhfe-rekey-builtin-note").hidden).toBe(true);
      // Answering the question again would be an edit outside the running job's question.
      expect(tab.element("#mhfe-rekey-wallet-passphrase-answer").value).toBe(
        hasPassphrase ? "yes" : "no",
      );
      tab.reference("fingerprint");
      tab.element("#mhfe-rekey-reference-kind").dispatchEvent(new Event("change"));
      // The 12 words have a built-in check, which alone does not confirm this recovery: the
      // choice stays shown once a kind is chosen.
      expect(tab.element("#mhfe-rekey-reference").hidden).toBe(false);
      expect(tab.element("#mhfe-rekey-reference-fields").hidden).toBe(false);
      expect(tab.element("#mhfe-rekey-fingerprint-field").hidden).toBe(false);
      expect(tab.element("#mhfe-rekey-passphrase-field").hidden).toBe(!hasPassphrase);
      if (hasPassphrase) tab.element("#mhfe-rekey-passphrase").value = "TREZOR";
      clickButton(tab.owner, "Confirm");
      await settle();
      expect(answers).toEqual([
        hasPassphrase
          ? { fingerprint: "73c5da0a", passphrase: "TREZOR" }
          : { fingerprint: "73c5da0a" },
      ]);
      // Accepted, the passphrase leaves its field.
      expect(tab.element("#mhfe-rekey-passphrase").value).toBe("");
    });
});
