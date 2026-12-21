import { UiEventScope } from "@ckd/ui/ui-event-scope.js";
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import type { DecodedDescriptor } from "./descriptor.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import { PanelCopyButtons } from "./panel-copy-buttons.js";
import { isDecoderRefusal, ScriptDecoder, type ScriptDecoderFeatures } from "./script-decoder.js";
import { detailRows, required, syncNetworkChoice, textElement } from "./ui-common.js";

function pathList(values: readonly string[] | null, empty: string, unknown: string): string {
  return values === null ? unknown : values.length === 0 ? empty : values.join("\n");
}

/** Translates native controls and renders library-owned Script/descriptor results. */
export class ScriptDecoderFeature implements Disposable {
  readonly #decoder: ScriptDecoder;
  readonly #events = new UiEventScope((cause) => this.#failure(cause));
  /** The wipe that the tab's Clear and Clear all run, released with the feature. */
  readonly #wipe: Disposable;
  readonly #ui = {
    chain: required<HTMLSelectElement>("script-chain"),
    network: required<HTMLSelectElement>("script-network"),
    input: required<HTMLTextAreaElement>("script-input"),
    decode: required<HTMLButtonElement>("decode-script"),
    error: required<HTMLDivElement>("script-error"),
    results: required<HTMLElement>("script-results"),
    policy: required<HTMLElement>("script-policy"),
    asm: required<HTMLElement>("script-asm"),
    classification: required<HTMLElement>("script-classification"),
    wrappers: required<HTMLElement>("script-wrappers"),
    operations: required<HTMLElement>("script-operations"),
  };
  // A refused copy keeps the result: it only reports the failure.
  readonly #copies = new PanelCopyButtons("script-panel", (message) => {
    this.#ui.error.textContent = message;
    this.#ui.error.hidden = false;
  });
  // Each input kind's fields are on the page only where its decoder is built, and the decoder
  // reads them only for that kind (R66 L-3, the rest of R65 L-2).
  readonly #role: HTMLSelectElement | undefined;
  readonly #descriptorFields:
    { branch: HTMLSelectElement; wildcardIndex: HTMLInputElement } | undefined;

  constructor(features: ScriptDecoderFeatures) {
    this.#decoder = new ScriptDecoder(features);
    this.#role = features.script ? required<HTMLSelectElement>("script-role") : undefined;
    this.#descriptorFields = features.descriptor
      ? {
          branch: required<HTMLSelectElement>("script-branch"),
          wildcardIndex: required<HTMLInputElement>("script-wildcard-index"),
        }
      : undefined;
    this.#events.listen(this.#ui.decode, "click", this.inspect);
    // The tab's Clear and Clear all (ClearButtons), after the tab's fields went back.
    this.#wipe = WipeRegistry.of(document).register(this.#ui.results, this.clear);
    this.#events.listen(this.#ui.chain, "change", () => {
      this.#retire();
      syncNetworkChoice(this.#ui.chain, this.#ui.network);
      this.#nameSpendingScript();
    });
    // A field retires the shown result on every edit: a number field sends change only when it
    // loses focus, so a typed, pasted or cleared index left the old address beside the new value
    // until then (AUD-041-UI002).
    for (const field of [
      this.#ui.network,
      this.#role,
      this.#descriptorFields?.branch,
      this.#descriptorFields?.wildcardIndex,
    ])
      if (field !== undefined)
        for (const type of ["input", "change"])
          this.#events.listen(field, type, () => this.#retire());
    this.#events.listen(this.#ui.input, "input", () => this.#retire());
    if (document.defaultView !== null)
      this.#events.listen(document.defaultView, "pagehide", this.clear);
    syncNetworkChoice(this.#ui.chain, this.#ui.network);
    this.#nameSpendingScript();
  }

  /** Names the spending-script role as the selected coin has it: no witness script without SegWit. */
  #nameSpendingScript(): void {
    const option = this.#role?.querySelector<HTMLOptionElement>('option[value="spending"]');
    if (option === null || option === undefined) return;
    const witness = InspectorNetworkChoice.coin(this.#ui.chain.value).witness !== "none";
    option.textContent = witness ? "Redeem / witness script" : "Redeem script";
  }

  /** Decodes fresh fields through the bounded library operation. */
  readonly inspect = (): void => {
    this.#retire();
    try {
      const decoded = this.#decoder.decode(this.#ui.input.value, {
        chain: this.#ui.chain.value,
        network: this.#ui.network.value,
        role: this.#role?.value,
        branch: this.#descriptorFields?.branch.value,
        wildcardIndex: this.#descriptorFields?.wildcardIndex.value,
      });
      if (decoded.kind === "descriptor") this.#descriptor(decoded.value);
      else this.#script(decoded.value);
      this.#ui.results.hidden = false;
    } catch (cause) {
      this.#failure(cause);
    }
  };

  #descriptor(descriptor: DecodedDescriptor): void {
    this.#ui.policy.textContent =
      descriptor.spendingPaths.length === 0
        ? descriptor.summary
        : descriptor.spendingPaths.join("\n");
    this.#ui.asm.textContent =
      descriptor.compiledOutput?.asm ??
      "This descriptor is structurally decoded, but concrete compilation is not implemented for this descriptor family.";
    this.#ui.classification.textContent = `${descriptor.classification} · checksum ${descriptor.checksum} · ${descriptor.ranged ? "ranged (*)" : "fixed"}`;
    this.#ui.wrappers.replaceChildren(this.#descriptorVisualization(descriptor));
    this.#ui.operations.replaceChildren(
      textElement("h3", "psbt-subheading", "Descriptor structure"),
      detailRows(descriptor.rows.map((row) => [row.label, row.value] as const)),
    );
  }

  #descriptorVisualization(descriptor: DecodedDescriptor): HTMLElement {
    const root = document.createElement("section");
    root.className = "descriptor-visualization";
    if (descriptor.compiledOutput !== null)
      root.append(
        textElement("h3", "psbt-subheading", "Compiled descriptor data"),
        detailRows(descriptor.compiledOutput.rows.map((row) => [row.label, row.value] as const)),
      );
    if (descriptor.pathCards.length > 0) {
      root.append(textElement("h3", "psbt-subheading", "Policy · spending paths"));
      const cards = document.createElement("div");
      cards.className = "descriptor-path-cards";
      for (const path of descriptor.pathCards) {
        const card = document.createElement("article");
        card.className = "descriptor-path-card";
        card.append(
          textElement("h4", "", path.title),
          detailRows([
            ["Availability", path.availability],
            ["Requirement", path.requirement],
            ["Keys", pathList(path.keys, "No direct signing key summarized", path.availability)],
            ["Preimage", pathList(path.preimages, "Not required", path.availability)],
            ["Locks", pathList(path.locks, "None", path.availability)],
          ]),
        );
        cards.append(card);
      }
      root.append(cards);
    }
    if (descriptor.policyTree.length > 0)
      root.append(
        textElement("h3", "psbt-subheading", "Policy tree"),
        textElement("pre", "policy-tree", descriptor.policyTree.join("\n")),
      );
    root.append(textElement("h3", "psbt-subheading", "Technical analysis"));
    return root;
  }

  #script(
    decoded: Extract<ReturnType<ScriptDecoder["decode"]>, { kind: "script" }>["value"],
  ): void {
    this.#ui.policy.textContent = decoded.inferredPolicy;
    this.#ui.asm.textContent = decoded.asm;
    this.#ui.classification.textContent = `${decoded.classification}${decoded.directAddress === null ? "" : ` · ${decoded.directAddress}`} · ${decoded.byteLength} bytes${decoded.tokens === null ? "" : `\n${decoded.tokens}`}`;
    this.#ui.wrappers.replaceChildren(
      ...decoded.wrappers.map((wrapper) => {
        const row = document.createElement("div");
        row.className = "policy-row";
        row.append(
          textElement("span", "", wrapper.label),
          textElement("code", "", `${wrapper.address} · scriptPubKey ${wrapper.scriptPubKey}`),
        );
        return row;
      }),
      ...decoded.wrapperNotes.map((note) => {
        const row = document.createElement("div");
        row.className = "policy-row";
        row.append(textElement("span", "", "Wrapped address"), textElement("code", "", note));
        return row;
      }),
    );
    const rows = decoded.operations.map(
      (operation) =>
        [
          `Byte ${operation.offset}`,
          `${operation.data === null ? operation.name : `${operation.name} · ${operation.data}`} — ${operation.meaning}`,
        ] as const,
    );
    this.#ui.operations.replaceChildren(
      textElement("h3", "psbt-subheading", "Operations"),
      detailRows(rows),
    );
  }

  #failure(cause: unknown): void {
    this.#retire();
    this.#ui.error.textContent = isDecoderRefusal(cause)
      ? cause.message
      : "The decoded result could not be displayed.";
    this.#ui.error.hidden = false;
  }

  #retire(): void {
    this.#ui.results.hidden = true;
    this.#ui.error.hidden = true;
    this.#ui.error.textContent = "";
    for (const output of [this.#ui.policy, this.#ui.asm, this.#ui.classification])
      output.textContent = "";
    this.#ui.wrappers.replaceChildren();
    this.#ui.operations.replaceChildren();
  }

  /** Clears native input and the previous output, including on page exit. */
  readonly clear = (): void => {
    this.#ui.input.value = "";
    this.#retire();
  };

  /** Retires the feature's native listeners and fields. */
  [Symbol.dispose](): void {
    try {
      this.clear();
    } finally {
      this.#events.dispose();
      this.#wipe[Symbol.dispose]();
      this.#copies[Symbol.dispose]();
    }
  }
}

/** Compatibility installer for the selected Script and descriptor capabilities. */
export function installScriptDecoderFeature(options: ScriptDecoderFeatures): void {
  new ScriptDecoderFeature(options);
}
