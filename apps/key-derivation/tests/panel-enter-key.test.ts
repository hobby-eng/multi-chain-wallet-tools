// Enter in a field of a panel with an operation of its own starts that operation, as the panel's
// Derive does, and never the page's form (R67 M-1, AUD-040-UI003). The child wallet's Silent
// Payments panel stands inside the Child seeds block: the inner panel takes the key.
import { afterEach, expect, it, vi } from "vitest";
import { CompleteIdPage } from "@ckd/test-support/complete-id-page.js";
import { keyDown } from "./fake-recovery-page.js";
import { PanelEnterKey } from "../src/ui/panel-enter-key.js";

afterEach(() => vi.unstubAllGlobals());

it("starts the innermost panel's operation, and the outer one's from its own fields", () => {
  const page = new CompleteIdPage();
  const outer = page.add("outer-panel", "section");
  const inner = page.add("inner-panel", "section", outer);
  const outerField = page.add("outer-field", "input", outer);
  const innerField = page.add("inner-field", "input", inner);
  const innerButton = page.add("inner-button", "button", inner);
  const started: string[] = [];
  // The synthetic page's elements stand in for the page's own.
  PanelEnterKey.startsOperation(outer as unknown as HTMLElement, () => started.push("outer"));
  PanelEnterKey.startsOperation(inner as unknown as HTMLElement, () => started.push("inner"));

  expect(keyDown(innerField, "Enter").defaultPrevented).toBe(true);
  expect(started).toEqual(["inner"]);
  expect(keyDown(outerField, "Enter").defaultPrevented).toBe(true);
  expect(started).toEqual(["inner", "outer"]);
  // A button keeps its own Enter, and another key starts nothing.
  expect(keyDown(innerButton, "Enter").defaultPrevented).toBe(false);
  expect(keyDown(innerField, "Tab").defaultPrevented).toBe(false);
  expect(started).toEqual(["inner", "outer"]);
});
