import { enrichRecoveryHistory } from "./history.js";
import { CANCELLED_SCAN } from "./wallet-result.js";
import type {
  RecoveryCoinAdapter,
  RecoveryScanConfig,
  RecoveryScanContext,
  RecoverySection,
  RecoverySeedInput,
  RecoveryWalletResult,
} from "./types.js";

export function candidateFailure(
  input: Pick<RecoverySeedInput, "id" | "label">,
  config: RecoveryScanConfig,
  coinId: string,
  coinLabel: string,
  message: string,
): RecoveryWalletResult {
  const now = new Date().toISOString();
  return {
    inputId: input.id,
    label: input.label,
    coinId,
    coinLabel,
    network: config.network,
    startedAt: now,
    completedAt: now,
    overview: [],
    warnings: [message],
    sections: [
      {
        id: "core",
        title: "Check incomplete",
        description: message,
        state: "failed",
        balanceAvailable: false,
        metrics: [],
        findings: [],
        scanned: 0,
        source: "Not established",
        proof: "Not established",
        warning: message,
      },
    ],
  };
}

/** A candidate's input to one coin's check, named after both. */
function coinInput(candidate: RecoverySeedInput, adapter: RecoveryCoinAdapter): RecoverySeedInput {
  return {
    ...candidate,
    id: `${candidate.id}-${adapter.id}`,
    label: `${candidate.label} · ${adapter.label}`,
  };
}

/** The settings of one coin's check: no custom paths, and Core for Dash only as chosen. */
function coinConfig(config: RecoveryScanConfig, adapter: RecoveryCoinAdapter): RecoveryScanConfig {
  return {
    ...config,
    scanCustomPath: false,
    includeUsedZeroBalance: config.includeUsedZeroBalance,
    scanCore: adapter.id === "dash" ? config.scanCore : true,
  };
}

/**
 * Each coin's one pass for every ready candidate, where the coin offers one (Dash's Orchard pool,
 * `prepareBatch`) and more than one candidate would make it: without it, each candidate would
 * download the whole pool again (R65 L-1). The pass reads the phrases before it first awaits, as
 * in a seed batch, so the candidates' own inputs are left as they are.
 */
function sharedPasses(
  ready: readonly RecoverySeedInput[],
  adapters: readonly RecoveryCoinAdapter[],
  config: RecoveryScanConfig,
  context: RecoveryScanContext,
): Map<string, Promise<ReadonlyMap<string, RecoverySection>>> {
  const passes = new Map<string, Promise<ReadonlyMap<string, RecoverySection>>>();
  if (ready.length < 2) return passes;
  for (const adapter of adapters) {
    if (adapter.prepareBatch === undefined || !adapter.networks.includes(config.network)) continue;
    const inputs = ready.map((candidate) => coinInput(candidate, adapter));
    try {
      const pass = adapter.prepareBatch(inputs, coinConfig(config, adapter), context);
      // Every candidate's check of the coin awaits the pass and reports its failure; this keeps a
      // pass that fails after a cancellation, when no check awaits it, from being unhandled.
      pass.catch(() => undefined);
      passes.set(adapter.id, pass);
    } finally {
      for (const input of inputs) {
        input.mnemonic = "";
        input.passphrase = "";
      }
    }
  }
  return passes;
}

/** Ready BIP39 candidates only. Never guesses words or sends mnemonic material to providers. */
export async function scanCandidates(
  inputs: RecoverySeedInput[],
  adapters: readonly RecoveryCoinAdapter[],
  config: RecoveryScanConfig,
  context: RecoveryScanContext,
  validate: (phrase: string) => string,
  onResult: (result: RecoveryWalletResult) => void,
): Promise<void> {
  try {
    // A run that ended before its scan began registers no phrase in any guard (AUD-037-API004).
    if (context.signal.aborted) throw new DOMException("Cancelled", "AbortError");
    // Every candidate is checked first, so that a pass shared by all of them can start at once.
    const invalid = new Set<RecoverySeedInput>();
    for (const candidate of inputs) {
      try {
        candidate.mnemonic = validate(candidate.mnemonic);
        context.sessionSecretGuard?.registerString("Candidate mnemonic", candidate.mnemonic);
        context.sessionSecretGuard?.registerString("Candidate passphrase", candidate.passphrase);
      } catch {
        candidate.mnemonic = "";
        candidate.passphrase = "";
        invalid.add(candidate);
      }
    }
    const passes = sharedPasses(
      inputs.filter((candidate) => !invalid.has(candidate)),
      adapters,
      config,
      context,
    );
    for (const candidate of inputs) {
      if (context.signal.aborted) throw new DOMException("Cancelled", "AbortError");
      try {
        if (invalid.has(candidate)) {
          // Validation errors may quote the input. Only this fixed message reaches results/exports.
          onResult(
            candidateFailure(
              candidate,
              config,
              "input",
              "Input validation",
              "Invalid BIP39 candidate: check word list, word count and checksum. No coins were checked.",
            ),
          );
          continue;
        }
        const coinChecks = adapters.map(async (adapter) => {
          if (context.signal.aborted) throw new DOMException("Cancelled", "AbortError");
          const input = coinInput(candidate, adapter);
          const pass = passes.get(adapter.id);
          try {
            if (!adapter.networks.includes(config.network)) {
              onResult(
                candidateFailure(
                  input,
                  config,
                  adapter.id,
                  adapter.label,
                  "Selected network is not supported by this coin adapter.",
                ),
              );
              return;
            }
            const result = await adapter.scan(
              input,
              coinConfig(config, adapter),
              pass === undefined ? context : { ...context, preparedSections: pass },
            );
            const history = await enrichRecoveryHistory(adapter, result, context);
            // Cancel after the coin's discovery stops only its history: what it found stays in
            // the report, as in a seed scan, with its history unknown; the queue stops below.
            if (history === "cancelled" || context.signal.aborted)
              result.warnings.push(CANCELLED_SCAN);
            onResult(result);
          } catch {
            const cancelled = context.signal.aborted;
            onResult(
              candidateFailure(
                input,
                config,
                adapter.id,
                adapter.label,
                cancelled
                  ? "Cancelled: this coin check is incomplete."
                  : "Coin check failed. Balance and activity are unknown; retry this coin separately.",
              ),
            );
            if (cancelled) throw new DOMException("Cancelled", "AbortError");
          } finally {
            input.mnemonic = "";
            input.passphrase = "";
          }
          if (context.signal.aborted) throw new DOMException("Cancelled", "AbortError");
        });
        // Await every coin before releasing the shared candidate or export guard.
        const settled = await Promise.allSettled(coinChecks);
        const failure = settled.find((result) => result.status === "rejected");
        if (failure?.status === "rejected") throw failure.reason;
      } finally {
        candidate.mnemonic = "";
        candidate.passphrase = "";
      }
    }
  } finally {
    for (const input of inputs) {
      input.mnemonic = "";
      input.passphrase = "";
    }
  }
}

export function candidateSummary(result: RecoveryWalletResult): string {
  if (result.coinId === "input") return "Invalid BIP39 candidate · no coins checked";
  const sections = result.sections.filter((section) => section.state !== "skipped");
  const findings = sections.flatMap((section) => section.findings);
  const funded = findings.filter(
    (finding) => finding.balanceAtomic !== null && finding.balanceAtomic > 0n,
  ).length;
  const incomplete =
    sections.length === 0 ||
    sections.some(
      (section) => section.state !== "complete" || section.balanceAvailable === false,
    ) ||
    findings.some((finding) => finding.balanceAtomic === null);
  const outcome =
    funded > 0
      ? `${funded} funded resource${funded === 1 ? "" : "s"} found`
      : findings.length > 0
        ? "Resources / activity found; no confirmed positive balance"
        : incomplete
          ? "Balance / activity unknown"
          : "No activity found within scanned coverage";
  return `${outcome}${incomplete ? " · incomplete check" : ""}`;
}
