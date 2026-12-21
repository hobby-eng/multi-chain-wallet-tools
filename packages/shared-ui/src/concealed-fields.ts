// Every typed secret field of a document becomes an owned field (owned-concealed-text.ts) while it
// is concealed, by the "concealed" class or as a password field: it then holds dots only, and its
// `value` gives the page's code the secret. A password field draws its own dots but keeps the text
// in the field, where the accessibility tree reads it (AUD-037-SEC001). A field that is concealed
// later, one made later and one whose class or type changes are followed by one observer, so no
// tool needs its own wiring (AUD-036-SEC001, the variants of every tool).
import { OwnedConcealedText, REFUSED_COMPOSITION } from "./owned-concealed-text.js";

/** The class that conceals a field. */
const CONCEALED = "concealed";
/** The input types that may hold a typed secret. */
const TEXT_INPUT_TYPES = new Set(["text", "search", "password", ""]);
/** What a concealed field says when it removed an input method's text. */
const COMPOSITION_NOTE =
  "This field is hidden, so an input method cannot type into it: press Show first.";

/** The input type of `element`, as its attribute names it. */
function inputType(element: Element): string {
  return (element.getAttribute("type") ?? "").toLowerCase();
}

/** Whether `element` is a field whose typed text could be a secret. */
function isTextField(element: Element): element is HTMLTextAreaElement | HTMLInputElement {
  const tag = element.tagName.toUpperCase();
  if (tag === "TEXTAREA") return true;
  return tag === "INPUT" && TEXT_INPUT_TYPES.has(inputType(element));
}

/** Whether the page conceals `field` now: by its class, or as a password field. */
function isConcealed(field: HTMLTextAreaElement | HTMLInputElement): boolean {
  return field.classList.contains(CONCEALED) || inputType(field) === "password";
}

/** The note each field shows after it removed an input method's text. */
const notes = new WeakMap<Element, Element>();

function removeNote(field: Element): void {
  notes.get(field)?.remove();
  notes.delete(field);
}

/** Says, below `field`, why an input method's text did not stay, until the field is left or shown. */
function showNote(field: Element): void {
  if (notes.has(field)) return;
  const note = field.ownerDocument.createElement("p");
  note.className = "field-note";
  note.setAttribute("role", "status");
  note.textContent = COMPOSITION_NOTE;
  field.insertAdjacentElement("afterend", note);
  notes.set(field, note);
  field.addEventListener("blur", () => removeNote(field), { once: true });
}

/**
 * Owns `element` once it is a concealed text field that a person types into, and makes an owned
 * field follow its class and type. A read-only result field holds no secret while concealed
 * already: the page writes its text only on Show (RenderedSecrets) and "Hidden" before, or owns it
 * itself (the Inspector's recovered BIP38 keys).
 */
function follow(element: Element): void {
  if (!isTextField(element) || element.readOnly) return;
  const concealed = isConcealed(element);
  const owner = OwnedConcealedText.of(element);
  if (owner !== undefined) owner.concealed = concealed;
  else if (concealed) OwnedConcealedText.adopt(element, true);
  if (!concealed) removeNote(element);
}

/** `root` and every field under it. */
function fieldsOf(root: Element): Element[] {
  return [root, ...root.querySelectorAll("textarea, input")];
}

/**
 * Makes every concealed text field of a page an owned field that holds dots only
 * (OwnedConcealedText). Install it once, when the page starts.
 */
export const ConcealedFields = {
  /** Owns every concealed text field of `document`, now and later. */
  install(document: Document): void {
    const root = document.documentElement as Element | null | undefined;
    if (typeof root?.querySelectorAll !== "function") return;
    for (const field of fieldsOf(root)) follow(field);
    document.addEventListener(REFUSED_COMPOSITION, (event) => {
      const target = event.target as Node | null;
      if (target?.nodeType === 1) showNote(target as Element);
    });
    const Observer = document.defaultView?.MutationObserver;
    if (Observer === undefined) return;
    new Observer((records) => {
      for (const record of records) {
        if (record.type === "attributes") follow(record.target as Element);
        else
          for (const node of record.addedNodes)
            if (node.nodeType === 1) for (const field of fieldsOf(node as Element)) follow(field);
      }
    }).observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class", "type"],
    });
  },
};
