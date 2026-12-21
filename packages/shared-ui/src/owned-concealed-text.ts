// A secret field whose text the page owns while it is concealed: the field itself holds one dot
// for each character (line breaks kept), so neither the accessibility tree nor a copy, a drag or a
// screen reader reads the secret (AUD-036-SEC001). Shown, the field holds the text again. A
// textarea cannot be a password field, and CSS that draws dots leaves the text in the field.
//
// Each edit, however it is made (typing, pasting, deleting, an input method, a script filling the
// field), changes one run of the dots: the page finds that run, takes the text written there, and
// dots the field again within the same input event. In a concealed text field, what an input method
// composes would stand in the field as text until it ended, so each step of it is removed as it is
// written and the field asks to be shown first (AUD-037-SEC002); taking it as it is written instead
// would end the composition at each step and keep its pieces. A composition that is committed at
// once, without a step in between, as Firefox writes a script's or a tool's text, is taken when it
// ends: its text was in the field only while its events were sent, in one task. Such a field holds a phrase, a share or a key,
// which a checksum or a validation refuses when a word is missing. A password field takes what a
// composition commits when it ends: the browser lets only a dead key or a compose sequence compose
// there and masks the field's value itself, and refusing them would drop an accented letter from a
// password and its repetition alike, which no check would see (review R4-SEC-02).
//
// While concealed, an undo, a redo or a yank would put back dots that the field showed as text of
// the secret: they are refused (review R4-SEC-01).
//
// adopt() also gives the field's `value` to the page's code: reading it gives the secret, writing
// it sets the secret, so the code that reads and fills a field needs no change.

/** The character the field shows for each concealed one. */
const DOT = "•";

/** The event a concealed field sends when it removed an input method's text (it bubbles). */
export const REFUSED_COMPOSITION = "concealed-composition-refused";

/** The edits that would write back what the field showed, dots included. */
const REPLAYED_EDITS = new Set(["historyUndo", "historyRedo", "insertFromYank"]);

/** Whether `field` is a password field, which takes a composition's text when it ends. */
function isPasswordField(field: object): boolean {
  return (field as { type?: unknown }).type === "password";
}

/** An input's line breaks, which a text or password input's own value never holds. */
const LINE_BREAKS = /[\r\n]/gu;

/** One dot for each UTF-16 unit of `text`, line breaks kept, so that offsets stay the same. */
function dotted(text: string): string {
  let result = "";
  for (let index = 0; index < text.length; index += 1) result += text[index] === "\n" ? "\n" : DOT;
  return result;
}

/** The text field kinds that may hold a typed secret. */
type SecretField = HTMLTextAreaElement | HTMLInputElement;

/** Whether `field` is a textarea, whose value keeps its line breaks. */
function isTextareaField(field: object): boolean {
  const tag = (field as { tagName?: unknown }).tagName;
  // A field without a tag name, as in a test, keeps its text as given.
  return typeof tag !== "string" || tag.toUpperCase() === "TEXTAREA";
}

/** The accessor of the field's own `value`, as its element class defines it. */
function nativeValue(field: object): PropertyDescriptor | undefined {
  for (
    let prototype = Object.getPrototypeOf(field) as object | null;
    prototype !== null;
    prototype = Object.getPrototypeOf(prototype) as object | null
  ) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
    if (descriptor?.get !== undefined && descriptor.set !== undefined) return descriptor;
  }
  return undefined;
}

/**
 * The page's hold on a concealed secret field: the field shows one dot per character, and its
 * `value` gives the page's code the secret. Edits, pastes and input methods change the secret under
 * the dots; undo and redo are refused while it is concealed.
 */
export class OwnedConcealedText {
  /** The owner of each adopted or constructed field. */
  static readonly #owners = new WeakMap<object, OwnedConcealedText>();

  readonly #field: SecretField;
  readonly #native: PropertyDescriptor | undefined;
  /** The secret while the field shows dots; null while the field holds it itself. */
  #held: string | null = null;
  /** The selection an edit replaces, as beforeinput saw it; null when it replaces none. */
  #replaced: { start: number; end: number } | null = null;
  /**
   * The selection when an input method began to compose, and whether a step of it was removed;
   * null while none composes.
   */
  #composition: { start: number; end: number; refused: boolean } | null = null;

  constructor(field: SecretField, concealed = true) {
    // Two owners would each take the other's dots for the text.
    if (OwnedConcealedText.#owners.has(field)) throw new Error("The field has an owner already.");
    this.#field = field;
    this.#native = nativeValue(field);
    OwnedConcealedText.#owners.set(field, this);
    // A selection that an edit replaces is where that edit starts, even when the text written
    // begins with a dot the field shows.
    field.addEventListener("beforeinput", (event) => {
      if (this.#held !== null && REPLAYED_EDITS.has((event as InputEvent).inputType)) {
        event.preventDefault();
        return;
      }
      const { selectionStart: start, selectionEnd: end } = field;
      this.#replaced = start !== end && start !== null && end !== null ? { start, end } : null;
    });
    // Registered before the page's own input listeners where it can be; a listener before it reads
    // `value` of an adopted field, which takes the edit first.
    field.addEventListener("input", (event) => {
      if ((event as InputEvent).isComposing) {
        if (isPasswordField(field)) return;
        if (this.#composition !== null) this.#composition.refused = true;
        this.#refuse();
        return;
      }
      // An input that no composition writes ends one whose compositionend never came (R4-SEC-03).
      this.#composition = null;
      this.#take();
    });
    field.addEventListener("compositionstart", () => {
      const { selectionStart: start, selectionEnd: end } = field;
      this.#composition = { start: start ?? 0, end: end ?? start ?? 0, refused: false };
    });
    const ended = (): void => {
      const composition = this.#composition;
      if (composition === null) return;
      // A password field, and a composition committed at once, give their text when they end.
      if (isPasswordField(field) || !composition.refused) {
        this.#composition = null;
        this.#take();
        return;
      }
      this.#refuse();
      this.#composition = null;
    };
    field.addEventListener("compositionend", ended);
    // Leaving the field ends a composition too, should its compositionend never come.
    field.addEventListener("blur", ended);
    for (const type of ["copy", "cut", "dragstart"])
      field.addEventListener(type, (event) => {
        if (this.#held !== null) event.preventDefault();
      });
    this.concealed = concealed;
  }

  /**
   * Owns `field` once and gives its `value` to the page's code; the field follows `concealed`.
   * Answers the owner, the one it already had included, or undefined for an object whose class
   * defines no `value` accessor to keep beneath the page's (no browser field).
   */
  static adopt(field: SecretField, concealed: boolean): OwnedConcealedText | undefined {
    const known = OwnedConcealedText.#owners.get(field);
    if (known !== undefined) return known;
    if (nativeValue(field) === undefined) return undefined;
    const owner = new OwnedConcealedText(field, concealed);
    Object.defineProperty(field, "value", {
      configurable: true,
      get: () => owner.value,
      set: (text: string) => {
        owner.value = text;
      },
    });
    return owner;
  }

  /** The owner of `field`, when it has one. */
  static of(field: object): OwnedConcealedText | undefined {
    return OwnedConcealedText.#owners.get(field);
  }

  /** The text, whether shown or concealed. */
  get value(): string {
    if (this.#held === null) return this.#read();
    if (this.#composition === null) this.#take();
    return this.#held;
  }

  /** Sets the text: dotted in the field while concealed. */
  set value(text: string) {
    // An input drops line breaks from a value set to it, concealed or shown (review R4-SEC-04).
    const value = isTextareaField(this.#field)
      ? String(text)
      : String(text).replace(LINE_BREAKS, "");
    if (this.#held === null) this.#write(value);
    else {
      this.#held = value;
      this.#write(dotted(value));
    }
  }

  /** Shows the text in the field, or dots it. */
  set concealed(concealed: boolean) {
    const field = this.#field;
    const { selectionStart, selectionEnd } = field;
    if (concealed && this.#held === null) {
      this.#held = this.#read();
      this.#write(dotted(this.#held));
    } else if (!concealed && this.#held !== null) {
      if (this.#composition === null) this.#take();
      const text = this.#held;
      this.#held = null;
      this.#write(text);
    } else return;
    if (selectionStart !== null && selectionEnd !== null)
      field.setSelectionRange?.(selectionStart, selectionEnd);
  }

  /** Empties the field and the text it held. */
  clear(): void {
    this.value = "";
  }

  #read(): string {
    return this.#native === undefined
      ? (this.#field as { value: string }).value
      : (this.#native.get?.call(this.#field) as string);
  }

  #write(text: string): void {
    if (this.#native === undefined) (this.#field as { value: string }).value = text;
    else this.#native.set?.call(this.#field, text);
  }

  /**
   * Removes the text an input method wrote into the concealed field, puts back the selection it
   * replaced and says so; the secret stays as it was. A shown field keeps the text.
   */
  #refuse(): void {
    const held = this.#held;
    this.#replaced = null;
    if (held === null) return;
    const dots = dotted(held);
    if (this.#read() === dots) return;
    const field = this.#field;
    // Taken before the write: a browser may end the composition while the field is written.
    const at = this.#composition ?? {
      start: field.selectionStart ?? 0,
      end: field.selectionStart ?? 0,
    };
    this.#write(dots);
    field.setSelectionRange?.(Math.min(at.start, dots.length), Math.min(at.end, dots.length));
    field.dispatchEvent?.(new Event(REFUSED_COMPOSITION, { bubbles: true }));
  }

  /**
   * Takes the text an edit wrote and dots the field again. The edit ends at the caret, and the
   * field after the caret is the field's old end; it starts where the old field stops being its
   * prefix. Dots alone cannot say which of several equal dots a deletion took: the caret can.
   */
  #take(): void {
    const held = this.#held;
    if (held === null) return;
    const before = dotted(held);
    const field = this.#field;
    const after = this.#read();
    if (after === before) return;
    let prefix = 0;
    while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix])
      prefix += 1;
    let suffix = 0;
    while (
      suffix < before.length - prefix &&
      suffix < after.length - prefix &&
      before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
    )
      suffix += 1;
    // The caret where the edit ended; without a usable one, the run between the common ends.
    const caret = field.selectionEnd ?? after.length - suffix;
    const tail = after.length - caret;
    const byCaret = caret >= 0 && tail >= 0 && tail <= before.length;
    const end =
      byCaret && after.slice(caret) === before.slice(before.length - tail)
        ? caret
        : after.length - suffix;
    const to = before.length - (after.length - end);
    const replaced = this.#replaced;
    this.#replaced = null;
    const from =
      replaced !== null && replaced.end === to && replaced.start <= end
        ? replaced.start
        : Math.min(prefix, end, to);
    const written = after.slice(from, end);
    this.#held = held.slice(0, from) + written + held.slice(to);
    this.#write(dotted(this.#held));
    const at = from + written.length;
    field.setSelectionRange?.(at, at);
  }
}
