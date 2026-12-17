import { combinedSelfTest } from "@ckd/verification/helpers.js";
import type { RuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";
import type { CryptoSelfTestReport } from "@ckd/self-test-types";
import { DerivedPrivateKey, type DerivedKeySource } from "@ckd/core/derived-private-key.js";
import { clearDerivationResult, DerivationSecrets } from "@ckd/core/secrets.js";
import { findDerivedAddresses } from "@ckd/recovery/address-search.js";
import type { WorkerMessage, WorkerRequest } from "./protocol.js";
import type { SilentPaymentResult } from "./silent-payment.js";
import type { Bip85RequestOptions, Bip85Result } from "@ckd/core/bip85-parameters.js";
import type { MessageSigningRequest } from "@ckd/coins/message-signing.js";
import type { MessageSignature } from "@ckd/core/message-signature.js";
import type { DerivationResult, ResultField } from "@ckd/core/types.js";
import type { MultisigWalletOptions } from "@ckd/coins/multisig-wallet.js";

interface WorkerScope {
  addEventListener(type: "message", listener: (event: MessageEvent<WorkerRequest>) => void): void;
  postMessage(message: WorkerMessage): void;
}

/**
 * The functions of the optional features that the build composed (the message signing of its
 * coins, for example); a feature's known-answer check runs through them, so that it checks the
 * code the worker actually uses.
 */
export type FeatureFunctions = Pick<
  WorkerDependencies,
  "signDerivedMessage" | "verifyDerivedMessage" | "encryptDerivedP2pkhKey"
>;

/** The build's derivations, through which a check of entries on other coins runs (stablecoins). */
export type DerivationFunctions = Pick<WorkerDependencies, "getRuntimeCoinAdapter">;

/** A known-answer check of an optional feature of the build. */
type FeatureSelfTest = (
  features: FeatureFunctions & DerivationFunctions,
) => Promise<CryptoSelfTestReport> | CryptoSelfTestReport;

interface WorkerDependencies {
  getRuntimeCoinAdapter(id: string): RuntimeCoinAdapter;
  runDerivationSelfTest(this: void): Promise<CryptoSelfTestReport>;
  /** The quick checks of the optional features built in, run at every startup. */
  startupSelfTests?: readonly FeatureSelfTest[];
  /** The slower checks of those features, run only in the full self-test. */
  fullSelfTests?: readonly FeatureSelfTest[];
  /** Signs with a borrowed key, which the runtime wipes afterwards (MessageSigners.sign). */
  signDerivedMessage?(
    this: void,
    privateKey: Uint8Array,
    request: MessageSigningRequest,
    fields: readonly ResultField[],
  ): Promise<MessageSignature>;
  /**
   * Admits a format for a row of an adapter, refusing one that the row does not sign, and answers
   * where the row keeps the key (MessageSigners.admit).
   */
  admitMessageSigning?(this: void, format: string, adapterId: string): DerivedKeySource | undefined;
  /** Verifies a signature from public material alone (MessageSigners.verify). */
  verifyDerivedMessage?(
    this: void,
    request: MessageSigningRequest,
    signature: unknown,
  ): Promise<boolean>;
  deriveSilentPayment?(
    seed: Uint8Array,
    network: "mainnet" | "testnet",
    account: number,
    labelIndexes?: readonly number[],
  ): Promise<SilentPaymentResult>;
  deriveBip85?(seed: Uint8Array, options: Bip85RequestOptions): Bip85Result;
  deriveMultisigWallet?(
    seeds: readonly Uint8Array[],
    options: MultisigWalletOptions,
  ): DerivationResult;
  encryptDerivedP2pkhKey?(
    this: void,
    privateKey: Uint8Array,
    adapterId: string,
    network: "mainnet" | "testnet",
    passphrase: string,
  ): Promise<{ encryptedKey: string; address: string }>;
}

/** The derivation checks, then each feature's, one at a time: one report for all of them. */
async function runSelfTests(
  dependencies: WorkerDependencies,
  full: boolean,
): Promise<CryptoSelfTestReport> {
  const features = [
    ...(dependencies.startupSelfTests ?? []),
    ...(full ? (dependencies.fullSelfTests ?? []) : []),
  ];
  return combinedSelfTest([
    dependencies.runDerivationSelfTest,
    ...features.map((run) => () => run(dependencies)),
  ]);
}

/**
 * Derives the one row at `input.start`, checks that its address is still `address`, and lends its
 * private key to `use`; the row is retired before `use`, and the key is wiped afterwards.
 */
async function withDerivedPrivateKey<T>(
  adapter: RuntimeCoinAdapter,
  input: Parameters<RuntimeCoinAdapter["derive"]>[0],
  address: string,
  addressKey: string,
  source: DerivedKeySource | undefined,
  use: (key: DerivedPrivateKey) => T | Promise<T>,
): Promise<T> {
  const result = await adapter.derive({ ...input, start: input.start, count: 1 });
  using key = new DerivedPrivateKey(result, address, addressKey, source);
  return await use(key);
}

/**
 * Signs with the row's key, which withDerivedPrivateKey binds to the clicked field and wipes; the
 * format is admitted for the row's adapter first, so that nothing is derived for another coin's.
 */
async function signMessage(
  dependencies: WorkerDependencies,
  adapter: RuntimeCoinAdapter,
  request: Extract<WorkerRequest, { type: "sign-message" }>,
): Promise<MessageSignature> {
  const { signDerivedMessage: sign, admitMessageSigning: admit } = dependencies;
  if (sign === undefined || admit === undefined)
    throw new Error("Message signing is unavailable in this build profile.");
  const { format, address, addressKey, message, inputs, input } = request;
  const source = admit(format, request.adapterId);
  const signing = {
    format,
    address,
    message,
    network: input.network,
    ...(inputs === undefined ? {} : { inputs }),
  };
  return await withDerivedPrivateKey(adapter, input, address, addressKey, source, (key) =>
    sign(key.bytes, signing, key.fields),
  );
}

/** Verifies a pasted signature with the composed verifier: public material, no seed or key. */
async function verifyMessage(
  dependencies: WorkerDependencies,
  request: Extract<WorkerRequest, { type: "verify-message" }>,
): Promise<boolean> {
  const { verifyDerivedMessage: verify, admitMessageSigning: admit } = dependencies;
  if (verify === undefined || admit === undefined)
    throw new Error("Message verification is unavailable in this build profile.");
  admit(request.request.format, request.adapterId);
  return await verify(request.request, request.signature);
}

/** Every request type the worker answers: a message of another type derives nothing. */
const REQUEST_TYPES: ReadonlySet<unknown> = new Set<WorkerRequest["type"]>([
  "derive",
  "search-many",
  "check-addresses",
  "sign-message",
  "verify-message",
  "silent-payment",
  "bip85",
  "multisig",
  "bip38-encrypt",
  "self-test",
]);

/** Wipes the seeds an unanswered message carried, wherever a request would carry them. */
function wipeCarriedSeeds(message: unknown): void {
  if (typeof message !== "object" || message === null) return;
  const { seed, seeds, input } = message as { seed?: unknown; seeds?: unknown; input?: unknown };
  const carried = [
    seed,
    ...(Array.isArray(seeds) ? (seeds as unknown[]) : []),
    typeof input === "object" && input !== null ? (input as { seed?: unknown }).seed : undefined,
  ];
  for (const bytes of carried) if (bytes instanceof Uint8Array) bytes.fill(0);
}

/**
 * Refuses a message whose type the worker does not answer, before any adapter runs: it was derived
 * as a derivation before (AUD-037-API002). Its seeds are wiped all the same. True when refused.
 */
function refusedUnknownRequest(workerScope: WorkerScope, message: unknown): boolean {
  const record = typeof message === "object" && message !== null ? message : undefined;
  if (REQUEST_TYPES.has((record as { type?: unknown } | undefined)?.type)) return false;
  wipeCarriedSeeds(message);
  const id = (record as { id?: unknown } | undefined)?.id;
  workerScope.postMessage({
    id: typeof id === "number" ? id : -1,
    ok: false,
    error: "This worker does not answer that request.",
  });
  return true;
}

export function startDerivationWorker(dependencies: WorkerDependencies): void {
  const workerScope = self as unknown as WorkerScope;
  workerScope.postMessage({ type: "ready" });

  workerScope.addEventListener("message", (event) => {
    const request = event.data;
    if (refusedUnknownRequest(workerScope, request)) return;
    void (async () => {
      try {
        if (request.type === "self-test") {
          const result = await runSelfTests(dependencies, request.full === true);
          workerScope.postMessage({ id: request.id, ok: true, type: "self-test", result });
          return;
        }
        if (request.type === "verify-message") {
          const result = await verifyMessage(dependencies, request);
          workerScope.postMessage({ id: request.id, ok: true, type: "verify-message", result });
          return;
        }
        if (request.type === "silent-payment") {
          try {
            if (dependencies.deriveSilentPayment === undefined) {
              throw new Error(
                "The requested payment protocol is unavailable in this build profile.",
              );
            }
            const result = await dependencies.deriveSilentPayment(
              request.seed,
              request.network,
              request.account,
              request.labelIndexes,
            );
            workerScope.postMessage({ id: request.id, ok: true, type: "silent-payment", result });
          } finally {
            request.seed.fill(0);
          }
          return;
        }
        if (request.type === "multisig") {
          try {
            if (dependencies.deriveMultisigWallet === undefined)
              throw new Error("Multisig wallets are unavailable in this build profile.");
            const result = dependencies.deriveMultisigWallet(request.seeds, request.options);
            try {
              DerivationSecrets.take(result);
              workerScope.postMessage({ id: request.id, ok: true, type: "multisig", result });
            } finally {
              clearDerivationResult(result);
            }
          } finally {
            for (const seed of request.seeds) seed.fill(0);
          }
          return;
        }
        if (request.type === "bip85") {
          try {
            if (dependencies.deriveBip85 === undefined)
              throw new Error("BIP85 is unavailable in this build profile.");
            const result = dependencies.deriveBip85(request.seed, request.options);
            workerScope.postMessage({ id: request.id, ok: true, type: "bip85", result });
          } finally {
            request.seed.fill(0);
          }
          return;
        }
        if (request.type === "check-addresses") {
          // A variant without costly checks (every one in Dash Community) admits every address.
          const adapter = dependencies.getRuntimeCoinAdapter(request.adapterId);
          const result = [
            ...(adapter.checkAddresses?.(request.addresses) ?? request.addresses.map(() => null)),
          ];
          workerScope.postMessage({ id: request.id, ok: true, type: "check-addresses", result });
          return;
        }
        try {
          const adapter = dependencies.getRuntimeCoinAdapter(request.adapterId);
          if (request.type === "search-many") {
            const result = await findDerivedAddresses(
              adapter,
              request.input,
              request.requests,
              request.start,
              request.count,
              undefined,
            );
            workerScope.postMessage({ id: request.id, ok: true, type: "search-many", result });
            return;
          }
          if (request.type === "sign-message") {
            const result = await signMessage(dependencies, adapter, request);
            workerScope.postMessage({ id: request.id, ok: true, type: "sign-message", result });
            return;
          }
          if (request.type === "bip38-encrypt") {
            const encrypt = dependencies.encryptDerivedP2pkhKey;
            if (encrypt === undefined)
              throw new Error("Private-key encryption is unavailable in this build profile.");
            const encrypted = await withDerivedPrivateKey(
              adapter,
              request.input,
              request.address,
              "address",
              undefined,
              (key) =>
                encrypt(key.bytes, request.adapterId, request.input.network, request.passphrase),
            );
            workerScope.postMessage({
              id: request.id,
              ok: true,
              type: "bip38-encrypt",
              result: encrypted,
            });
            return;
          }
          const result = await adapter.derive(request.input);
          try {
            DerivationSecrets.take(result);
            workerScope.postMessage({ id: request.id, ok: true, type: "derive", result });
          } finally {
            clearDerivationResult(result);
          }
        } finally {
          request.input.seed.fill(0);
        }
      } catch (cause) {
        const errorCode =
          cause instanceof Error && "code" in cause && typeof cause.code === "string"
            ? cause.code
            : undefined;
        workerScope.postMessage({
          id: request.id,
          ok: false,
          error: cause instanceof Error ? cause.message : String(cause),
          ...(errorCode === undefined ? {} : { errorCode }),
        });
      }
    })();
  });
}
