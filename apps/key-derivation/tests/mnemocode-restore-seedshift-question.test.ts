// The Seedshift question of Restore, with the shared passive worker fixture: no SSKR runs here.
import { expect, it } from "vitest";
import {
  RESTORE,
  handoff,
  page,
  restored,
  startShareOperation,
  trace,
} from "./mnemocode-share-repair-fixture.js";
import { edit, settlePromises } from "./fake-recovery-page.js";

const SHARES = "public synthetic share one\npublic synthetic share two";

function answer(mode: string): void {
  const question = page.require(`${RESTORE}-mode`);
  question.value = mode;
  question.dispatchEvent(new Event("change", { bubbles: true }));
}

it("starts no restore while the Seedshift question is open (AUD-045-FUN001)", async () => {
  answer("");
  edit(page.require(`${RESTORE}-shares`), SHARES);
  await startShareOperation(RESTORE);
  expect(trace.runs).toHaveLength(0);
  expect(trace.displayMnemonic).not.toHaveBeenCalled();
  expect(handoff).not.toHaveBeenCalled();
  expect(page.require(`${RESTORE}-status`).textContent).toContain(
    "Choose above whether Seedshift was used",
  );
  expect(page.activeElement).toBe(page.require(`${RESTORE}-mode`));
});

it("restores the same shares once the question is answered", async () => {
  answer("");
  edit(page.require(`${RESTORE}-shares`), SHARES);
  await startShareOperation(RESTORE);
  answer("direct");
  await startShareOperation(RESTORE);
  expect(trace.runs).toHaveLength(1);
  expect(trace.runs[0]?.request).toMatchObject({ type: "restore", mode: "direct" });
  trace.runs[0]?.resolve(restored());
  await settlePromises();
  expect(trace.displayMnemonic).toHaveBeenCalledOnce();
  expect(page.require(`${RESTORE}-result`).text).toContain("which the shares cannot confirm");
});

it("takes the result back when the answer is withdrawn", async () => {
  edit(page.require(`${RESTORE}-shares`), SHARES);
  await startShareOperation(RESTORE);
  trace.runs[0]?.resolve(restored());
  await settlePromises();
  expect(page.require(`${RESTORE}-result`).children.length).toBeGreaterThan(0);
  answer("");
  expect(page.require(`${RESTORE}-result`).children).toHaveLength(0);
  await startShareOperation(RESTORE);
  expect(trace.runs).toHaveLength(1);
});
