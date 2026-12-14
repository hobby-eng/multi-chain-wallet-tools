// Clear puts the fields of a tab back as the page's markup writes them, which is how a fresh load
// shows them: a text field to its value attribute, a box to its checked attribute, a list to its
// option marked selected, or else to its first one that is not disabled, and a file chooser to no
// file. Nothing is read from the fields beforehand, so a phrase typed while the page was still
// loading is never kept as a "default". A field that changes then sends the events of a person's
// edit, input and change, so that what depends on it (a word count, a hint, a block that a box
// opens, what a chosen file was read into) follows it back.

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const FIELD_SELECTOR = "input, textarea, select";
/** Input types that hold no entry of their own: their value is a label or the markup's own. */
const NO_ENTRY_TYPES = new Set(["button", "submit", "reset", "image", "hidden"]);
const BOX_TYPES = new Set(["checkbox", "radio"]);

/** Puts every field inside `root` back to its markup default and announces each one that changed. */
export function restoreFieldDefaults(root: ParentNode): void {
  const fields = [...root.querySelectorAll<Field>(FIELD_SELECTOR)];
  const radiosOff: HTMLInputElement[] = [];
  for (const field of fields) if (restore(field, radiosOff)) announce(field);
  // A radio button that goes off sends nothing natively, and the one that goes on speaks for its
  // group; a group left with none on speaks through one that went off, once.
  const spoken = new Set<string>();
  for (const radio of radiosOff) {
    const on = fields.some(
      (field) =>
        "checked" in field && field.type === "radio" && field.name === radio.name && field.checked,
    );
    if (on || spoken.has(radio.name)) continue;
    spoken.add(radio.name);
    announce(radio);
  }
}

/** Restores one field; true when its listeners must hear of it. Radio buttons that go off go to `radiosOff`. */
function restore(field: Field, radiosOff: HTMLInputElement[]): boolean {
  if (field instanceof HTMLSelectElement) return restoreSelection(field);
  if (field instanceof HTMLTextAreaElement) return restoreText(field);
  if (NO_ENTRY_TYPES.has(field.type)) return false;
  if (field.type === "file") {
    if (field.value === "") return false;
    field.value = "";
    return true;
  }
  if (!BOX_TYPES.has(field.type)) return restoreText(field);
  if (field.checked === field.defaultChecked) return false;
  field.checked = field.defaultChecked;
  if (field.type === "checkbox" || field.checked) return true;
  radiosOff.push(field);
  return false;
}

/** A text field shows its default again, also after text a number field could not read ("1e"). */
function restoreText(field: HTMLInputElement | HTMLTextAreaElement): boolean {
  if (field.value === field.defaultValue && !field.validity.badInput) return false;
  field.value = field.defaultValue;
  return true;
}

function restoreSelection(select: HTMLSelectElement): boolean {
  const options = [...select.options];
  const marked = options.some((option) => option.defaultSelected);
  // A single list without a marked option opens on its first one not disabled, as browsers do.
  const first = options.find((option) => !option.disabled);
  let changed = false;
  for (const option of options) {
    const wanted = marked || select.multiple ? option.defaultSelected : option === first;
    if (option.selected === wanted) continue;
    option.selected = wanted;
    changed = true;
  }
  return changed;
}

function announce(field: Field): void {
  for (const type of ["input", "change"]) field.dispatchEvent(new Event(type, { bubbles: true }));
}
