import type { DashSectionScan } from "./section-scan.js";
import { dashPlatformHistory } from "./history.js";
import { requirePublic, rootFromSeed } from "@ckd/core/bip32.js";
import { bytesToHex, encodeP2pkh, hash160, wipe } from "@ckd/core/crypto.js";
import { getDashNetwork } from "@ckd/core/networks.js";
import { deriveDashIdentityAuthenticationKey } from "@ckd/coins/dash/identity.js";
import type { DashCoreTransactionView } from "@ckd/network-boundary/protocol.js";
import type {
  RecoveryField,
  RecoveryFinding,
  RecoveryProgress,
  RecoveryScanConfig,
  RecoverySection,
} from "../../types.js";
import { showsResource } from "../../address-book.js";
import { DashPlatformClient } from "./platform-client.js";
import { platformHistoryFields, validatePlatformHistory } from "./platform-history.js";
import { runUntilStopped, stoppedSection } from "../../stopped-section.js";
import { HeightRange, heightsText } from "../height-range.js";
import {
  exactSafeInteger,
  exactUnsigned,
  formatDashFromCredits,
  formatDashFromDuffs,
  object,
} from "./util.js";

// The current Evo SDK exposes only one proof lookup per unique ECDSA key hash.
// Two concurrent calls avoid overloading one shared DAPI connection while
// leaving capacity for the other independently running Dash scan sections.
const IDENTITY_QUERY_CONCURRENCY = 2;
const IDENTITY_PROGRESS_HEARTBEAT_MS = 2_000;

export interface IdentityView {
  identifier: string;
  balance: bigint;
  revision: bigint;
}

interface IdentityIndexResult {
  identityIndex: number;
  path: string;
  publicKeyHashHex: string;
  identities: IdentityView[];
  proofHeight: bigint;
  protocolVersion: number;
  proofQueries: number;
  dapiDurationsMs: number[];
}

function identityFundingFields(
  root: ReturnType<typeof rootFromSeed>,
  network: ReturnType<typeof getDashNetwork>,
  count: number,
  transaction: DashCoreTransactionView,
): RecoveryField[] {
  if (transaction.type !== "ASSET_LOCK" || transaction.assetLockCreditOutputs.length === 0) {
    throw new Error("The linked Core transaction is not a supported asset-lock transaction.");
  }
  const output = transaction.assetLockCreditOutputs[0];
  if (output === undefined) throw new Error("The linked asset lock has no credit output.");
  let matchingPath: string | null = null;
  let matchingAddress: string | null = null;
  const branchPath = `m/9'/${network.coinType}'/5'/1'`;
  const branch = root.derive(branchPath);
  try {
    for (let index = 0; index < count; index += 1) {
      const child = branch.deriveChild(index);
      const path = `${branchPath}/${index}`;
      const publicKey = requirePublic(child, path);
      const publicKeyHash = hash160(publicKey);
      if (bytesToHex(publicKeyHash) === output.publicKeyHash) {
        matchingPath = path;
        matchingAddress = encodeP2pkh(publicKeyHash, network.p2pkh);
      }
      wipe(publicKey, publicKeyHash);
      child.wipePrivateData();
      if (matchingPath !== null) break;
    }
  } finally {
    branch.wipePrivateData();
  }
  return [
    { label: "L1 funding transaction", value: transaction.hash, copyable: true },
    {
      label: "L1 funding inputs",
      value: transaction.inputAddresses.join(" · ") || "Not reported by DashScan",
    },
    { label: "Asset-lock amount (Core L1)", value: formatDashFromDuffs(BigInt(output.amount)) },
    { label: "Asset-lock credit key hash", value: output.publicKeyHash, copyable: true },
    ...(matchingPath === null
      ? [
          {
            label: "Registration funding key",
            value: `No match in indexes 0–${Math.max(count - 1, 0)}; increase the funding-key range`,
          },
        ]
      : [
          { label: "Registration funding key path", value: matchingPath, copyable: true },
          {
            label: "Registration funding key address",
            value: matchingAddress as string,
            copyable: true,
          },
        ]),
  ];
}

async function awaitIdentityBatch(
  task: Promise<IdentityIndexResult[]>,
  inputId: string,
  scanned: number,
  total: number,
  batchSize: number,
  client: DashPlatformClient,
  scanStartedAt: number,
  onProgress: (progress: RecoveryProgress) => void,
): Promise<IdentityIndexResult[]> {
  const heartbeat = setInterval(() => {
    const completedLookups = client.gateway.operationStats([
      "platform.identity-by-public-key-hash",
    ]).count;
    onProgress({
      inputId,
      section: "identity",
      message: `Waiting for the current ${batchSize}-index DAPI proof batch · ${completedLookups} isolated lookup responses completed · ${((Date.now() - scanStartedAt) / 1_000).toFixed(1)} s elapsed · SDK timeout/retry active`,
      completed: scanned,
      total,
    });
  }, IDENTITY_PROGRESS_HEARTBEAT_MS);
  try {
    return await task;
  } finally {
    clearInterval(heartbeat);
  }
}

/**
 * Whether a scan lists an Identity it found. An Identity that exists was used, so the rule of every
 * resource decides: listed when it holds credits, or when used resources with a zero balance were
 * asked for (AUD-042-FUN012).
 */
export function listsIdentity(
  identity: { readonly balance: bigint },
  includeUsedZeroBalance: boolean,
): boolean {
  return showsResource({ holdsValue: identity.balance > 0n, used: true }, includeUsedZeroBalance);
}

export function validateIdentityLookup(
  value: Awaited<ReturnType<DashPlatformClient["identity"]>>,
): Omit<IdentityIndexResult, "identityIndex" | "path" | "publicKeyHashHex"> {
  const response = object(value, "Isolated identity response");
  if (!Array.isArray(response.identities) || response.identities.length > 1_000) {
    throw new Error("Isolated identity response contained an invalid identity list.");
  }
  const identities: IdentityView[] = response.identities.map((raw) => {
    const identity = object(raw, "Isolated identity item");
    if (
      typeof identity.identifier !== "string" ||
      !/^[123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{20,64}$/u.test(
        identity.identifier,
      )
    ) {
      throw new Error("Isolated identity response contained an invalid identifier.");
    }
    return {
      identifier: identity.identifier,
      balance: exactUnsigned(identity.balance, "Identity balance"),
      revision: exactUnsigned(identity.revision, "Identity revision"),
    };
  });
  const metadata = object(response.metadata, "Isolated identity proof metadata");
  const proofQueries = exactSafeInteger(response.proofQueries, "Identity proof-query count");
  if (proofQueries !== 1) throw new Error("Identity proof-query count must be one.");
  if (
    !Array.isArray(response.dapiDurationsMs) ||
    response.dapiDurationsMs.length !== proofQueries
  ) {
    throw new Error("Isolated identity response returned inconsistent timing information.");
  }
  const dapiDurationsMs = response.dapiDurationsMs.map((duration) => {
    if (
      typeof duration !== "number" ||
      !Number.isFinite(duration) ||
      duration < 0 ||
      duration > 300_000
    ) {
      throw new Error("Isolated identity response contained an invalid DAPI duration.");
    }
    return duration;
  });
  return {
    identities,
    proofHeight: exactUnsigned(metadata.height, "Identity proof height"),
    protocolVersion: exactSafeInteger(metadata.protocolVersion, "Identity protocol version"),
    proofQueries,
    dapiDurationsMs,
  };
}

async function queryIdentityIndex(
  root: ReturnType<typeof rootFromSeed>,
  client: DashPlatformClient,
  networkName: RecoveryScanConfig["network"],
  identityIndex: number,
  signal: AbortSignal,
): Promise<IdentityIndexResult> {
  if (signal.aborted) throw new DOMException("Identity scan cancelled.", "AbortError");
  const derived = deriveDashIdentityAuthenticationKey(root, networkName, identityIndex);
  try {
    const publicKeyHashHex = bytesToHex(derived.publicKeyHash);
    const result = validateIdentityLookup(await client.identity(publicKeyHashHex, signal));
    return {
      identityIndex,
      path: derived.path,
      publicKeyHashHex,
      ...result,
    };
  } finally {
    wipe(derived.privateKey, derived.publicKey, derived.publicKeyHash);
  }
}

/** What the auxiliary reads of one identity found: its history and its L1 funding, as far as they went. */
interface IdentityDetails {
  readonly history: ReturnType<typeof validatePlatformHistory> | null;
  readonly fundingFields: RecoveryField[] | null;
  /**
   * The read that failed, or whose answer did not match the proof-verified balance: the history,
   * or the Core transaction that a history already read names (AUD-047-UI005).
   */
  readonly failed?: "history" | "funding";
}

/** Reads one identity's history and, when asked, the Core transaction that funded it. */
async function identityDetails(
  identity: IdentityView,
  client: DashPlatformClient,
  signal: AbortSignal,
  scan: {
    root: ReturnType<typeof rootFromSeed>;
    network: ReturnType<typeof getDashNetwork>;
    config: RecoveryScanConfig;
  },
): Promise<IdentityDetails> {
  let history: IdentityDetails["history"] = null;
  try {
    history = validatePlatformHistory(
      await client.identityHistory(identity.identifier, signal),
      identity.identifier,
      identity.balance,
    );
    if (!scan.config.scanIdentityFunding || history.fundingCoreTx === null)
      return { history, fundingFields: null };
    const fundingFields = identityFundingFields(
      scan.root,
      scan.network,
      scan.config.identityFundingCount,
      await client.coreTransaction(history.fundingCoreTx, signal),
    );
    return { history, fundingFields };
  } catch {
    // Cancel leaves the details unknown, not failed; the identity and its balance stay.
    const failed = history === null ? "history" : "funding";
    return { history, fundingFields: null, ...(signal.aborted ? {} : { failed }) };
  }
}

/** The finding of one identity found at a local index. */
function identityFinding(
  identity: IdentityView,
  result: IdentityIndexResult,
  { history, fundingFields }: IdentityDetails,
): RecoveryFinding {
  return {
    id: `identity:${identity.identifier}`,
    title: identity.identifier,
    subtitle: `Identity discovered at local index ${result.identityIndex}`,
    balanceAtomic: identity.balance,
    balanceLabel: formatDashFromCredits(identity.balance),
    ...(history === null ? {} : { history: dashPlatformHistory(history) }),
    fields: [
      { label: "Identity derivation path", value: result.path, copyable: true },
      { label: "Identity index", value: String(result.identityIndex) },
      { label: "Matched public-key hash", value: result.publicKeyHashHex, copyable: true },
      { label: "Identity revision", value: identity.revision.toString() },
      ...(history === null ? [] : platformHistoryFields(history)),
      ...(fundingFields ?? []),
    ],
  };
}

/** How many of a scan's identities had each auxiliary read fail. */
interface DetailFailures {
  readonly history: number;
  readonly funding: number;
}

/** What the section says of a scan limit reached before the gap, and of each kind of failed read. */
function identityWarnings(
  endedByGap: boolean,
  failures: DetailFailures,
  readsFunding: boolean,
): string[] {
  const identities = (count: number): string => `${count} identit${count === 1 ? "y" : "ies"}`;
  return [
    ...(endedByGap
      ? []
      : [
          "The configured scan limit was reached before the identity gap limit. Increase the scan limit for an authoritative result.",
        ]),
    ...(failures.history === 0
      ? []
      : [
          `Historical details were unavailable or failed the DAPI balance cross-check for ${identities(failures.history)}${readsFunding ? ", so no L1 funding could be looked up there" : ""}; proof-verified balances remain valid.`,
        ]),
    ...(failures.funding === 0
      ? []
      : [
          `The L1 funding transaction could not be read for ${identities(failures.funding)}; the history and the proof-verified balance of each remain valid.`,
        ]),
  ];
}

/** The average and longest of the DAPI query durations; zero when none was made. */
function durationStats(durationsMs: readonly number[]): { averageMs: number; maxMs: number } {
  if (durationsMs.length === 0) return { averageMs: 0, maxMs: 0 };
  const totalMs = durationsMs.reduce((sum, duration) => sum + duration, 0);
  return { averageMs: totalMs / durationsMs.length, maxMs: Math.max(...durationsMs) };
}

export const scanDashIdentities: DashSectionScan<DashPlatformClient> = async (
  inputId,
  seed,
  config,
  client,
  signal,
  onProgress,
  onFinding,
) => {
  const network = getDashNetwork(config.network);
  const root = rootFromSeed(seed, network.versions);
  const findings: RecoveryFinding[] = [];
  const seen = new Set<string>();
  let totalBalance = 0n;
  // Each index is proven at its own height; the proof names them all (AUD-047-UI004).
  const proofHeights = new HeightRange();
  let protocolVersion = 0;
  let consecutiveEmpty = 0;
  let scanned = 0;
  let proofQueries = 0;
  const detailFailures = { history: 0, funding: 0 };
  let historyDetails = 0;
  let fundingDetails = 0;
  let historyIndexedHeight = 0;
  const dapiDurationsMs: number[] = [];
  const scanStartedAt = Date.now();
  const scan = async (): Promise<void> => {
    while (scanned < config.identityScanLimit && consecutiveEmpty < config.identityGapLimit) {
      if (signal.aborted) throw new DOMException("Identity scan cancelled.", "AbortError");
      const batchSize = Math.min(
        IDENTITY_QUERY_CONCURRENCY,
        config.identityScanLimit - scanned,
        config.identityGapLimit - consecutiveEmpty,
      );
      const batch = await awaitIdentityBatch(
        Promise.all(
          Array.from({ length: batchSize }, (_, offset) =>
            queryIdentityIndex(
              root,
              client,
              config.network,
              config.identityStartIndex + scanned + offset,
              signal,
            ),
          ),
        ),
        inputId,
        scanned,
        config.identityScanLimit,
        batchSize,
        client,
        scanStartedAt,
        onProgress,
      );
      if (signal.aborted) throw new DOMException("Identity scan cancelled.", "AbortError");
      for (const result of batch) {
        proofQueries += result.proofQueries;
        dapiDurationsMs.push(...result.dapiDurationsMs);
        proofHeights.include(result.proofHeight);
        protocolVersion = Math.max(protocolVersion, result.protocolVersion);
        if (result.identities.length === 0) {
          consecutiveEmpty += 1;
        } else {
          consecutiveEmpty = 0;
          for (const identity of result.identities) {
            if (seen.has(identity.identifier)) continue;
            seen.add(identity.identifier);
            totalBalance += identity.balance;
            // Found, it has reset the gap above; hidden, it gets no history or funding request.
            if (!listsIdentity(identity, config.includeUsedZeroBalance)) continue;
            const details = await identityDetails(identity, client, signal, {
              root,
              network,
              config,
            });
            if (details.history !== null) {
              historyDetails += 1;
              historyIndexedHeight = Math.max(historyIndexedHeight, details.history.indexedHeight);
            }
            if (details.fundingFields !== null) fundingDetails += 1;
            if (details.failed !== undefined) detailFailures[details.failed] += 1;
            const finding = identityFinding(identity, result, details);
            findings.push(finding);
            onFinding(finding);
          }
        }
        scanned += 1;
        onProgress({
          inputId,
          section: "identity",
          message: `Checked ${scanned} identity index${scanned === 1 ? "" : "es"} · ${proofQueries} proof queries · empty gap ${consecutiveEmpty}/${config.identityGapLimit} · ${((Date.now() - scanStartedAt) / 1_000).toFixed(1)} s elapsed`,
          completed: scanned,
          total: config.identityScanLimit,
        });
      }
    }
  };
  const stop = await runUntilStopped(scan, () => scanned).finally(() => root.wipePrivateData());

  const endedByGap = consecutiveEmpty >= config.identityGapLimit;
  const warnings = identityWarnings(
    endedByGap || stop !== undefined,
    detailFailures,
    config.scanIdentityFunding,
  );
  const elapsedMs = Date.now() - scanStartedAt;
  const { averageMs: providerAverageMs, maxMs: providerMaxMs } = durationStats(dapiDurationsMs);
  const section: RecoverySection = {
    id: "identity",
    title: "Dash Platform identities",
    description:
      "DIP13 identity authentication keys are derived locally; only public-key hashes are queried through proof-verified DAPI.",
    state: endedByGap ? "complete" : "partial",
    metrics: [
      {
        label: "Identity balance",
        value: formatDashFromCredits(totalBalance),
        tone: totalBalance > 0n ? "positive" : "neutral",
      },
      { label: "Identities found", value: String(seen.size) },
      { label: "Indexes checked", value: String(scanned) },
      { label: "Final empty gap", value: `${consecutiveEmpty}/${config.identityGapLimit}` },
      { label: "Proof queries", value: String(proofQueries) },
      { label: "Identity scan time", value: `${(elapsedMs / 1_000).toFixed(1)} s` },
      {
        label: "DAPI average / max",
        value: `${providerAverageMs.toFixed(0)} / ${providerMaxMs.toFixed(0)} ms`,
      },
      { label: "History details", value: `${historyDetails}/${findings.length} enriched` },
      ...(config.scanIdentityFunding
        ? [{ label: "L1 funding details", value: `${fundingDetails}/${findings.length} linked` }]
        : []),
    ],
    findings,
    scanned,
    source:
      "Dash Platform DAPI · trusted quorum discovery; synchronized Platform Explorer · auxiliary history",
    proof: `Balance proof verified at Platform ${heightsText(proofHeights.heights, "height") ?? "an unknown height"} · protocol ${protocolVersion} · ${proofQueries} logical proof queries · DAPI average ${providerAverageMs.toFixed(0)} ms, max ${providerMaxMs.toFixed(0)} ms · concurrency ${IDENTITY_QUERY_CONCURRENCY}${historyIndexedHeight > 0 ? ` · history indexed through height ${historyIndexedHeight}` : ""}`,
    ...(warnings.length === 0 ? {} : { warning: warnings.join(" ") }),
  };
  return stoppedSection(section, stop);
};
