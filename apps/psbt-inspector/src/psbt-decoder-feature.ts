import { bytesToHex } from "@ckd/core/crypto.js";
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import {
  describeScript,
  feeUnavailableReason,
  inputOutpoints,
  pairName,
  pairSummary,
  parsePsbt,
  parsedTransactionId,
  type ParsedPsbt,
  type PsbtChain,
  type PsbtNetwork,
  type SuppliedUtxo,
} from "./psbt.js";
import { decodeScript } from "./script.js";
import { utxoBindingCheck } from "./psbt-verification.js";
import { analyzeInputSigning, commitmentRows } from "./signing-commitments.js";
import { FOLD_INPUTS_ABOVE, summarizeChecks } from "./verification-summary.js";
import { v2UnsignedTransaction } from "./psbt-v2-transaction.js";
import { describeOpReturn, describePreviousScriptSig } from "./transaction-display.js";
import {
  detailRows,
  required,
  selectedNetwork,
  syncNetworkChoice,
  textElement,
} from "./ui-common.js";
import { isUnsupportedField, PsbtFieldRegistry } from "./psbt-field-registry.js";
import { InspectorNetworkChoice } from "./network-choice.js";

/** A special transaction's type with the name the coin gives it, as "8 · Asset lock …". */
function specialTypeText(type: number | null, chain: PsbtChain): string {
  if (type === null) return "Not applicable";
  const name = InspectorNetworkChoice.coin(chain).specialTransactionName?.(type) ?? null;
  return `${type} · ${name ?? "a type this coin does not define"}`;
}

/** Rows of a decoded transaction that only Dash special transactions fill. */
const DASH_ONLY_ROWS: ReadonlySet<string> = new Set(["Dash transaction type", "Special payload"]);
/** Rows that only a coin with SegWit has: a witness, and the weight and virtual size it brings. */
const WITNESS_ONLY_ROWS: ReadonlySet<string> = new Set([
  "Virtual size",
  "Weight",
  "Witness serialization",
]);

// oxlint-disable-next-line max-lines-per-function -- one closure holds the page's DOM and state; it is split into modules after 0.2.0
export function installPsbtDecoderFeature(): void {
  const chainSelect = required<HTMLSelectElement>("psbt-chain");
  const networkSelect = required<HTMLSelectElement>("psbt-network");
  const psbtInput = required<HTMLTextAreaElement>("psbt-input");
  const inspectButton = required<HTMLButtonElement>("inspect-button");
  const errorBox = required<HTMLDivElement>("psbt-error");
  const results = required<HTMLElement>("psbt-results");
  const summary = required<HTMLDivElement>("psbt-summary");
  const transactionDetails = required<HTMLDivElement>("transaction-details");
  const mapDetails = required<HTMLDivElement>("map-details");

  function chain(): PsbtChain {
    return InspectorNetworkChoice.chain(chainSelect.value);
  }
  function network(): PsbtNetwork {
    return selectedNetwork(networkSelect, chain());
  }

  function stat(label: string, value: string): HTMLElement {
    const element = document.createElement("div");
    element.className = "psbt-stat";
    element.append(
      textElement("span", "psbt-stat-label", label),
      textElement("code", "psbt-stat-value", value),
    );
    return element;
  }

  function amount(value: bigint, selectedChain: PsbtChain): string {
    const { ticker, atomicUnit } = InspectorNetworkChoice.coin(selectedChain);
    const whole = value / 100_000_000n;
    const fraction = (value % 100_000_000n).toString().padStart(8, "0");
    return `${whole}.${fraction} ${ticker} (${value} ${atomicUnit})`;
  }

  function unsignedFeeRateEstimate(parsed: ParsedPsbt): string {
    if (parsed.fee === null) return `Unavailable · ${feeUnavailableReason(parsed.inputs.length)}`;
    if (parsed.fee < 0n) return "Unavailable · the fee is negative";
    // A PSBT v0 carries its unsigned transaction; a PSBT v2 has the one BIP370 builds.
    const transaction = parsed.transaction ?? v2UnsignedTransaction(parsed);
    if (transaction === null)
      return "Unavailable · the inputs' required locks cannot be met by one locktime";
    const rate = Number(parsed.fee) / transaction.raw.length;
    const coin = InspectorNetworkChoice.coin(parsed.chain);
    // A coin without SegWit counts its fee per byte: it has no virtual size.
    const unit = coin.witness === "none" ? "byte" : "vB";
    return `${rate.toFixed(2)} ${coin.atomicUnit}/${unit} · not the final transaction fee rate; signatures increase serialized size`;
  }

  function transactionOutputRows(
    output: import("./psbt.js").TransactionOutput,
    chain: PsbtChain,
    selectedNetwork: PsbtNetwork,
  ): [string, string][] {
    const description = describeScript(output.script, chain, selectedNetwork);
    const rows: [string, string][] = [
      ["Amount", amount(output.value, chain)],
      ["Type", description.type],
      ["Address", description.address ?? "—"],
    ];
    if (description.otherForm !== null)
      rows.push([description.otherForm.label, description.otherForm.address]);
    if (description.tokens !== null) rows.push(["Tokens", description.tokens]);
    const opReturn = describeOpReturn(output.script, chain, selectedNetwork);
    if (opReturn !== null) {
      rows.push(
        ["Payload hex", opReturn.payloadHex.length === 0 ? "Empty" : opReturn.payloadHex],
        ["Payload size", `${opReturn.payloadSize} byte${opReturn.payloadSize === 1 ? "" : "s"}`],
      );
      if (opReturn.pushCount > 1) rows.push(["Payload pushes", opReturn.pushCount.toString()]);
    }
    rows.push(
      ["scriptPubKey ASM", outputAsm(output.script, chain, selectedNetwork)],
      ["scriptPubKey", bytesToHex(output.script)],
    );
    return rows;
  }

  /** A witness-only UTXO is supplied, not matched: it keeps the matrix's verdict (AUD-034-UI003). */
  function utxoBinding(utxo: SuppliedUtxo): string {
    const check = utxoBindingCheck(utxo);
    return check.status === "verified"
      ? "✓ Matches current input prevout"
      : `Not verified · ${check.detail}`;
  }

  function referencedOutputDetails(
    vout: number,
    utxo: SuppliedUtxo,
    chain: PsbtChain,
    selectedNetwork: PsbtNetwork,
  ): HTMLElement {
    const section = document.createElement("section");
    section.className = "referenced-output-card";
    section.append(
      textElement("h5", "", "Referenced previous output"),
      detailRows([
        ["vout", vout.toString()],
        ...transactionOutputRows(
          { value: utxo.value, script: utxo.script },
          chain,
          selectedNetwork,
        ),
        ["UTXO binding", utxoBinding(utxo)],
      ]),
    );
    return section;
  }

  /**
   * `rows` without those the selected coin cannot have: Dash's special transactions, a witness
   * with its weight and virtual size, and relative locks (BIP68).
   */
  function coinRows(rows: [string, string][], selected: PsbtChain): [string, string][] {
    const coin = InspectorNetworkChoice.coin(selected);
    return rows.filter(
      ([label]) =>
        (coin.specialTransactions || !DASH_ONLY_ROWS.has(label)) &&
        (coin.witness !== "none" || !WITNESS_ONLY_ROWS.has(label)) &&
        (coin.relativeLocks || label !== "Relative locktime"),
    );
  }

  function previousTransactionDetails(
    transaction: import("./psbt.js").ParsedTransaction,
    chain: PsbtChain,
    selectedNetwork: PsbtNetwork,
    referencedVout: number,
  ): HTMLDetailsElement {
    const details = document.createElement("details");
    details.className = "previous-transaction-details";
    const heading = document.createElement("summary");
    heading.textContent = "Complete previous transaction · non-witness UTXO";
    details.append(
      heading,
      detailRows(
        coinRows(
          [
            ["Transaction ID", parsedTransactionId(transaction)],
            ["Version", transaction.displayVersion.toString()],
            ["Dash transaction type", specialTypeText(transaction.dashType, chain)],
            ["Serialized size", `${transaction.raw.length} bytes`],
            ["Witness serialization", transaction.hasWitness ? "Present" : "Not present"],
            ["Inputs", transaction.inputs.length.toString()],
            ["Outputs", transaction.outputs.length.toString()],
            ["Locktime", transaction.lockTime.toString()],
            [
              "Special payload",
              transaction.extraPayload === null ? "None" : bytesToHex(transaction.extraPayload),
            ],
          ],
          chain,
        ),
      ),
    );
    transaction.inputs.forEach((input, index) => {
      const card = document.createElement("article");
      card.className = "previous-transaction-item";
      const scriptSig = describePreviousScriptSig(input.scriptSig, chain, selectedNetwork);
      const scriptRows: [string, string][] = [
        ["Previous output", `${input.txid}:${input.vout}`],
        ["Sequence", `0x${input.sequence.toString(16).padStart(8, "0")} (${input.sequence})`],
      ];
      if (scriptSig.signature !== null) {
        scriptRows.push(
          ["Previous transaction signature", scriptSig.signature],
          ["Signature hash", scriptSig.signatureHash ?? "Unknown"],
          ["Public key", scriptSig.publicKey ?? "—"],
        );
      } else {
        scriptSig.pushes.forEach((push, pushIndex) =>
          scriptRows.push([`Pushed item ${pushIndex + 1}`, push]),
        );
      }
      scriptRows.push(
        ["scriptSig ASM", scriptSig.asm],
        ["Raw scriptSig", scriptSig.raw.length === 0 ? "Empty" : scriptSig.raw],
      );
      card.append(
        textElement("h5", "", `Previous transaction input ${index}`),
        detailRows(scriptRows),
      );
      details.append(card);
    });
    transaction.outputs.forEach((output, index) => {
      const card = document.createElement("article");
      card.className = `previous-transaction-item${index === referencedVout ? " referenced-previous-output" : ""}`;
      card.append(
        textElement(
          "h5",
          "",
          `Previous transaction output ${index}${index === referencedVout ? " · referenced by current input" : ""}`,
        ),
        detailRows(transactionOutputRows(output, chain, selectedNetwork)),
      );
      details.append(card);
    });
    details.append(detailRows([["Raw transaction", bytesToHex(transaction.raw)]]));
    return details;
  }

  function v2OutputScript(parsed: ParsedPsbt, index: number): Uint8Array | null {
    if (parsed.transaction !== null) return parsed.transaction.outputs[index]?.script ?? null;
    return (
      parsed.outputs[index]?.find((item) => item.type === 4n && item.keyData.length === 0)?.value ??
      null
    );
  }

  function renderMaps(
    title: string,
    scope: "global" | "input" | "output",
    maps: readonly (readonly import("./psbt.js").PsbtPair[])[],
    chain: PsbtChain,
    selectedNetwork: PsbtNetwork,
  ): HTMLElement {
    const section = document.createElement("section");
    section.className = "psbt-map-section";
    section.append(textElement("h3", "", title));
    maps.forEach((map, index) => {
      const details = document.createElement("details");
      const containsPassthrough = map.some((item) =>
        pairName(scope, item.type, chain).startsWith("Unknown"),
      );
      if (maps.length === 1 || containsPassthrough) details.open = true;
      const heading = document.createElement("summary");
      heading.textContent =
        scope === "global"
          ? `${map.length} key-value records`
          : `${scope === "input" ? "Input" : "Output"} ${index} · ${map.length} records`;
      details.append(heading);
      if (map.length === 0) {
        details.append(textElement("p", "field-note", "No PSBT metadata supplied."));
        section.append(details);
        return;
      }
      const table = document.createElement("div");
      table.className = "psbt-map-table";
      for (const item of map) {
        const valueHex = bytesToHex(item.value);
        const rows: [string, string][] = [
          ["Field", pairName(scope, item.type, chain)],
          ["Type", `0x${item.type.toString(16)}`],
          ["Key data", item.keyData.length === 0 ? "—" : bytesToHex(item.keyData)],
          ["Value", valueHex.length === 0 ? "—" : valueHex],
        ];
        const interpretation = pairSummary(scope, item, chain);
        if (interpretation !== null) rows.splice(2, 0, ["Interpretation", interpretation]);
        const isInputScript = scope === "input" && (item.type === 0x04n || item.type === 0x05n);
        const isOutputScript = scope === "output" && (item.type === 0x00n || item.type === 0x01n);
        if ((isInputScript || isOutputScript) && !isUnsupportedField(chain, scope, item.type)) {
          try {
            const decoded = decodeScript(
              bytesToHex(item.value),
              chain,
              selectedNetwork,
              "spending",
            );
            rows.splice(
              2,
              0,
              ["Recognized script policy", decoded.inferredPolicy],
              ["Script ASM", decoded.asm],
            );
          } catch (error) {
            rows.splice(2, 0, [
              "Script decoding error",
              error instanceof Error ? error.message : String(error),
            ]);
          }
        }
        table.append(detailRows(rows));
      }
      details.append(table);
      section.append(details);
    });
    return section;
  }

  /**
   * A card of the result: a titled block, or with `fold` a block that opens on its summary, open
   * from the start where `open`.
   */
  function resultCard(
    className: string,
    title: string,
    fold: { open: boolean; note: string } | null,
  ) {
    if (fold === null) {
      const card = document.createElement("article");
      card.className = className;
      card.append(textElement("h4", "", title));
      return card;
    }
    const card = document.createElement("details");
    card.className = `${className} folded-result-card`;
    card.open = fold.open;
    // The heading stays a heading inside its summary, for heading navigation.
    const summary = document.createElement("summary");
    summary.append(textElement("h4", "", `${title} · ${fold.note}`));
    card.append(summary);
    return card;
  }

  /** @help inspector-psbt-verification-matrix */
  function verificationMatrix(
    title: string,
    checks: readonly import("./psbt.js").PsbtVerificationCheck[],
    fold: boolean,
  ): HTMLElement {
    const summary = summarizeChecks(checks);
    const card = resultCard(
      "psbt-entry-card verification-card",
      title,
      fold ? { open: summary.needsLook, note: summary.counts } : null,
    );
    const table = document.createElement("div");
    table.className = "verification-matrix";
    const row = (relationship: string, status: string, statusClass: string, detail: string) => {
      const line = document.createElement("div");
      line.className = `verification-row verification-${statusClass}`;
      line.append(
        textElement("span", "verification-relationship", relationship),
        textElement("strong", "verification-status", status),
        textElement("span", "verification-detail", detail),
      );
      table.append(line);
    };
    for (const check of summary.shown)
      row(
        check.relationship,
        check.status === "not-verified"
          ? "Not verified"
          : check.status === "failed"
            ? "Failed"
            : "Internally verified",
        check.status,
        check.detail,
      );
    // The checks that do not apply say so once, by name.
    if (summary.notApplicable.length > 0)
      row(
        "Not applicable",
        "N/A",
        "not-applicable",
        `${summary.notApplicable.join(", ")}: nothing in this PSBT to check.`,
      );
    card.append(table);
    return card;
  }

  function inputMapCount(parsed: ParsedPsbt, types: readonly bigint[]): number {
    const registry = new PsbtFieldRegistry(parsed.chain);
    return parsed.inputs.filter((map) =>
      registry.interpreted(map, "input").some((item) => types.includes(item.type)),
    ).length;
  }

  function signingState(parsed: ParsedPsbt): string {
    const finalized = inputMapCount(parsed, [0x07n, 0x08n]);
    if (parsed.inputs.length > 0 && finalized === parsed.inputs.length)
      return "Final scripts supplied for all inputs";
    const signed = inputMapCount(parsed, [0x02n, 0x07n, 0x08n, 0x13n, 0x14n, 0x1cn]);
    if (signed > 0)
      return `Signature or final-script data supplied for ${signed}/${parsed.inputs.length} inputs`;
    return "Unsigned · no signatures or final scripts supplied";
  }

  function utxoState(parsed: ParsedPsbt): string {
    const known = parsed.inputValues.filter((value) => value !== null).length;
    if (known === 0) return `Missing for all ${parsed.inputs.length} inputs`;
    if (known === parsed.inputs.length) return `Supplied for all ${parsed.inputs.length} inputs`;
    return `Supplied for ${known}/${parsed.inputs.length} inputs`;
  }

  function signerMetadata(parsed: ParsedPsbt): string {
    const origins = inputMapCount(parsed, [0x06n, 0x16n]);
    return origins === 0
      ? "No BIP32 key origins supplied; an external signer may still recognize its keys independently"
      : `BIP32 key origins supplied for ${origins}/${parsed.inputs.length} inputs`;
  }

  function passthroughFieldCount(parsed: ParsedPsbt): number {
    const count = (
      scope: "global" | "input" | "output",
      maps: readonly (readonly import("./psbt.js").PsbtPair[])[],
    ) =>
      maps.reduce(
        (total, map) =>
          total +
          map.filter((item) => pairName(scope, item.type, parsed.chain).startsWith("Unknown"))
            .length,
        0,
      );
    return (
      count("global", [parsed.global]) +
      count("input", parsed.inputs) +
      count("output", parsed.outputs)
    );
  }

  function outputAsm(script: Uint8Array, chain: PsbtChain, network: PsbtNetwork): string {
    try {
      return decodeScript(bytesToHex(script), chain, network, "script-pubkey").asm;
    } catch (error) {
      return `Unable to decode ASM: ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  /**
   * @help inspector-psbt-signing-commitments
   * @help inspector-psbt-transaction
   */
  // oxlint-disable-next-line max-lines-per-function -- part of the page factory below, split with it after 0.2.0
  function render(parsed: ParsedPsbt): void {
    const selectedNetwork = network();
    const knownInputCount = parsed.inputValues.filter((value) => value !== null).length;
    const passthroughFields = passthroughFieldCount(parsed);
    results.hidden = false;
    summary.replaceChildren(
      stat("Chain parser", InspectorNetworkChoice.coin(parsed.chain).psbtFormat),
      stat("PSBT version", `v${parsed.version}`),
      stat("Inputs", parsed.inputs.length.toString()),
      stat("Outputs", parsed.outputs.length.toString()),
      stat("Supplied input values", `${knownInputCount}/${parsed.inputs.length}`),
      stat("Signing state", signingState(parsed)),
      stat("UTXO information", utxoState(parsed)),
      stat("Signer metadata", signerMetadata(parsed)),
      stat(
        "Unknown / passthrough fields",
        passthroughFields === 0
          ? "None"
          : `${passthroughFields} record(s) preserved in the decoded maps · expand Raw / advanced PSBT maps`,
      ),
    );
    const cards: HTMLElement[] = [];
    cards.push(
      textElement("h3", "psbt-subheading", "Transaction accounting"),
      textElement(
        "p",
        "field-note",
        "Amounts come from supplied UTXOs. This inspection does not verify blockchain inclusion, every script commitment, or transaction signatures.",
      ),
      detailRows([
        [
          "Supplied input total",
          knownInputCount === parsed.inputs.length
            ? amount(
                parsed.inputValues.reduce<bigint>((total, value) => total + (value ?? 0n), 0n),
                parsed.chain,
              )
            : `Unavailable · values missing for ${parsed.inputs.length - knownInputCount} input(s)`,
        ],
        [
          "Output total",
          amount(
            parsed.outputValues.reduce((total, value) => total + value, 0n),
            parsed.chain,
          ),
        ],
        [
          "Fee from supplied UTXOs (not chain-verified)",
          parsed.fee === null
            ? `Unavailable · ${feeUnavailableReason(parsed.inputs.length)}`
            : parsed.fee < 0n
              ? `Negative · the outputs exceed the supplied inputs by ${amount(-parsed.fee, parsed.chain)}`
              : amount(parsed.fee, parsed.chain),
        ],
        ["Fee / current unsigned size", unsignedFeeRateEstimate(parsed)],
      ]),
    );
    // Many inputs fold their blocks; the ones that need a look stay open.
    const folded = parsed.inputs.length > FOLD_INPUTS_ABOVE;
    cards.push(
      textElement("h3", "psbt-subheading", "Verification matrix"),
      textElement(
        "p",
        "field-note",
        "Verified means this offline inspector checked the stated relationship against data inside this PSBT. It does not prove blockchain inclusion or validate signatures.",
      ),
      verificationMatrix("Global PSBT checks", parsed.globalVerification, false),
      ...parsed.inputVerification.map((checks, index) =>
        verificationMatrix(`Input ${index} checks`, checks, folded),
      ),
    );
    cards.push(
      textElement("h3", "psbt-subheading", "Signing commitments / transaction mutability"),
      textElement(
        "p",
        "field-note",
        "This explains what each input signature would commit under the requested sighash. It does not verify a signature or predict every node policy.",
      ),
      ...parsed.inputs.map((_map, index) => {
        const analysis = analyzeInputSigning(parsed, index);
        const card = resultCard(
          "psbt-entry-card signing-commitment-card",
          `Input ${index}`,
          folded ? { open: analysis.sighash.unusual, note: analysis.sighash.label } : null,
        );
        if (analysis.sighash.unusual)
          card.append(
            textElement("p", "signing-policy-warning", "⚠ Unusual or inconsistent signing policy"),
          );
        card.append(
          detailRows(
            coinRows(
              [
                ["Signature", analysis.signature],
                ["Signature protocol", analysis.protocol],
                ["Sighash", analysis.sighash.label],
                ...commitmentRows(analysis.sighash),
                ["RBF", analysis.rbf],
                ["Locktime", analysis.locktime],
                ["Relative locktime", analysis.relativeLocktime],
              ],
              parsed.chain,
            ),
          ),
        );
        return card;
      }),
    );
    // A PSBT v0 carries its unsigned transaction; a PSBT v2 has the one BIP370 builds from its
    // records, and none when its inputs' required locks cannot be met together.
    const unsigned = parsed.transaction ?? v2UnsignedTransaction(parsed);
    if (unsigned !== null) {
      cards.push(
        textElement(
          "h3",
          "psbt-subheading",
          parsed.transaction === null ? "Unsigned transaction (PSBT v2)" : "Unsigned transaction",
        ),
      );
      const serializedSize = unsigned.raw.length;
      cards.push(
        detailRows(
          coinRows(
            [
              // Dash Core's txid: the double SHA-256 of the serialisation, payload included, but for an
              // asset unlock of payload version 2, whose txid leaves out its quorum signing info.
              ["Transaction ID", parsedTransactionId(unsigned)],
              ["Serialized size", `${serializedSize} bytes`],
              ["Virtual size", `${serializedSize} vB (unsigned transaction has no witness data)`],
              ["Weight", `${serializedSize * 4} WU`],
              ["Transaction version", unsigned.displayVersion.toString()],
              ["Dash transaction type", specialTypeText(unsigned.dashType, parsed.chain)],
              ["Witness serialization", unsigned.hasWitness ? "Present" : "Not present"],
              ["Locktime", unsigned.lockTime.toString()],
              [
                "Special payload",
                unsigned.extraPayload === null ? "None" : bytesToHex(unsigned.extraPayload),
              ],
            ],
            parsed.chain,
          ),
        ),
      );
    } else cards.push(textElement("h3", "psbt-subheading", "Inputs and outputs (PSBT v2)"));
    // Each input's outpoint and sequence: from the v0 transaction, or from a v2 input's records.
    inputOutpoints(parsed).forEach((input, index) => {
      const card = document.createElement("article");
      card.className = "psbt-entry-card";
      card.append(
        textElement("h4", "", `Input ${index}`),
        detailRows([
          ["Previous output", `${input.txid}:${input.vout}`],
          ["Sequence", `0x${input.sequence.toString(16).padStart(8, "0")} (${input.sequence})`],
          [
            "Input value",
            parsed.inputValues[index] === null || parsed.inputValues[index] === undefined
              ? "Not supplied"
              : amount(parsed.inputValues[index], parsed.chain),
          ],
        ]),
      );
      const suppliedUtxo = parsed.inputUtxos[index];
      if (suppliedUtxo !== null && suppliedUtxo !== undefined) {
        card.append(
          referencedOutputDetails(input.vout, suppliedUtxo, parsed.chain, selectedNetwork),
        );
        if (suppliedUtxo.previousTransaction !== null) {
          card.append(
            previousTransactionDetails(
              suppliedUtxo.previousTransaction,
              parsed.chain,
              selectedNetwork,
              input.vout,
            ),
          );
        }
      }
      cards.push(card);
    });
    parsed.outputValues.forEach((value, index) => {
      const script = v2OutputScript(parsed, index);
      const card = document.createElement("article");
      card.className = "psbt-entry-card psbt-output-card";
      const rows: [string, string][] =
        script === null
          ? [
              ["Amount", amount(value, parsed.chain)],
              ["Type", "Script not supplied"],
              ["Address", "—"],
              ["scriptPubKey ASM", "—"],
              ["scriptPubKey", "—"],
            ]
          : transactionOutputRows({ value, script }, parsed.chain, selectedNetwork);
      card.append(textElement("h4", "", `Output ${index}`), detailRows(rows));
      cards.push(card);
    });
    transactionDetails.replaceChildren(...cards);
    mapDetails.replaceChildren(
      renderMaps("Global map", "global", [parsed.global], parsed.chain, selectedNetwork),
      renderMaps("Input maps", "input", parsed.inputs, parsed.chain, selectedNetwork),
      renderMaps("Output maps", "output", parsed.outputs, parsed.chain, selectedNetwork),
    );
    const advancedMaps = mapDetails.closest<HTMLDetailsElement>("details");
    if (advancedMaps !== null) advancedMaps.open = passthroughFields > 0;
  }

  // A shown decode belongs to the PSBT, chain and network now selected: an edit of any of them
  // retires it, as the Script decoder does (R62 L-1).
  function retire(): void {
    results.hidden = true;
    errorBox.hidden = true;
    errorBox.textContent = "";
    summary.replaceChildren();
    transactionDetails.replaceChildren();
    mapDetails.replaceChildren();
  }

  function inspect(): void {
    retire();
    try {
      render(parsePsbt(psbtInput.value, chain()));
    } catch (error) {
      errorBox.textContent = error instanceof Error ? error.message : String(error);
      errorBox.hidden = false;
    }
  }

  inspectButton.addEventListener("click", inspect);
  // The tab's Clear and Clear all (ClearButtons), after the tab's fields went back.
  WipeRegistry.of(document).register(results, () => {
    psbtInput.value = "";
    retire();
  });
  psbtInput.addEventListener("input", retire);
  networkSelect.addEventListener("change", retire);
  chainSelect.addEventListener("change", () => {
    retire();
    syncNetworkChoice(chainSelect, networkSelect);
  });
  syncNetworkChoice(chainSelect, networkSelect);
}
