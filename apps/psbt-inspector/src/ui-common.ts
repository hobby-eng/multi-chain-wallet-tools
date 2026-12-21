import type { PsbtChain, PsbtNetwork } from "./psbt.js";
import { IntegerInput } from "@ckd/core/validation.js";
import { ClipboardWriteError } from "@ckd/export/clipboard.js";
import { requireIdElement } from "@ckd/ui/dom.js";
import { InspectorNetworkChoice } from "./network-choice.js";

/** The element of the page whose id is `id`; a missing one is a broken template. */
export function required<T extends HTMLElement>(id: string): T {
  return requireIdElement<T>(document, id, "PSBT Inspector template");
}

export function textElement(
  tag: keyof HTMLElementTagNameMap,
  className: string,
  text: string,
): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

/**
 * Rows of label and value as one styled list (`.psbt-detail-list`), as every decoded result of the
 * Inspector shows its fields: the PSBT's maps and the Script and descriptor decoder alike.
 */
export function detailRows(rows: readonly (readonly [string, string])[]): HTMLDListElement {
  const list = document.createElement("dl");
  list.className = "psbt-detail-list";
  for (const [label, value] of rows)
    list.append(textElement("dt", "", label), textElement("dd", "", value));
  return list;
}

/**
 * Writes `value` through the browser's clipboard alone. The shared writeClipboard falls back to a
 * temporary textarea; the Inspector's copies, BIP38 keys among them, report a refused clipboard
 * instead (AUD-034-UI002, R63 L-4). Empty text is refused as the shared one refuses it
 * (ClipboardWriteError "clipboard.empty"): the Copy of an empty field cleared the clipboard and
 * still said "Copied" (AUD-041-UI010).
 */
export async function copyPlainText(value: string): Promise<void> {
  if (value.length === 0) throw new ClipboardWriteError("clipboard.empty");
  await navigator.clipboard.writeText(value);
}

/**
 * The whole number typed in `input`, by the one rule for typed numbers (IntegerInput): NaN for a
 * fraction that a double would round, such as "1.0000000000000000001", for another notation such
 * as "0x10", and for a number past the safe range; the rule that uses the number refuses NaN in
 * its own words. A blank field is no number, where 0 would be a valid index, so it is refused here
 * with `blank` (AUD-041-FUN004). A number field whose text is no number also reads "", but marks
 * it badInput, and reads as NaN.
 */
export function typedWholeNumber(input: HTMLInputElement, blank: string): number {
  if (input.value.trim() === "" && !input.validity.badInput) throw new Error(blank);
  return IntegerInput.wholeNumber(input.value);
}

export function selectedNetwork(select: HTMLSelectElement, chain: PsbtChain): PsbtNetwork {
  return new InspectorNetworkChoice(chain, select.value).network;
}

/**
 * Keeps a network menu to the networks of the selected coin: regtest is disabled where the coin
 * lacks it, and testnet carries the coin's own name for it, such as "Testnet / Signet".
 */
export function syncNetworkChoice(
  chainControl: HTMLSelectElement,
  networkControl: HTMLSelectElement,
): void {
  const regtest = networkControl.querySelector<HTMLOptionElement>('option[value="regtest"]');
  const testnet = networkControl.querySelector<HTMLOptionElement>('option[value="testnet"]');
  const network = InspectorNetworkChoice.transition(chainControl.value, networkControl.value);
  if (regtest !== null)
    regtest.disabled = !InspectorNetworkChoice.offers(chainControl.value, "regtest");
  if (testnet !== null)
    testnet.textContent = InspectorNetworkChoice.coin(chainControl.value).testnetLabel;
  networkControl.value = network;
}
