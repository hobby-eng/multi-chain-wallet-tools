import { describe, expect, it } from "vitest";
import { SecretToggle } from "../src/secret-toggle.js";

/** A fake Show/Hide button: the text and attributes a toggle writes, and nothing else. */
class FakeButton {
  readonly attributes = new Map<string, string>();
  textContent = "";

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  get state(): { text: string; pressed?: string; name?: string } {
    const pressed = this.attributes.get("aria-pressed");
    const name = this.attributes.get("aria-label");
    return {
      text: this.textContent,
      ...(pressed === undefined ? {} : { pressed }),
      ...(name === undefined ? {} : { name }),
    };
  }
}

function asButton(button: FakeButton): HTMLElement {
  return button as unknown as HTMLElement;
}

describe("a Show/Hide button", () => {
  it("names its subject in its text when it stands on its own", () => {
    const button = new FakeButton();
    SecretToggle.present(asButton(button), false, { subject: "private keys" });
    expect(button.state).toEqual({ text: "Show private keys", pressed: "false" });
    SecretToggle.present(asButton(button), true, { subject: "private keys" });
    expect(button.state).toEqual({ text: "Hide private keys", pressed: "true" });
  });

  it("says only Show or Hide beside a label and gives screen readers the whole action", () => {
    const button = new FakeButton();
    const wording = { subject: "recovery phrase", short: true };
    SecretToggle.present(asButton(button), false, wording);
    expect(button.state).toEqual({ text: "Show", pressed: "false", name: "Show recovery phrase" });
    SecretToggle.present(asButton(button), true, wording);
    expect(button.state).toEqual({ text: "Hide", pressed: "true", name: "Hide recovery phrase" });
  });

  it("drops an accessible name that its text no longer matches", () => {
    const button = new FakeButton();
    button.setAttribute("aria-label", "Show recovery phrase");
    SecretToggle.present(asButton(button), true, { subject: "words" });
    expect(button.state).toEqual({ text: "Hide words", pressed: "true" });
  });
});

describe("a secret behind a Show/Hide button", () => {
  function fixture() {
    const button = new FakeButton();
    const applied: boolean[] = [];
    /** What the button announced while the secret changed. */
    const pressedMeanwhile: (string | undefined)[] = [];
    const toggle = new SecretToggle(asButton(button), { subject: "input" }, (revealed) => {
      applied.push(revealed);
      pressedMeanwhile.push(button.attributes.get("aria-pressed"));
    });
    return { button, applied, pressedMeanwhile, toggle };
  }

  it("changes the secret before the button announces it", () => {
    const { pressedMeanwhile, toggle } = fixture();
    toggle.toggle();
    toggle.toggle();
    expect(pressedMeanwhile).toEqual([undefined, "false", "true"]);
  });

  it("starts concealed, with the button offering Show", () => {
    const { button, applied, toggle } = fixture();
    expect(toggle.revealed).toBe(false);
    expect(applied).toEqual([false]);
    expect(button.state).toEqual({ text: "Show input", pressed: "false" });
  });

  it("is shown by a press and concealed by the next", () => {
    const { button, applied, toggle } = fixture();
    toggle.toggle();
    expect(toggle.revealed).toBe(true);
    expect(button.state).toEqual({ text: "Hide input", pressed: "true" });
    toggle.toggle();
    expect(toggle.revealed).toBe(false);
    expect(button.state).toEqual({ text: "Show input", pressed: "false" });
    expect(applied).toEqual([false, true, false]);
  });

  it("is concealed again by Clear even while shown", () => {
    const { button, applied, toggle } = fixture();
    toggle.set(true);
    toggle.conceal();
    expect(toggle.revealed).toBe(false);
    expect(button.state).toEqual({ text: "Show input", pressed: "false" });
    expect(applied).toEqual([false, true, false]);
  });
});
