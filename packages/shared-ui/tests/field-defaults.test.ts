import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { restoreFieldDefaults } from "../src/field-defaults.js";

/** A field that records the events it sends, with whether each bubbles. */
class SyntheticField extends EventTarget {
  readonly sent: string[] = [];
  override dispatchEvent(event: Event): boolean {
    this.sent.push(`${event.type}${event.bubbles ? "" : " (not bubbling)"}`);
    return super.dispatchEvent(event);
  }
}

class SyntheticInput extends SyntheticField {
  value: string;
  checked: boolean;
  name = "";
  /** A number field's text it could not read reads as the empty value, with badInput set. */
  readonly validity = { badInput: false };
  constructor(
    readonly type: string,
    readonly defaultValue = "",
    readonly defaultChecked = false,
  ) {
    super();
    this.value = defaultValue;
    this.checked = defaultChecked;
  }
}

class SyntheticTextArea extends SyntheticField {
  value: string;
  readonly validity = { badInput: false };
  constructor(readonly defaultValue = "") {
    super();
    this.value = defaultValue;
  }
}

class SyntheticSelect extends SyntheticField {
  readonly options: { selected: boolean; readonly defaultSelected: boolean; disabled: boolean }[];
  constructor(
    marks: readonly boolean[],
    readonly multiple = false,
  ) {
    super();
    this.options = marks.map((defaultSelected) => ({
      selected: false,
      defaultSelected,
      disabled: false,
    }));
  }
  get selected(): number[] {
    return this.options.flatMap((option, index) => (option.selected ? [index] : []));
  }
}

function restore(...fields: SyntheticField[]): void {
  // The root's own lookup; restoreFieldDefaults reads nothing else of it.
  restoreFieldDefaults({ querySelectorAll: () => fields } as unknown as ParentNode);
}

const EDIT = ["input", "change"];

beforeEach(() => {
  vi.stubGlobal("HTMLSelectElement", SyntheticSelect);
  vi.stubGlobal("HTMLTextAreaElement", SyntheticTextArea);
});
afterEach(() => vi.unstubAllGlobals());

describe("a tab's fields after Clear", () => {
  it("go back to the text their markup gives, each with the events of an edit", () => {
    const typed = new SyntheticTextArea();
    typed.value = "abandon abandon abandon";
    const count = new SyntheticInput("number", "20");
    count.value = "3";
    const password = new SyntheticInput("password");
    password.value = "synthetic password";
    restore(typed, count, password);
    expect([typed.value, count.value, password.value]).toEqual(["", "20", ""]);
    for (const field of [typed, count, password]) expect(field.sent).toEqual(EDIT);
  });

  it("send nothing where a field already holds its default", () => {
    const untouched = new SyntheticTextArea("markup text");
    const box = new SyntheticInput("checkbox", "", true);
    restore(untouched, box);
    expect(untouched.sent).toEqual([]);
    expect(box.sent).toEqual([]);
  });

  it("empty a number field that holds text it could not read", () => {
    const limit = new SyntheticInput("number");
    // What the browser shows for "1e" in a number field: an empty value and a bad input.
    limit.validity.badInput = true;
    restore(limit);
    expect(limit.value).toBe("");
    expect(limit.sent).toEqual(EDIT);
  });

  it("tick boxes as the markup does, and announce only the radio button that goes on", () => {
    const box = new SyntheticInput("checkbox");
    box.checked = true;
    const markedRadio = new SyntheticInput("radio", "", true);
    markedRadio.checked = false;
    const chosenRadio = new SyntheticInput("radio");
    chosenRadio.checked = true;
    restore(box, chosenRadio, markedRadio);
    expect([box.checked, markedRadio.checked, chosenRadio.checked]).toEqual([false, true, false]);
    expect(box.sent).toEqual(EDIT);
    expect(markedRadio.sent).toEqual(EDIT);
    expect(chosenRadio.sent).toEqual([]);
  });

  it("select the option the markup marks, else a single list's first one not disabled", () => {
    const marked = new SyntheticSelect([false, true, false]);
    marked.options[2]!.selected = true;
    const unmarked = new SyntheticSelect([false, false]);
    unmarked.options[1]!.selected = true;
    const several = new SyntheticSelect([true, false, true], true);
    several.options[1]!.selected = true;
    const fresh = new SyntheticSelect([false, false]);
    fresh.options[0]!.selected = true;
    const narrowed = new SyntheticSelect([false, false, false]);
    narrowed.options[0]!.disabled = true;
    narrowed.options[2]!.selected = true;
    restore(marked, unmarked, several, fresh, narrowed);
    expect([marked.selected, unmarked.selected, several.selected, narrowed.selected]).toEqual([
      [1],
      [0],
      [0, 2],
      [1],
    ]);
    for (const list of [marked, unmarked, several, narrowed]) expect(list.sent).toEqual(EDIT);
    expect(fresh.sent).toEqual([]);
  });

  it("announce a group of radio buttons left with none on, once, through one that went off", () => {
    const first = Object.assign(new SyntheticInput("radio"), { name: "protect" });
    const second = Object.assign(new SyntheticInput("radio"), { name: "protect" });
    const other = Object.assign(new SyntheticInput("radio"), { name: "other" });
    first.checked = true;
    second.checked = true;
    other.checked = true;
    restore(first, second, other);
    expect([first.checked, second.checked, other.checked]).toEqual([false, false, false]);
    expect(first.sent).toEqual(EDIT);
    expect(second.sent).toEqual([]);
    expect(other.sent).toEqual(EDIT);
  });

  it("empty a file chooser that held a file, announced, and leave buttons and hidden values alone", () => {
    const chooser = new SyntheticInput("file");
    chooser.value = "C:\\fakepath\\public-fixture.png";
    const empty = new SyntheticInput("file");
    const hidden = new SyntheticInput("hidden", "markup");
    hidden.value = "kept";
    const button = new SyntheticInput("button", "Label");
    button.value = "Changed label";
    restore(chooser, empty, hidden, button);
    expect([chooser.value, hidden.value, button.value]).toEqual(["", "kept", "Changed label"]);
    expect(chooser.sent).toEqual(EDIT);
    for (const field of [empty, hidden, button]) expect(field.sent).toEqual([]);
  });
});
