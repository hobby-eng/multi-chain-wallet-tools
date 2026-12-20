// What the Orchard boundary does with the page's commands, apart from its document: it decides
// what the page may know of the fields (field-values.ts), answers the commands, and runs the
// Orchard work. While a person types, the page learns only the fields' kinds; a scope's values
// cross only when a lookup starts, after the scope's whole text passed its screen. The frame entry
// (orchard-boundary-frame.ts) gives it the fields, the ports and the lookup checks of the build's
// coins; a test gives it fakes of the fields and the ports.
import type { ViewerNetwork } from "@ckd/dash-network/types.js";
import {
  isPrivateMaterialError,
  PrivateMaterialError,
} from "@ckd/secret-boundary/private-material-error.js";
import { canonicalCoreHashText } from "@ckd/dash-network/core-hash-lookup-input.js";
import {
  assertBatchSize,
  assertLookupTextSize,
  distinctViewerBatchInputs,
  type ViewerBatchInput,
} from "./batch.js";
import type { OrchardScanView } from "./dash-orchard-activity.js";
import {
  fieldSummary,
  keepsEveryValue,
  screenLookupText,
  type FieldValues,
} from "./field-values.js";
import {
  boundedMessage,
  SINGLE_INPUT_ID,
  type BoundaryEvent,
  type FieldRoute,
  type OrchardViewCall,
  type PageCommand,
  type QueryBatchEntry,
  type QueryFieldValue,
} from "./orchard-boundary-protocol.js";
import type { KeptValue, OrchardBoundaryRuntime } from "./orchard-boundary-runtime.js";
import type { QueryScope } from "./query-fields.js";

/** The distinct lines of a batch: one hash lookup typed in two spellings is one lookup. */
function batchInputs(text: string): ViewerBatchInput[] {
  return distinctViewerBatchInputs(text, canonicalCoreHashText);
}

/** The boundary's two fields: their text, emptied on Clear and presented as the page says. */
export interface BoundaryFields {
  single(): string;
  batch(): string;
  clear(): void;
  present(command: Extract<PageCommand, { type: "present" }>): void;
}

export class OrchardBoundarySession {
  readonly #fields: BoundaryFields;
  readonly #runtime: OrchardBoundaryRuntime;
  readonly #values: FieldValues;
  readonly #post: (event: BoundaryEvent) => void;
  // No route until the page names one: until then every value stays inside.
  #route: FieldRoute | null = null;
  #network: ViewerNetwork = "mainnet";
  /**
   * Each text now in the fields read under the current route, by field (a batch line passes the
   * batch's own checks too), so that a keystroke checks only what changed; emptied when the route
   * changes.
   */
  #known = knownValues();

  constructor(
    fields: BoundaryFields,
    runtime: OrchardBoundaryRuntime,
    values: FieldValues,
    post: (event: BoundaryEvent) => void,
  ) {
    this.#fields = fields;
    this.#runtime = runtime;
    this.#values = values;
    this.#post = post;
  }

  /**
   * Tells the page what it may know of the fields while they are typed: each field's kind, an
   * Orchard value's shape and an Identity lookup's kind, the batch's distinct lines. No value.
   */
  publishInput(): void {
    const single = this.#fields.single();
    const lines = batchInputs(this.#fields.batch());
    const previous = this.#known;
    this.#known = knownValues();
    const valueOf = (scope: QueryScope, text: string): QueryFieldValue => {
      const known = previous[scope].get(text) ?? this.#valueOf(scope, text);
      this.#known[scope].set(text, known);
      return known;
    };
    this.#post({
      type: "input",
      single:
        single.trim() === "" ? null : fieldSummary(this.#route, single, valueOf("single", single)),
      batch: {
        lines: lines.length,
        orchard: lines.some(({ value }) => valueOf("batch", value).kind === "orchard"),
      },
    });
  }

  /** Asks the page to run the query, as Enter in a field of the page's form would. */
  submit(): void {
    this.publishInput();
    this.#post({ type: "submit" });
  }

  /** Answers one command of the page; a scan answers when it ends. */
  async handle(command: PageCommand): Promise<void> {
    switch (command.type) {
      case "present":
        this.#fields.present(command);
        return;
      case "route":
        // Leaving the Advanced Orchard type empties the fields first, so that no value typed as a
        // key (an OVK's 64 hex among them) is ever checked as a public one, whoever asks.
        if (keepsEveryValue(this.#route) && !keepsEveryValue(command.route)) this.#fields.clear();
        this.#route = command.route;
        this.#network = command.network;
        this.#known = knownValues();
        this.publishInput();
        return;
      case "settle":
        this.publishInput();
        this.#post({ type: "settled", id: command.id });
        return;
      case "self-test":
        this.#post({ type: "self-tested", id: command.id, ...this.#runtime.selfTest() });
        return;
      case "clear":
        this.#runtime.release();
        this.#clearFields();
        return;
      case "cancel":
      case "release":
        // The boundary ends the keys' lifetime itself: a cancelled prepare or scan keeps none, and
        // a scan still running with them stops at its next step.
        this.#runtime.release();
        return;
      case "prepare":
        this.#prepare(command);
        return;
      case "scan":
        await this.#scan(command);
        return;
    }
  }

  /**
   * `text`, typed in `scope`, read under the current route, from the texts already read there where
   * it is one of them.
   */
  #valueOf(scope: QueryScope, text: string): QueryFieldValue {
    return (
      this.#known[scope].get(text) ?? this.#values.classify(this.#route, this.#network, text, scope)
    );
  }

  /** Whether `value` is Orchard input under the current route, which a prepare opens as a key. */
  #isOrchard(scope: QueryScope, value: string): boolean {
    return this.#valueOf(scope, value).kind === "orchard";
  }

  /** The values of `scope` as the page may see them; none of the other scope. */
  #scopeValues(scope: QueryScope): {
    single: QueryFieldValue | null;
    batch: QueryBatchEntry[];
  } {
    if (scope === "single") {
      const single = this.#fields.single();
      return { single: single.trim() === "" ? null : this.#valueOf(scope, single), batch: [] };
    }
    return {
      single: null,
      batch: batchInputs(this.#fields.batch()).map(({ id, line, value }) => ({
        ...this.#valueOf(scope, value),
        id,
        line,
      })),
    };
  }

  #keptValues(scope: QueryScope): KeptValue[] {
    if (scope === "single") {
      const single = this.#fields.single();
      return this.#isOrchard(scope, single) ? [{ input: SINGLE_INPUT_ID, value: single }] : [];
    }
    return batchInputs(this.#fields.batch())
      .filter(({ value }) => this.#isOrchard(scope, value))
      .map(({ id, value }) => ({ input: id, value }));
  }

  #clearFields(): void {
    this.#fields.clear();
    this.publishInput();
  }

  #fail(id: string, cause: unknown): void {
    this.#post({
      type: "failed",
      id,
      message: boundedMessage(cause),
      privateMaterial: isPrivateMaterialError(cause),
      aborted: cause instanceof DOMException && cause.name === "AbortError",
    });
  }

  /**
   * Starts a lookup of the command's scope. The keys of the lookup before are released first, so
   * that a lookup refused here stops a scan still running with them. Then the scope's whole text
   * passes the screen of the type the fields are read as (never one the page names), a batch its
   * size limit, and no value of the scope may be one that its type's check refuses as private
   * material; then the kept values open as keys, and only then do the scope's values cross, in the
   * answer.
   */
  #prepare(command: Extract<PageCommand, { type: "prepare" }>): void {
    try {
      this.#runtime.release();
      const { scope } = command;
      const text = scope === "batch" ? this.#fields.batch() : this.#fields.single();
      // A text longer than the screen reads is refused first; it crosses no value either.
      assertLookupTextSize(text, scope);
      screenLookupText(this.#route, text);
      if (scope === "batch") assertBatchSize(batchInputs(text));
      const values = this.#scopeValues(scope);
      // A line refused as private material fails the whole lookup, as a field does: its message
      // says that the text was erased.
      const refusal = [values.single, ...values.batch].find(
        (value) => value?.kind === "refused" && value.privateMaterial,
      );
      if (refusal?.kind === "refused") throw new PrivateMaterialError(refusal.message);
      const result = this.#runtime.prepare(
        this.#keptValues(scope),
        command.mode,
        command.network,
        scope,
      );
      this.#post({ type: "prepared", id: command.id, ...result, ...values });
    } catch (cause) {
      // Private material is erased where it was typed, as the page erases its own fields.
      if (isPrivateMaterialError(cause)) this.#clearFields();
      this.#fail(command.id, cause);
    }
  }

  async #scan(command: Extract<PageCommand, { type: "scan" }>): Promise<void> {
    try {
      const view = this.#remoteView(command.id);
      if (command.scope === "single") {
        await this.#runtime.scanSingle(command.network, view);
        this.#post({ type: "scanned", id: command.id, complete: true, snapshots: [] });
      } else {
        const outcome = await this.#runtime.scanBatch(
          command.network,
          view,
          command.diagnostics,
          (refusal) => this.#post({ type: "key-failed", id: command.id, refusal }),
        );
        this.#post({ type: "scanned", id: command.id, ...outcome });
      }
    } catch (cause) {
      this.#fail(command.id, cause);
    }
  }

  /** The page's view, reached by one message per step of the scan. */
  #remoteView(id: string): OrchardScanView {
    const call = (step: OrchardViewCall): void => this.#post({ type: "view", id, call: step });
    return {
      setStatus: (text) => call({ method: "setStatus", text }),
      setDiagnosticDetail: (text) => call({ method: "setDiagnosticDetail", text }),
      setDiagnosticProof: (text) => call({ method: "setDiagnosticProof", text }),
      setDiagnosticRemoteTime: (value) => call({ method: "setDiagnosticRemoteTime", value }),
      addRemoteDuration: (ms) => call({ method: "addRemoteDuration", ms }),
      addLocalDuration: (ms) => call({ method: "addLocalDuration", ms }),
      recordRequest: () => call({ method: "recordRequest" }),
      updateTiming: () => call({ method: "updateTiming" }),
      renderShielded: (snapshot) => call({ method: "renderShielded", snapshot }),
      finishDiagnostics: (text) => call({ method: "finishDiagnostics", text }),
      failDiagnostics: (text) => call({ method: "failDiagnostics", text }),
    };
  }
}

/** No text read yet, in either field. */
function knownValues(): Record<QueryScope, Map<string, QueryFieldValue>> {
  return { single: new Map(), batch: new Map() };
}
