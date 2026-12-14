// A release passport's full self-test without a browser: the few features of its elements and of
// the results table that FullSelfTestControl and FullSelfTestReport use, found by their ids in a
// stubbed global `document`.
import { vi } from "vitest";

/** The few element features the full self-test uses. */
export class FakeElement extends EventTarget {
  disabled = false;
  hidden = true;
  textContent = "";
  readonly attributes = new Set<string>();
  readonly ownerDocument = new EventTarget();
  setAttribute(name: string): void {
    this.attributes.add(name);
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  readonly classes = new Set<string>();
  readonly classList = {
    add: (name: string): void => void this.classes.add(name),
    remove: (name: string): void => void this.classes.delete(name),
  };
  readonly children: unknown[] = [];
  replaceChildren(...nodes: unknown[]): void {
    this.children.length = 0;
    this.children.push(...nodes);
  }
  append(...nodes: unknown[]): void {
    this.children.push(...nodes);
  }
  click(): void {
    this.dispatchEvent(new Event("click"));
  }
}

/** A table section: its rows, each with its cells' text. */
function fakeSection() {
  const rows: { className: string; cells: { textContent: string }[] }[] = [];
  return {
    rows,
    insertRow() {
      const row = {
        className: "",
        cells: [] as { textContent: string }[],
        insertCell() {
          const cell = { textContent: "" };
          row.cells.push(cell);
          return cell;
        },
        append(cell: { textContent: string }) {
          row.cells.push(cell);
        },
      };
      rows.push(row);
      return row;
    },
  };
}

export function fakeTable() {
  const head = fakeSection();
  const body = fakeSection();
  return { className: "", head, body, createTHead: () => head, createTBody: () => body };
}

export type FakeTable = ReturnType<typeof fakeTable>;

/** The passport's full self-test elements, by their role. */
export interface FakeFullSelfTest {
  readonly button: FakeElement;
  readonly status: FakeElement;
  readonly summary: FakeElement;
  readonly results: FakeElement;
  readonly resultsTitle: FakeElement;
  readonly result: FakeElement;
}

/** A passport's full self-test elements and a document that finds them by their ids. */
export interface FakeFullSelfTestPage {
  readonly elements: FakeFullSelfTest;
  /** Finds the elements with querySelector("#id") and makes tables with createElement. */
  readonly document: Document;
}

/** A passport whose full self-test elements carry the ids after `prefix`, as the tool names them. */
export function fullSelfTestPage(prefix = ""): FakeFullSelfTestPage {
  const elements: FakeFullSelfTest = {
    button: new FakeElement(),
    status: new FakeElement(),
    summary: new FakeElement(),
    results: new FakeElement(),
    resultsTitle: new FakeElement(),
    result: new FakeElement(),
  };
  const ids: Record<string, FakeElement> = {
    [`#${prefix}full-self-test`]: elements.button,
    [`#${prefix}full-self-test-status`]: elements.status,
    [`#${prefix}full-self-test-summary`]: elements.summary,
    [`#${prefix}full-self-test-results`]: elements.results,
    [`#${prefix}full-self-test-results-title`]: elements.resultsTitle,
    [`#${prefix}full-self-test-result`]: elements.result,
  };
  const document = {
    querySelector: (selector: string) => ids[selector] ?? null,
    createElement: (name: string) =>
      name === "table" ? fakeTable() : { className: "", scope: "", textContent: "" },
  };
  return { elements, document: document as unknown as Document };
}

/**
 * Stubs `document` with fullSelfTestPage(`prefix`), whose tables the results draw through it, and
 * `performance` with a clock that reads 0, so that every time reads "0 ms"; returns the elements.
 */
export function stubFullSelfTestPage(prefix = ""): FakeFullSelfTest {
  const page = fullSelfTestPage(prefix);
  vi.stubGlobal("document", page.document);
  vi.stubGlobal("performance", { now: () => 0 });
  return page.elements;
}

/** The text of each body row of the results table that `result` holds. */
export function resultRows(result: FakeElement): string[][] {
  const table = result.children[0] as FakeTable | undefined;
  return (table?.body.rows ?? []).map((row) => row.cells.map((cell) => cell.textContent));
}

/** Lets awaited promises settle. */
export const settle = (): Promise<unknown> => new Promise((resolve) => setTimeout(resolve, 0));
