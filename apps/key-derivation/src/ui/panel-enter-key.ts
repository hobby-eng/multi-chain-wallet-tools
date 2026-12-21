/** Enter in a field of a page panel that runs an operation of its own. */
export class PanelEnterKey {
  /**
   * Makes Enter in a field of `panel` call `start`, as the panel's Derive button does, instead of
   * submitting the page's form through its main Derive (R67 M-1, AUD-040-UI003). A panel inside
   * another, such as the child wallet's Silent Payments panel in the Child seeds block, takes the
   * key first and marks it handled, and the outer panel then leaves it.
   */
  static startsOperation(panel: HTMLElement, start: () => void): void {
    panel.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.isComposing || event.defaultPrevented) return;
      if (!(event.target instanceof HTMLInputElement)) return;
      event.preventDefault();
      start();
    });
  }
}
