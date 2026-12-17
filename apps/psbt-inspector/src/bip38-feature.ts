import { defined } from "@ckd/core/defined.js";
import { SecretToggle } from "@ckd/ui/secret-toggle.js";
import { installTabs } from "@ckd/ui/tabs.js";
import { UiEventScope } from "@ckd/ui/ui-event-scope.js";
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import { OwnedConcealedText } from "@ckd/ui/owned-concealed-text.js";
import { Bip38Batch } from "./bip38-batch.js";
import type { Bip38Decryption } from "./bip38-decryptor.js";
import type { Bip38Encryption } from "./bip38-encryptor.js";
import { Bip38EncryptionResults } from "./bip38-encryption-results.js";
import { Bip38Input } from "./bip38-input.js";
import { Bip38Results } from "./bip38-results.js";
import { required, syncNetworkChoice } from "./ui-common.js";

/** What a workflow's cards offer the controller: Bip38Results and Bip38EncryptionResults. */
interface Bip38ResultView<T> {
  success(position: number, value: T): void;
  failure(position: number, cause: unknown): void;
  clear(): void;
  dispose(): void;
  /** Hides the cards' secrets, where they have any, and their Show button toggles them. */
  conceal?(): void;
  toggle?(): void;
}

/** One sub-tab of the BIP38 tab: its fields, its words and its batches. */
export interface Bip38Workflow<T> {
  readonly ids: {
    readonly chain: string;
    readonly network: string;
    readonly keys: string;
    /** The Show button of a key field that holds private keys, concealed until it is pressed. */
    readonly toggleKeys?: string;
    readonly password: string;
    readonly togglePassword: string;
    /** A second password field that must match the first, where the workflow has one. */
    readonly repeat?: string;
    readonly action: string;
    readonly error: string;
    readonly progress: string;
    readonly results: string;
    readonly list: string;
    readonly toggleResult?: string;
  };
  readonly words: {
    /** The refusal of a failure whose cause is no known refusal. */
    readonly fallback: "failed" | "encryptFailed";
    readonly action: string;
    readonly running: string;
    readonly progress: string;
    readonly done: string;
  };
  batch(
    text: string,
    password: string,
    repeat: string,
    chain: string,
    network: string,
  ): Bip38Batch<T>;
  results(
    list: HTMLElement,
    toggle: HTMLButtonElement | undefined,
    onError: (cause: unknown) => void,
  ): Bip38ResultView<T>;
}

export const BIP38_DECRYPTION: Bip38Workflow<Bip38Decryption> = {
  ids: {
    chain: "bip38-chain",
    network: "bip38-network",
    keys: "bip38-encrypted-key",
    password: "bip38-password",
    togglePassword: "toggle-bip38-password",
    action: "decrypt-bip38",
    error: "bip38-error",
    progress: "bip38-progress",
    results: "bip38-results",
    list: "bip38-result-list",
    toggleResult: "toggle-bip38-result",
  },
  words: {
    fallback: "failed",
    action: "Decrypt keys",
    running: "Decrypting…",
    progress: "Decrypting",
    done: "recovered",
  },
  batch: (text, password, _repeat, chain, network) =>
    Bip38Batch.decryption(text, password, chain, network),
  results: (list, toggle, onError) => new Bip38Results(list, defined(toggle), onError),
};

export const BIP38_ENCRYPTION: Bip38Workflow<Bip38Encryption> = {
  ids: {
    chain: "bip38-encrypt-chain",
    network: "bip38-encrypt-network",
    keys: "bip38-plain-keys",
    toggleKeys: "toggle-bip38-plain-keys",
    password: "bip38-encrypt-password",
    togglePassword: "toggle-bip38-encrypt-password",
    repeat: "bip38-encrypt-repeat",
    action: "encrypt-bip38",
    error: "bip38-encrypt-error",
    progress: "bip38-encrypt-progress",
    results: "bip38-encrypt-results",
    list: "bip38-encrypt-result-list",
  },
  words: {
    fallback: "encryptFailed",
    action: "Encrypt keys",
    running: "Encrypting…",
    progress: "Encrypting",
    done: "encrypted",
  },
  batch: (text, password, repeat, chain, network) =>
    Bip38Batch.encryption(text, password, repeat, chain, network),
  results: (list, _toggle, onError) => new Bip38EncryptionResults(list, onError),
};

/** Translates one sub-tab's fields into owned requests and publishes only current completions. */
export class Bip38Feature<T> implements Disposable {
  readonly #workflow: Bip38Workflow<T>;
  readonly #ui: {
    readonly chain: HTMLSelectElement;
    readonly network: HTMLSelectElement;
    readonly keys: HTMLTextAreaElement;
    readonly toggleKeys: HTMLButtonElement | undefined;
    readonly password: HTMLInputElement;
    readonly togglePassword: HTMLButtonElement;
    readonly repeat: HTMLInputElement | undefined;
    readonly action: HTMLButtonElement;
    readonly error: HTMLElement;
    readonly progress: HTMLElement;
    readonly results: HTMLElement;
    readonly toggleResult: HTMLButtonElement | undefined;
  };
  readonly #events = new UiEventScope((cause) => this.#failure(cause));
  /** The wipe that the BIP38 tab's Clear and Clear all run, released with the feature. */
  #wipe: Disposable | undefined;
  /** Shows the typed password, and its repetition where the workflow has one, together. */
  readonly #passwordToggle: SecretToggle;
  /** Shows a key field that holds private keys. */
  readonly #keysToggle: SecretToggle | undefined;
  /** The private keys while their field is concealed: the field then holds dots only. */
  readonly #ownedKeys: OwnedConcealedText | undefined;
  readonly #results: Bip38ResultView<T>;
  #revision = 0;
  #batch: Bip38Batch<T> | undefined;
  #running = false;
  #queued: { readonly batch: Bip38Batch<T>; readonly revision: number } | undefined;
  #disposed = false;
  #completion = Promise.resolve();

  constructor(workflow: Bip38Workflow<T>) {
    this.#workflow = workflow;
    const { ids } = workflow;
    this.#ui = {
      chain: required<HTMLSelectElement>(ids.chain),
      network: required<HTMLSelectElement>(ids.network),
      keys: required<HTMLTextAreaElement>(ids.keys),
      toggleKeys:
        ids.toggleKeys === undefined ? undefined : required<HTMLButtonElement>(ids.toggleKeys),
      password: required<HTMLInputElement>(ids.password),
      togglePassword: required<HTMLButtonElement>(ids.togglePassword),
      repeat: ids.repeat === undefined ? undefined : required<HTMLInputElement>(ids.repeat),
      action: required<HTMLButtonElement>(ids.action),
      error: required<HTMLElement>(ids.error),
      progress: required<HTMLElement>(ids.progress),
      results: required<HTMLElement>(ids.results),
      toggleResult:
        ids.toggleResult === undefined ? undefined : required<HTMLButtonElement>(ids.toggleResult),
    };
    const { keys, toggleKeys, password, repeat } = this.#ui;
    this.#passwordToggle = new SecretToggle(
      this.#ui.togglePassword,
      { subject: repeat === undefined ? "password" : "both password fields", short: true },
      (revealed) => {
        for (const field of [password, repeat])
          if (field !== undefined) field.type = revealed ? "text" : "password";
      },
    );
    // The page's ConcealedFields may own the field already (its class conceals it): one owner only.
    const ownedKeys =
      toggleKeys === undefined
        ? undefined
        : (OwnedConcealedText.adopt(keys, true) ?? new OwnedConcealedText(keys));
    this.#ownedKeys = ownedKeys;
    this.#keysToggle =
      toggleKeys === undefined || ownedKeys === undefined
        ? undefined
        : new SecretToggle(toggleKeys, { subject: "private keys", short: true }, (revealed) => {
            keys.classList.toggle("concealed", !revealed);
            ownedKeys.concealed = !revealed;
          });
    this.#results = workflow.results(
      required<HTMLElement>(ids.list),
      this.#ui.toggleResult,
      (cause) => this.#failure(cause),
    );
    try {
      this.#bind();
      syncNetworkChoice(this.#ui.chain, this.#ui.network);
    } catch (cause) {
      this.dispose();
      throw cause;
    }
  }

  #bind(): void {
    this.#events.listen(this.#ui.action, "click", () => this.#start());
    // The Clear tab of the BIP38 heading and Clear all (ClearButtons) clear both sub-tabs: each
    // workflow registers its wipe, which runs after the tab's fields went back.
    this.#wipe = WipeRegistry.of(document).register(this.#ui.results, () => this.#clear());
    const { toggleResult, toggleKeys } = this.#ui;
    if (toggleResult !== undefined)
      this.#events.listen(toggleResult, "click", () => this.#results.toggle?.());
    const keysToggle = this.#keysToggle;
    if (toggleKeys !== undefined && keysToggle !== undefined)
      this.#events.listen(toggleKeys, "click", () => keysToggle.toggle());
    this.#events.listen(this.#ui.togglePassword, "click", () => this.#passwordToggle.toggle());
    for (const field of [
      this.#ui.keys,
      this.#ui.password,
      ...(this.#ui.repeat === undefined ? [] : [this.#ui.repeat]),
      this.#ui.network,
      this.#ui.chain,
    ])
      for (const type of ["input", "change"])
        this.#events.listen(field, type, () => this.#retire());
    this.#events.listen(this.#ui.chain, "change", () =>
      syncNetworkChoice(this.#ui.chain, this.#ui.network),
    );
    this.#events.listen(document, "visibilitychange", () => {
      if (document.visibilityState === "hidden") this.#conceal();
    });
    this.#events.listen(window, "blur", () => this.#conceal());
    // Wiped, not disposed: a page restored from the back-forward cache shows the same panel, whose
    // buttons must still work there (R68 build-text L-3). The wipe ends every run's publication and
    // empties the typed and the shown secrets, as a disposal does.
    this.#events.listen(window, "pagehide", () => this.wipe());
  }

  #conceal(): void {
    this.#passwordToggle.conceal();
    this.#keysToggle?.conceal();
    this.#results.conceal?.();
  }
  #failure(cause: unknown): void {
    if (this.#disposed) return;
    this.#ui.error.textContent = Bip38Input.message(cause, this.#workflow.words.fallback);
    this.#ui.error.hidden = false;
  }

  /** The fields' current values, as a batch reads and matches them. */
  #fields(): readonly [string, string, string, string, string] {
    return [
      this.#ownedKeys?.value ?? this.#ui.keys.value,
      this.#ui.password.value,
      this.#ui.repeat?.value ?? "",
      this.#ui.chain.value,
      this.#ui.network.value,
    ];
  }
  #matches(batch: Bip38Batch<T>): boolean {
    const [text, password, , chain, network] = this.#fields();
    return batch.matches(text, password, chain, network);
  }

  #retire(): void {
    this.#revision += 1;
    this.#queued?.batch.wipe();
    this.#queued = undefined;
    this.#batch?.wipe();
    this.#batch = undefined;
    this.#results.clear();
    this.#ui.results.hidden = true;
    this.#ui.error.hidden = true;
    this.#ui.progress.hidden = true;
    // The typed fields keep the visibility the person chose while typing; the cards hide again.
    this.#results.conceal?.();
  }

  #idle(): void {
    this.#ui.action.disabled = false;
    this.#ui.action.textContent = this.#workflow.words.action;
  }

  #clear(): void {
    this.#retire();
    this.#conceal();
    this.#ownedKeys?.clear();
    this.#ui.keys.value = "";
    this.#ui.password.value = "";
    if (this.#ui.repeat !== undefined) this.#ui.repeat.value = "";
    // A new explicit click can queue one request; it cannot start a second KDF in this sub-tab
    // (Decrypt and Encrypt each run their own).
    this.#idle();
  }

  #start(): void {
    if (this.#disposed) return;
    this.#retire();
    let batch: Bip38Batch<T> | undefined;
    try {
      batch = this.#workflow.batch(...this.#fields());
      const revision = this.#revision;
      if (this.#running) {
        this.#queued = { batch, revision };
        this.#ui.action.disabled = true;
        this.#ui.action.textContent = "Waiting for the preceding key…";
        return;
      }
      this.#launch(batch, revision);
    } catch (cause) {
      if (this.#queued?.batch === batch) this.#queued = undefined;
      batch?.wipe();
      this.#failure(cause);
    }
  }

  #launch(batch: Bip38Batch<T>, revision: number): void {
    try {
      this.#ui.action.disabled = true;
      this.#ui.action.textContent = this.#workflow.words.running;
      this.#ui.results.hidden = false;
      this.#batch = batch;
      this.#running = true;
      this.#completion = this.#run(batch, revision).catch((cause) => {
        if (!this.#disposed && revision === this.#revision) this.#failure(cause);
      });
    } catch (cause) {
      batch.wipe();
      this.#batch = undefined;
      this.#running = false;
      this.#failure(cause);
    }
  }

  #current(batch: Bip38Batch<T>, revision: number): boolean {
    if (this.#disposed || this.#batch !== batch || this.#revision !== revision) return false;
    if (this.#matches(batch)) return true;
    this.#retire();
    return false;
  }

  async #run(batch: Bip38Batch<T>, revision: number): Promise<void> {
    const { words } = this.#workflow;
    let succeeded = 0;
    let failed = 0;
    try {
      for (let index = 0; index < batch.count; index += 1) {
        if (!this.#current(batch, revision)) return;
        this.#ui.progress.textContent = `${words.progress} ${index + 1} of ${batch.count}…`;
        this.#ui.progress.hidden = false;
        try {
          const value = await batch.run(index);
          if (!this.#current(batch, revision)) return;
          this.#results.success(index + 1, value);
          succeeded += 1;
        } catch (cause) {
          if (!this.#current(batch, revision)) return;
          this.#results.failure(index + 1, cause);
          failed += 1;
        }
      }
      if (!this.#current(batch, revision)) return;
      this.#ui.password.value = "";
      if (this.#ui.repeat !== undefined) this.#ui.repeat.value = "";
      this.#passwordToggle.conceal();
      this.#keysToggle?.conceal();
      this.#ui.progress.textContent = `Finished ${batch.count} keys · ${succeeded} ${words.done}${failed === 0 ? "" : ` · ${failed} failed`}.`;
    } finally {
      try {
        batch.wipe();
      } finally {
        if (this.#batch === batch) this.#batch = undefined;
        this.#running = false;
        if (!this.#disposed) {
          this.#idle();
          this.#launchQueued();
        }
      }
    }
  }

  #launchQueued(): void {
    const queued = this.#queued;
    this.#queued = undefined;
    if (queued === undefined) return;
    if (queued.revision === this.#revision && this.#matches(queued.batch))
      this.#launch(queued.batch, queued.revision);
    else queued.batch.wipe();
  }

  /** Revokes publication and clears typed and displayed secret fields. */
  wipe(): void {
    this.#clear();
  }
  /** Lets a host wait for queued/in-flight KDF cleanup after revoking its publication. */
  async whenIdle(): Promise<void> {
    while (this.#running) await this.#completion;
  }
  /** Ends the page's result/listener lifetime; an in-flight library KDF may still finish privately. */
  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    try {
      this.wipe();
    } finally {
      try {
        this.#results.dispose();
      } finally {
        this.#events.dispose();
        this.#wipe?.[Symbol.dispose]();
      }
    }
  }
  [Symbol.dispose](): void {
    this.dispose();
  }
}

/** The BIP38 tab's two sub-tabs, Encrypt and Decrypt; every operation and listener has its owner. */
export function installBip38Feature(): void {
  installTabs(required("bip38-panel"), "[data-bip38-tab]", "[data-bip38-panel]");
  new Bip38Feature(BIP38_DECRYPTION);
  new Bip38Feature(BIP38_ENCRYPTION);
}
