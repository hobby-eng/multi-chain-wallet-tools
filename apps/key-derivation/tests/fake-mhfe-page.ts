// A synthetic page for the MHFE tab tests: elements made on first use, one per selector, with the
// parts of the DOM that the tabs and their fields use, the values its selects start with, and the
// values of the answers of the lists that a tab offers or hides by their ids.
// No WebAssembly, worker or Argon2 runs in a test that uses it.
import { vi } from "vitest";
import type { MhfeEngine } from "../src/ui/recovery-mhfe-engine.js";
import { RenderedSecrets } from "../src/ui/secrets.js";

/**
 * The package's fixed values as its parameters() give them, the parts the tabs read: the rounds
 * of a stage, the same-length suite, the PIM and memory levels, the wallet check's bits and the
 * coins of an address search.
 */
export function withPackageValues(engine: MhfeEngine): void {
  engine.coreParameters = (async () => ({
    maxPim: 1023,
    maxMemoryLevel: 21,
    highestBrowserMemoryLevel: 0,
    repairWordCounts: [2, 4, 6, 8],
    rounds: 12,
    progressStages: ["recover", "encrypt", "check", "compare"],
    progressRoundTotals: [12, 24, 36],
    openedWordCount: 24,
    sameLengthSuiteId: "MHFE-BIP39-LP-EXPERIMENTAL-4",
    decoyScanGap: 20,
    wordCounts: [12, 15, 18, 21, 24],
    builtInCheckWordCounts: [12, 15, 18, 21],
    hiddenWalletRefusals: ["PASSWORD_ALREADY_USED", "PASSWORDS_DIFFER", "EMPTY_PASSWORD"],
  })) as never;
  engine.walletParameters = (async () => ({
    walletCheckBits: 16,
    coins: [{ id: "bitcoin", name: "Bitcoin", addressForms: "synthetic forms" }],
  })) as never;
  engine.passwordParameters = (async () => ({
    defaultWords: 5,
    recommendedWords: 5,
    mostWords: 32,
    defaultCharacters: 16,
    recommendedCharacters: 16,
    mostCharacters: 64,
    weakBelowBits: 50,
  })) as never;
}

export class FakeClassList {
  readonly #names = new Set<string>();
  add(...names: string[]): void {
    for (const name of names) this.#names.add(name);
  }
  remove(...names: string[]): void {
    for (const name of names) this.#names.delete(name);
  }
  toggle(name: string, force?: boolean): boolean {
    const on = force ?? !this.#names.has(name);
    if (on) this.#names.add(name);
    else this.#names.delete(name);
    return on;
  }
  contains(name: string): boolean {
    return this.#names.has(name);
  }
  /** The names, space-separated, as an element's className reads them. */
  get value(): string {
    return [...this.#names].join(" ");
  }
  /** Replaces the names with those of `value`, as setting an element's className does. */
  set value(value: string) {
    this.#names.clear();
    for (const name of value.split(/\s+/u)) if (name !== "") this.#names.add(name);
  }
}

/** The parts of an element that the MHFE tabs and their fields use. */
export class FakeElement extends EventTarget {
  /** Set by code that makes elements of its own, such as a word-count choice. */
  id = "";
  /** The element's name, in capitals as an HTML document gives it. */
  tagName = "DIV";
  value = "";
  /** A text field's hint, which a page words for what the field takes. */
  placeholder = "";
  checked = false;
  hidden = false;
  disabled = false;
  readOnly = false;
  rows = 0;
  type = "password";
  /** One list with classList, as on a real element. */
  get className(): string {
    return this.classList.value;
  }
  set className(value: string) {
    this.classList.value = value;
  }
  textContent = "";
  onclick: (() => void) | null = null;
  /** A number field's state: badInput while its text is no number. */
  readonly validity = { badInput: false };
  readonly dataset: Record<string, string | undefined> = {};
  readonly classList = new FakeClassList();
  readonly children: (FakeElement | string)[] = [];
  readonly #attributes = new Map<string, string>();
  label: FakeElement | null = null;

  /** A template's content, as the page copies it (a "?" from a <template>): an empty element. */
  get content(): { cloneNode(deep: boolean): FakeElement } {
    return { cloneNode: () => new FakeElement() };
  }

  /** Its own text and that of everything inside it. */
  get text(): string {
    return [
      this.textContent,
      ...this.children.map((child) => (typeof child === "string" ? child : child.text)),
    ].join(" ");
  }

  /** Native firstElementChild ignores text nodes; diagnostic rendering depends on it. */
  get firstElementChild(): FakeElement | null {
    return this.children.find((child): child is FakeElement => typeof child !== "string") ?? null;
  }

  get childElementCount(): number {
    return this.children.filter((child) => typeof child !== "string").length;
  }

  setAttribute(name: string, value: string): void {
    this.#attributes.set(name, value);
  }
  getAttribute(name: string): string | null {
    return this.#attributes.get(name) ?? null;
  }
  removeAttribute(name: string): void {
    this.#attributes.delete(name);
  }
  append(...nodes: (FakeElement | string)[]): void {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes: (FakeElement | string)[]): void {
    this.children.splice(0, this.children.length, ...nodes);
  }
  after(): void {}
  /** The fake keeps no parent, so removing an element changes nothing else. */
  remove(): void {}
  closest(): FakeElement | null {
    return this.label;
  }
  /** Native matching of the class and attribute selectors that private presentation uses. */
  matches(selector: string): boolean {
    return selector.split(",").some((part) => {
      const name = /^\.([\w-]+)$/u.exec(part.trim())?.[1];
      if (name !== undefined)
        return this.classList.contains(name) || this.className.split(/\s+/u).includes(name);
      const attribute = /^\[([\w-]+)\]$/u.exec(part.trim())?.[1];
      return attribute !== undefined && this.#attributes.has(attribute);
    });
  }
  contains(node: FakeElement): boolean {
    return (
      this === node ||
      this.children.some((child) => typeof child !== "string" && child.contains(node))
    );
  }
  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  querySelectorAll(selector: string): FakeElement[] {
    return this.children.flatMap((child) =>
      typeof child === "string"
        ? []
        : [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)],
    );
  }
  focus(): void {}
  click(): void {
    this.dispatchEvent(new Event("click"));
  }
}

/**
 * The values the page's selects start with, as its markup selects them; a list of answers that
 * starts with none chosen starts at "".
 */
const SELECT_DEFAULTS: Readonly<Record<string, string>> = {
  "#mhfe-container-length": "same",
  "#mhfe-encrypt-password-kind": "own",
  "#mhfe-rekey-new-password-kind": "own",
  "#mhfe-password-kind": "words",
};

/**
 * A document whose elements are made on first use, one per selector, and a window. `answers` gives
 * the options of a list, by the list's id, each as [option id, value].
 */
export function installPage(
  answers: Readonly<Record<string, readonly [string, string][]>> = {},
): (selector: string) => FakeElement {
  const elements = new Map<string, FakeElement>();
  const makeElement = (tagName = "div"): FakeElement =>
    Object.assign(new FakeElement(), {
      ownerDocument: page,
      isConnected: true,
      tagName: tagName.toUpperCase(),
    });
  const element = (selector: string): FakeElement => {
    let found = elements.get(selector);
    if (found === undefined) {
      found = makeElement();
      elements.set(selector, found);
    }
    return found;
  };
  const documentEvents = new EventTarget();
  const windowEvents = new EventTarget();
  const page = {
    defaultView: windowEvents,
    visibilityState: "visible",
    addEventListener: documentEvents.addEventListener.bind(documentEvents),
    dispatchEvent: documentEvents.dispatchEvent.bind(documentEvents),
    body: new FakeElement(),
    querySelector: element,
    querySelectorAll: (selector: string) => {
      if (selector === "[data-recovery-secret-control]")
        return [...elements.values()].filter(
          (node) => node.dataset.recoverySecretControl !== undefined,
        );
      return selector.startsWith("#") ? [element(selector)] : [];
    },
    createElement: makeElement,
  };
  Object.assign(page.body, { ownerDocument: page, isConnected: true });
  for (const [selector, value] of Object.entries(SELECT_DEFAULTS)) element(selector).value = value;
  for (const options of Object.values(answers))
    for (const [id, value] of options) element(`#${id}`).value = value;
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", windowEvents);
  return element;
}

/** Every text under `element`, depth first. */
/**
 * The texts of `element` once every concealed output inside it is shown, as its Show buttons
 * would: concealed, an output holds no text (AUD-035-SEC001).
 */
export function shownTexts(element: FakeElement): string[] {
  RenderedSecrets.setVisible(element as unknown as HTMLElement, true);
  return texts(element);
}

export function texts(element: FakeElement | string): string[] {
  if (typeof element === "string") return [element];
  return [element.textContent, ...element.children.flatMap(texts)];
}

/** The first element below `root`, breadth first, that `match` accepts. */
export function findElement(
  root: FakeElement,
  match: (element: FakeElement) => boolean,
): FakeElement | undefined {
  const pending = [...root.children];
  while (pending.length > 0) {
    const node = pending.shift();
    if (node === undefined || typeof node === "string") continue;
    if (match(node)) return node;
    pending.push(...node.children);
  }
  return undefined;
}

/** The first element below `root` whose own text is `text`; throws when there is none. */
export function elementByText(root: FakeElement, text: string): FakeElement {
  const found = findElement(root, (element) => element.textContent === text);
  if (found === undefined) throw new Error(`No element reads ${text}.`);
  return found;
}

/** Lets every pending promise reaction run. */
export async function settle(): Promise<void> {
  for (let turn = 0; turn < 20; turn += 1) await new Promise((done) => setTimeout(done, 0));
}
