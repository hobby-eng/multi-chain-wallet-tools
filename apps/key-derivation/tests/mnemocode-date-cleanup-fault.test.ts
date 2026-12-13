// Actual share controllers and import revisions; passive shared worker/crypto ports do not run.
import { expect, it, vi } from "vitest";
import { FieldImportRevision } from "@ckd/ui/field-import-revision.js";
import { REPAIR, RESTORE, page, trace } from "./mnemocode-share-repair-fixture.js";

it.each(["restore", "repair"])(
  "revokes a pending %s dates import when cleanup refuses a mode transition",
  (operation) => {
    const prefix = operation === "restore" ? RESTORE : REPAIR;
    const root = page.require(
      operation === "restore" ? `${RESTORE}-panel` : "mnemocode-forgotten-share",
    );
    if (operation === "repair") trace.walletChoice = "fingerprint";
    // Restore asks the Seedshift question in a select; the repair of forgotten shares in radios.
    const choose = (mode: "direct" | "seedshift"): void => {
      if (operation === "restore") {
        const select = page.require(`${prefix}-mode`);
        select.value = mode;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        return;
      }
      const radio = page.require(`${prefix}-mode-${mode}`);
      for (const other of ["direct", "seedshift"])
        page.require(`${prefix}-mode-${other}`).checked = other === mode;
      radio.dispatchEvent(new Event("change", { bubbles: true }));
    };
    if (operation === "repair")
      for (const value of ["direct", "seedshift"]) {
        const radio = page.add(`${prefix}-mode-${value}`, "input", root);
        radio.type = "radio";
        radio.name = `${prefix}-mode`;
        radio.value = value;
      }
    choose("seedshift");
    const field = page.require(`${prefix}-dates`);
    Object.defineProperty(field, "isConnected", { get: () => page.body.contains(field) });
    field.value = "23-09-2026";
    const native = document.querySelector<HTMLTextAreaElement>(`#${prefix}-dates`);
    if (native === null) throw new Error("The native dates field is missing.");
    const imports = new FieldImportRevision(document, native);
    using capture = imports.capture();
    expect(capture.current()).toBe(true);
    vi.spyOn(page.require(`${prefix}-result`), "replaceChildren").mockImplementationOnce(() => {
      throw new Error("Synthetic private native cleanup detail");
    });
    choose("direct");
    choose("seedshift");
    expect(capture.current()).toBe(false);
  },
);
