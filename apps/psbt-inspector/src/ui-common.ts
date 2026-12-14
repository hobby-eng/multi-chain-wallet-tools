import type { PsbtChain, PsbtNetwork } from "./psbt.js";
import { InspectorNetworkChoice } from "./network-choice.js";

export function required<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) throw new Error(`Missing required element #${id}.`);
  return element as T;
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

export async function copyPlainText(value: string): Promise<void> {
  await navigator.clipboard.writeText(value);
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
