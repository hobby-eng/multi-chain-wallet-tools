import { expect, it } from "vitest";
import { DeriverViewFixture } from "@ckd/test-support/deriver-view.js";

/**
 * A click on `button` as the browser counts it: `detail` is its place in a multiple click, and 0
 * for a keyboard's or a form's implicit submission. Whether the click was cancelled, which keeps
 * a submit button from submitting its form.
 */
function cancelled(button: EventTarget, detail: number): boolean {
  const event = new CustomEvent("click", { cancelable: true, detail });
  button.dispatchEvent(event);
  return event.defaultPrevented;
}

it("lets the later clicks of a double or triple click on Derive submit nothing, so they confirm no large request (R68 L-1)", () => {
  const { view } = new DeriverViewFixture();
  expect([0, 1, 2, 3].map((detail) => cancelled(view.deriveButton, detail))).toEqual([
    false,
    false,
    true,
    true,
  ]);
});
