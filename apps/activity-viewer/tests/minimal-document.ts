// A minimal document for tests of what the Viewer's views write: elements with their text, their
// children and the few members the views touch, without a layout or real events.

/** An element: its tag, its text and its children. */
export interface Node {
  tag: string;
  className: string;
  textContent: string;
  hidden: boolean;
  children: Node[];
  append(...nodes: Node[]): void;
  replaceChildren(...nodes: Node[]): void;
  classList: { add(): void; remove(): void; toggle(name?: string, on?: boolean): void };
  setAttribute(): void;
  removeAttribute(): void;
  addEventListener(): void;
  focus(): void;
}

export function node(tag: string): Node {
  return {
    tag,
    className: "",
    textContent: "",
    hidden: false,
    children: [],
    append(...nodes) {
      this.children.push(...nodes);
    },
    replaceChildren(...nodes) {
      this.children = nodes;
    },
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {},
    removeAttribute() {},
    addEventListener() {},
    focus() {},
  };
}

export const document = { createElement: node } as unknown as Document;

/** The rows of a detail card, by their labels. */
export function rows(card: Node): Record<string, string> {
  const list = card.children.find((child) => child.tag === "dl");
  if (list === undefined) throw new Error("The card has no rows.");
  const out: Record<string, string> = {};
  for (let at = 0; at < list.children.length; at += 2)
    out[list.children[at]!.textContent] = list.children[at + 1]!.textContent;
  return out;
}

/** The detail cards anywhere under `root`, in order, each as its rows. */
export function cards(root: Node): Record<string, string>[] {
  return root.children.flatMap((child) =>
    child.children.some(({ tag }) => tag === "dl") ? [rows(child)] : cards(child),
  );
}

/** The value of the summary's stat named `label`. */
export function stat(summary: Node, label: string): string | undefined {
  const card = summary.children.find(({ children }) => children[1]?.textContent === label);
  return card?.children[2]?.textContent;
}

/** The parts of the results area that a results view writes to, each an empty element. */
export function resultsArea() {
  const part = (): Node => node("div");
  return {
    results: part(),
    resultsHeading: part(),
    resultsDescription: part(),
    resultHelp: part(),
    summary: part(),
    activityList: part(),
    completeness: part(),
    ledgerTitle: part(),
    ledgerOrder: part(),
  };
}
