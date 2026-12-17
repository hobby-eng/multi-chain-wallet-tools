// A concealed field holds dots only, and the page keeps the text each edit writes (AUD-036-SEC001).
import { describe, expect, it } from "vitest";
import { OwnedConcealedText, REFUSED_COMPOSITION } from "../src/owned-concealed-text.js";

/** The part of a textarea the field uses: its value, its selection and its events. */
class FakeTextarea extends EventTarget {
  #value = "";
  /** The field's own value, an accessor on its class as a browser field's is. */
  get value(): string {
    return this.#value;
  }
  set value(text: string) {
    this.#value = text;
  }
  /** What the field itself holds, beneath an adopted field's `value`. */
  get shown(): string {
    return this.#value;
  }
  selectionStart = 0;
  selectionEnd = 0;
  setSelectionRange(start: number, end: number): void {
    this.selectionStart = start;
    this.selectionEnd = end;
  }
  /** Replaces [from, to) by `text`, leaves the caret after it and fires input, as typing does. */
  edit(from: number, to: number, text: string, composing = false): void {
    this.setSelectionRange(from, to);
    this.dispatchEvent(new Event("beforeinput"));
    this.#value = this.#value.slice(0, from) + text + this.#value.slice(to);
    this.setSelectionRange(from + text.length, from + text.length);
    const event = new Event("input") as Event & { isComposing: boolean };
    event.isComposing = composing;
    this.dispatchEvent(event);
  }
}

const setup = () => {
  const field = new FakeTextarea();
  const owned = new OwnedConcealedText(field as unknown as HTMLTextAreaElement);
  return { field, owned };
};

describe("OwnedConcealedText", () => {
  it("keeps the typed text and shows dots, line breaks kept", () => {
    const { field, owned } = setup();
    field.edit(0, 0, "KEY1\nKEY2");
    expect(field.value).toBe("••••\n••••");
    expect(owned.value).toBe("KEY1\nKEY2");
  });

  it("places an edit at the caret, even among equal dots", () => {
    const { field, owned } = setup();
    field.edit(0, 0, "abc");
    field.edit(1, 2, "");
    expect(owned.value).toBe("ac");
    field.edit(1, 1, "XY");
    expect(owned.value).toBe("aXYc");
    field.edit(0, 4, "new");
    expect(owned.value).toBe("new");
    expect(field.value).toBe("•••");
  });

  it("replaces a selection where it starts, even with text that begins with a dot", () => {
    const { field, owned } = setup();
    field.edit(0, 0, "abc");
    field.edit(0, 2, "•");
    expect(owned.value).toBe("•c");
    field.edit(0, 2, "•x•");
    expect(owned.value).toBe("•x•");
  });

  it("shows the text, dots it again and keeps edits made while shown", () => {
    const { field, owned } = setup();
    field.edit(0, 0, "abc");
    owned.concealed = false;
    expect(field.value).toBe("abc");
    field.edit(3, 3, "d");
    expect(owned.value).toBe("abcd");
    owned.concealed = true;
    expect(field.value).toBe("••••");
    expect(owned.value).toBe("abcd");
  });

  it("keeps an input method's text out of a concealed field and says so (AUD-037-SEC002)", () => {
    const { field, owned } = setup();
    field.edit(0, 0, "ab");
    const refused: Event[] = [];
    field.addEventListener(REFUSED_COMPOSITION, (event) => refused.push(event));
    field.setSelectionRange(1, 2);
    field.dispatchEvent(new Event("compositionstart"));
    field.edit(1, 2, "synthetic-IME-key", true);
    // No plaintext stays in the field after the input event, and the selection comes back.
    expect(field.shown).toBe("••");
    expect([field.selectionStart, field.selectionEnd]).toEqual([1, 2]);
    expect(owned.value).toBe("ab");
    field.edit(1, 2, "synthetic-IME-key-2", true);
    field.dispatchEvent(new Event("compositionend"));
    expect(field.shown).toBe("••");
    expect(owned.value).toBe("ab");
    expect(refused.length).toBeGreaterThan(0);
    expect(refused.every((event) => event.bubbles)).toBe(true);
    // Typing goes on as before once the composition ended.
    field.edit(2, 2, "c");
    expect(field.shown).toBe("•••");
    expect(owned.value).toBe("abc");
  });

  it("takes a composition committed at once, as Firefox writes a tool's text", () => {
    const { field, owned } = setup();
    field.edit(0, 0, "ab");
    field.dispatchEvent(new Event("compositionstart"));
    // Firefox: the text is in the field when compositionend comes, and the input after it composes
    // no more; no step of the composition was left in the field.
    field.setSelectionRange(2, 2);
    field.value = `${field.shown}cd`;
    field.setSelectionRange(4, 4);
    field.dispatchEvent(new Event("compositionend"));
    expect(field.shown).toBe("••••");
    expect(owned.value).toBe("abcd");
    const after = new Event("input") as Event & { isComposing: boolean };
    after.isComposing = false;
    field.dispatchEvent(after);
    expect(owned.value).toBe("abcd");
  });

  it("lets an input method write into a shown field", () => {
    const { field, owned } = setup();
    owned.concealed = false;
    field.dispatchEvent(new Event("compositionstart"));
    field.edit(0, 0, "か", true);
    field.dispatchEvent(new Event("compositionend"));
    expect(field.shown).toBe("か");
    expect(owned.value).toBe("か");
  });

  it("takes what a dead key composes into a password field when it ends (review R4-SEC-02)", () => {
    const field = Object.assign(new FakeTextarea(), { type: "password" });
    const owned = new OwnedConcealedText(field as unknown as HTMLInputElement);
    field.edit(0, 0, "ab");
    field.dispatchEvent(new Event("compositionstart"));
    field.edit(2, 2, "´", true);
    // The browser masks a password field itself; the accent waits there while it composes.
    field.edit(2, 3, "é", true);
    expect(owned.value).toBe("ab");
    field.dispatchEvent(new Event("compositionend"));
    expect(field.shown).toBe("•••");
    expect(owned.value).toBe("abé");
  });

  it("ends a composition whose compositionend never came (review R4-SEC-03)", () => {
    const { field, owned } = setup();
    field.edit(0, 0, "ab");
    field.dispatchEvent(new Event("compositionstart"));
    field.edit(2, 2, "x", true);
    expect(field.shown).toBe("••");
    // The next ordinary input is taken again, without a compositionend.
    field.edit(2, 2, "c");
    expect(field.shown).toBe("•••");
    expect(owned.value).toBe("abc");
  });

  it("refuses an undo, a redo or a yank while concealed only (review R4-SEC-01)", () => {
    const { field, owned } = setup();
    field.edit(0, 0, "abcd");
    const replay = (inputType: string) => {
      const event = Object.assign(new Event("beforeinput", { cancelable: true }), { inputType });
      field.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(["historyUndo", "historyRedo", "insertFromYank"].map(replay)).toEqual([
      true,
      true,
      true,
    ]);
    expect(replay("insertText")).toBe(false);
    owned.concealed = false;
    expect(replay("historyUndo")).toBe(false);
  });

  it("drops line breaks from a value set to a concealed input, as an input does (review R4-SEC-04)", () => {
    const field = Object.assign(new FakeTextarea(), { tagName: "INPUT", type: "password" });
    const owned = new OwnedConcealedText(field as unknown as HTMLInputElement);
    owned.value = "a\r\nb\n";
    expect(owned.value).toBe("ab");
    expect(field.shown).toBe("••");
    // A textarea keeps them.
    const { owned: area } = setup();
    area.value = "a\nb";
    expect(area.value).toBe("a\nb");
  });

  it("refuses a second owner of one field", () => {
    const { field } = setup();
    expect(() => new OwnedConcealedText(field as unknown as HTMLTextAreaElement)).toThrow(
      "owner already",
    );
  });

  it("refuses copy, cut and drag while concealed only", () => {
    const { field, owned } = setup();
    const refused = (type: string) => {
      const event = new Event(type, { cancelable: true });
      field.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(["copy", "cut", "dragstart"].map(refused)).toEqual([true, true, true]);
    owned.concealed = false;
    expect(["copy", "cut", "dragstart"].map(refused)).toEqual([false, false, false]);
  });

  it("empties the field and the text on clear", () => {
    const { field, owned } = setup();
    field.edit(0, 0, "abc");
    owned.clear();
    expect([field.value, owned.value]).toEqual(["", ""]);
  });

  it("gives an adopted field's value to the page's code, the field holding dots", () => {
    const field = new FakeTextarea();
    field.value = "typed before";
    const owner = OwnedConcealedText.adopt(field as unknown as HTMLTextAreaElement, true);
    expect(field.shown).toBe("•".repeat("typed before".length));
    expect(field.value).toBe("typed before");
    field.value = "new\nsecret";
    expect([field.value, field.shown]).toEqual(["new\nsecret", "•••\n••••••"]);
    field.edit(3, 3, "X");
    expect(field.value).toBe("newX\nsecret");
    owner!.concealed = false;
    expect(field.shown).toBe("newX\nsecret");
    expect(OwnedConcealedText.adopt(field as unknown as HTMLTextAreaElement, true)).toBe(owner);
  });

  it("adopts no object whose class defines no value accessor", () => {
    const plain = Object.assign(new EventTarget(), {
      value: "x",
      selectionStart: 0,
      selectionEnd: 0,
    });
    expect(OwnedConcealedText.adopt(plain as unknown as HTMLTextAreaElement, true)).toBeUndefined();
    expect(plain.value).toBe("x");
  });
});
