import { ExactPublicKeyScan } from "./exact-key.js";
import { COMPRESSED_KEY_HEX } from "@ckd/core/key-text.js";
import {
  fundedMetric,
  locatedValueMetric,
  verifyFundsWarning,
  WalletScan,
} from "../../wallet-result.js";
import { DASH_COIN } from "./coin.js";
import { ScanSecrets } from "../../scan-secrets.js";
import { assertWatchOnlyMinimum } from "@ckd/recovery/watch-only.js";
import { HDKey } from "@scure/bip32";
import { bytesToHex, hash160, hexToBytes } from "@ckd/core/crypto.js";
import { getDashNetwork } from "@ckd/core/networks.js";
import { encodePlatformP2pkh } from "@ckd/coins/dash/platform.js";
import { type NormalizedViewingKey } from "@ckd/dash-network/viewing-key.js";
import { RecoveryNetworkGateway } from "../../network-gateway.js";
import type {
  DetectedWatchOnlyMaterial,
  RecoveryFinding,
  RecoveryScanContext,
  RecoverySection,
  RecoveryWalletResult,
  RecoveryWatchOnlyInput,
  RecoveryWatchOnlyScanConfig,
} from "../../types.js";
import { listsIdentity, validateIdentityLookup } from "./identity-scanner.js";
import { DashPlatformClient } from "./platform-client.js";
import { validatePlatformAddressBatch } from "./platform-scanner.js";
import { scanDashShieldedWatchOnly } from "./shielded-watch-only.js";
import { DASHSCAN_ENDPOINTS } from "@ckd/dash-network/public-address.js";
import {
  RECOVERY_CORE_ADDRESS_BATCH,
  RECOVERY_PLATFORM_ADDRESS_BATCH,
} from "@ckd/network-boundary/protocol.js";
import { scanBranch, showsResource } from "../../address-book.js";
import { lookupBatches } from "../../scan-estimate.js";
import { runUntilStopped, stoppedSection } from "../../stopped-section.js";
import { HeightRange, heightsText } from "../height-range.js";
import { DashCoreReads } from "./core-reads.js";
import { DashScanAddresses } from "./dashscan-addresses.js";
import {
  ADDRESS_DISCOVERY_GAP,
  AddressGapTracker,
  fetchDashScanIndexedHeight,
  formatDashFromCredits,
  formatDashFromDuffs,
  platformSectionCounts,
} from "./util.js";

function rejectMasterXpub(node: HDKey, kindLabel: string): void {
  if (node.depth === 0) {
    throw new Error(
      `This is the root/master extended public key. It sits above every hardened derivation level and cannot derive ${kindLabel}. Copy the appropriate account/key-class xpub instead.`,
    );
  }
}

/**
 * The branch a descriptor names, 0 (external) or 1 (internal): the branch xpub it carries does not
 * reveal it, but its derivation path ends with it (R64 L-3). Null for a bare xpub.
 */
function descriptorBranch(input: Pick<RecoveryWatchOnlyInput, "descriptorPath">): 0 | 1 | null {
  const branch = input.descriptorPath?.split("/").at(-1);
  return branch === "0" ? 0 : branch === "1" ? 1 : null;
}

/** The family of a Core extended public key, and the branches its scan derives. */
function transparentBranches(
  input: DetectedWatchOnlyMaterial,
  network: ReturnType<typeof getDashNetwork>,
) {
  const coinjoin = input.kind === "dash-coinjoin-xpub";
  const legacy = input.kind === "dash-legacy-xpub";
  const accountDepth = legacy ? 1 : coinjoin ? 4 : 3;
  const branchDepth = accountDepth + 1;
  const familyLabel = legacy
    ? "Dash Core · legacy mobile"
    : coinjoin
      ? "Dash Mobile CoinJoin · DIP9"
      : "Dash Core · BIP44";
  const sectionId = legacy
    ? ("legacyCore" as const)
    : coinjoin
      ? ("coinjoin" as const)
      : ("core" as const);
  let node: HDKey;
  try {
    node = HDKey.fromExtendedKey(input.value, network.versions);
  } catch {
    throw new Error(
      `This extended public key does not match the selected ${network.label} version bytes, or is malformed.`,
    );
  }
  rejectMasterXpub(node, `${familyLabel} addresses`);
  if (node.depth !== accountDepth && node.depth !== branchDepth) {
    throw new Error(
      `${familyLabel} requires an account xpub at depth ${accountDepth} or branch xpub at depth ${branchDepth}; this key has depth ${node.depth}.`,
    );
  }
  const namedBranch = descriptorBranch(input);
  const branches: Array<{ branch: 0 | 1 | null; node: HDKey }> =
    node.depth === accountDepth
      ? ([0, 1] as const).map((branch) => ({ branch, node: node.deriveChild(branch) }))
      : [{ branch: namedBranch, node }];
  return { accountDepth, branchDepth, familyLabel, sectionId, node, namedBranch, branches };
}

/** The lookups of a public input as the scans below read it. */
export function dashWatchOnlyLookups(
  material: DetectedWatchOnlyMaterial,
  { network, minimumCount }: Pick<RecoveryWatchOnlyScanConfig, "network" | "minimumCount">,
): number {
  switch (material.kind) {
    case "dash-legacy-xpub":
    case "dash-core-xpub":
    case "dash-coinjoin-xpub":
      return (
        transparentBranches(material, getDashNetwork(network)).branches.length *
        lookupBatches(minimumCount, RECOVERY_CORE_ADDRESS_BATCH)
      );
    case "dash-platform-xpub":
      return lookupBatches(minimumCount, RECOVERY_PLATFORM_ADDRESS_BATCH);
    // One exact key is looked up on Core, on Platform and as an identity's key.
    case "public-key":
      return 3;
    default:
      return 1;
  }
}

async function scanTransparentXpub(
  input: RecoveryWatchOnlyInput,
  config: RecoveryWatchOnlyScanConfig,
  context: RecoveryScanContext,
  gateway: RecoveryNetworkGateway,
): Promise<RecoveryWalletResult> {
  const { accountDepth, branchDepth, familyLabel, sectionId, node, namedBranch, branches } =
    transparentBranches(input, getDashNetwork(config.network));
  const indexedHeight = await fetchDashScanIndexedHeight(gateway, config.network, context.signal);
  const addresses = new DashScanAddresses(
    new DashCoreReads(gateway, config.network, context.signal),
    sectionId,
  );
  const findings: RecoveryFinding[] = [];
  let scanned = 0;
  const walletScan = new WalletScan(input, DASH_COIN, config.network);
  const scan = async (): Promise<void> => {
    for (const { branch, node: branchNode } of branches) {
      const branchLabel = branch === 0 ? "External" : branch === 1 ? "Internal" : "Branch";
      const before = scanned;
      await scanBranch({
        initial: config.minimumCount,
        batchSize: RECOVERY_CORE_ADDRESS_BATCH,
        signal: context.signal,
        cancelled: "Dash Core watch-only scan cancelled.",
        derive: (index) =>
          addresses.address(
            branchNode.deriveChild(index),
            index,
            branch === null ? `<branch xpub>/${index}` : `<account xpub>/${branch}/${index}`,
          ),
        lookUp: (chunk, target) =>
          addresses.batch(chunk, target, {
            includeUsedZeroBalance: config.includeUsedZeroBalance,
            history: () => false,
          }),
        show: (shown) => {
          const { index, path } = shown.derived;
          const finding = addresses.finding(
            `${input.kind}:${branch ?? "branch"}:${index}`,
            `${branchLabel} address #${index}`,
            shown,
            [
              { label: "Relative derivation path", value: path, copyable: true },
              ...(input.descriptorPath === undefined
                ? []
                : [
                    {
                      label: "Descriptor derivation path",
                      value: `${input.descriptorPath}/${index}`,
                      copyable: true,
                    },
                  ]),
            ],
          );
          findings.push(finding);
          context.onFinding(input.id, sectionId, finding);
        },
        progress: (checked, target) => {
          scanned = before + checked;
          context.onProgress({
            inputId: input.id,
            section: sectionId,
            message: `${branchLabel}: checked ${checked} of ${target}`,
            completed: scanned,
            total: null,
          });
        },
      });
    }
  };
  const stop = await runUntilStopped(scan, () => scanned);
  const warning = addresses.book.gap.warning;
  const section: RecoverySection = {
    id: sectionId,
    title: `${familyLabel} watch-only addresses`,
    description:
      node.depth === accountDepth
        ? `The account xpub at depth ${accountDepth} derives its external (/0/i) and internal (/1/i) branches without a seed.`
        : namedBranch !== null
          ? `The descriptor names its account's ${namedBranch === 0 ? "external" : "internal"} branch (/${namedBranch}/i), whose address indices derive without a seed.`
          : `The branch xpub at depth ${branchDepth} derives its relative /i address indices without a seed. The xpub does not reveal whether this is the external or internal branch.`,
    // A used address too near the end of the index space leaves its gap unchecked (AUD-035-FUN006).
    state: addresses.book.gap.state,
    metrics: addresses.metrics({
      label: "Unique addresses queried",
      value: String(addresses.book.queried),
    }),
    findings,
    scanned,
    source: DASHSCAN_ENDPOINTS[config.network],
    proof: `DashScan synchronized · indexed Core height ${indexedHeight} · ${ADDRESS_DISCOVERY_GAP}-address post-use gap`,
    ...(warning === undefined ? {} : { warning }),
  };
  return walletScan.result({
    overview: [
      ...addresses.book.overview(formatDashFromDuffs),
      { label: "Unique addresses queried", value: String(addresses.book.queried) },
    ],
    sections: [stoppedSection(section, stop)],
    warnings: [verifyFundsWarning(DASH_COIN.label)],
  });
}

async function scanPlatformXpub(
  input: RecoveryWatchOnlyInput,
  config: RecoveryWatchOnlyScanConfig,
  context: RecoveryScanContext,
  client: DashPlatformClient,
): Promise<RecoveryWalletResult> {
  const network = getDashNetwork(config.network);
  let node: HDKey;
  try {
    node = HDKey.fromExtendedKey(input.value, network.versions);
  } catch {
    throw new Error(
      `This extended public key does not match the selected ${network.label} version bytes, or is malformed.`,
    );
  }
  rejectMasterXpub(node, "DIP17 Platform payment addresses");
  if (node.depth !== 5) {
    throw new Error(
      `A DIP17 key-class xpub has depth 5; this key has depth ${node.depth} and cannot be scanned for descendant addresses.`,
    );
  }
  const findings: RecoveryFinding[] = [];
  const addressStates = new Map<string, { balance: bigint; nonce: bigint }>();
  let target = config.minimumCount;
  let scanned = 0;
  // Each batch is proven at its own height; the proof names them all (AUD-047-UI004).
  const proofHeights = new HeightRange();
  let protocolVersion = 0;
  const gap = new AddressGapTracker();
  const walletScan = new WalletScan(input, DASH_COIN, config.network);
  const scan = async (): Promise<void> => {
    for (let offset = 0; offset < target;) {
      if (context.signal.aborted)
        throw new DOMException("Dash Platform watch-only scan cancelled.", "AbortError");
      const end = Math.min(offset + RECOVERY_PLATFORM_ADDRESS_BATCH, target);
      const derived: Array<{
        address: string;
        index: number;
        path: string;
        publicKeyHash: string;
        storageKey: string;
      }> = [];
      for (let index = offset; index < end; index += 1) {
        const child = node.deriveChild(index);
        const publicKey = child.publicKey;
        if (publicKey === null)
          throw new Error("Watch-only derivation unexpectedly produced no public key.");
        const publicKeyHash = hash160(publicKey);
        const publicKeyHashHex = bytesToHex(publicKeyHash);
        derived.push({
          address: encodePlatformP2pkh(publicKeyHash, network.platformHrp),
          index,
          path: `<key-class xpub>/${index}`,
          publicKeyHash: publicKeyHashHex,
          storageKey: `00${publicKeyHashHex}`,
        });
      }
      const response = validatePlatformAddressBatch(
        await client.addresses(
          derived.map(({ address }) => address),
          context.signal,
        ),
        derived.map(({ storageKey }) => storageKey),
      );
      proofHeights.include(response.height);
      protocolVersion = Math.max(protocolVersion, response.protocolVersion);
      for (const item of derived) {
        const info = response.data.get(item.storageKey);
        if (info === undefined || info === null) continue;
        addressStates.set(item.address, info);
        const used = info.balance > 0n || info.nonce > 0n;
        if (used) target = gap.extend(target, item.index);
        if (!showsResource({ holdsValue: info.balance > 0n, used }, config.includeUsedZeroBalance))
          continue;
        const finding: RecoveryFinding = {
          id: `dash-platform-xpub:${item.index}`,
          title: item.address,
          subtitle: `Platform payment address #${item.index}`,
          balanceAtomic: info.balance,
          balanceLabel: formatDashFromCredits(info.balance),
          fields: [
            { label: "Relative derivation path", value: item.path, copyable: true },
            { label: "Outgoing nonce", value: info.nonce.toString() },
            { label: "Public-key hash", value: item.publicKeyHash, copyable: true },
          ],
        };
        findings.push(finding);
        context.onFinding(input.id, "platform", finding);
      }
      scanned += derived.length;
      offset = end;
      context.onProgress({
        inputId: input.id,
        section: "platform",
        message: `Proof-checked ${scanned} of ${target} Platform addresses`,
        completed: scanned,
        total: target,
      });
    }
  };
  const stop = await runUntilStopped(scan, () => scanned);
  let totalBalance = 0n;
  let fundedCount = 0;
  for (const info of addressStates.values()) {
    totalBalance += info.balance;
    if (info.balance > 0n) fundedCount += 1;
  }
  const counts = platformSectionCounts(gap, totalBalance, fundedCount);
  const section: RecoverySection = {
    id: "platform",
    title: "Dash Platform watch-only addresses",
    description:
      "A DIP17 key-class xpub (depth 5, hardened through the key-class level) can derive its non-hardened leaf indices without a seed.",
    state: counts.state,
    metrics: [
      ...counts.metrics,
      { label: "Addresses checked", value: `${scanned} · minimum ${config.minimumCount}` },
    ],
    findings,
    scanned,
    source: "Dash Platform DAPI · trusted quorum discovery",
    proof: `Balance proof verified at Platform ${heightsText(proofHeights.heights, "height") ?? "an unknown height"} · protocol ${protocolVersion} · ${ADDRESS_DISCOVERY_GAP}-address post-use gap`,
    ...(gap.warning === undefined ? {} : { warning: gap.warning }),
  };
  return walletScan.result({
    overview: [locatedValueMetric(totalBalance, formatDashFromCredits), fundedMetric(fundedCount)],
    sections: [stoppedSection(section, stop)],
    warnings: [verifyFundsWarning(DASH_COIN.label)],
  });
}

async function scanIdentityLookup(
  input: RecoveryWatchOnlyInput,
  config: RecoveryWatchOnlyScanConfig,
  context: RecoveryScanContext,
  client: DashPlatformClient,
): Promise<RecoveryWalletResult> {
  const walletScan = new WalletScan(input, DASH_COIN, config.network);
  const publicKeyHashHex = COMPRESSED_KEY_HEX.test(input.value)
    ? bytesToHex(hash160(hexToBytes(input.value)))
    : input.value;
  const identityResult = validateIdentityLookup(
    await client.identity(publicKeyHashHex, context.signal),
  );
  const shown = identityResult.identities.filter((identity) =>
    listsIdentity(identity, config.includeUsedZeroBalance),
  );
  const findings: RecoveryFinding[] = shown.map((identity) => {
    const finding: RecoveryFinding = {
      id: `identity:${identity.identifier}`,
      title: identity.identifier,
      subtitle: "Identity matched by unique public-key hash",
      balanceAtomic: identity.balance,
      balanceLabel: formatDashFromCredits(identity.balance),
      fields: [
        { label: "Public-key hash", value: publicKeyHashHex, copyable: true },
        { label: "Identity revision", value: identity.revision.toString() },
      ],
    };
    context.onFinding(input.id, "identity", finding);
    return finding;
  });
  if (findings.length > 1) {
    findings.forEach((finding) => {
      finding.fields.push({
        label: "Note",
        value: "More than one identity matched this key hash; each is listed independently.",
      });
    });
  }
  const totalBalance = findings.reduce((sum, finding) => sum + (finding.balanceAtomic ?? 0n), 0n);
  const section: RecoverySection = {
    id: "identity",
    title: "Dash Platform identity lookup",
    description:
      "A single proof-verified lookup by unique public-key hash. This scanner performs an exact lookup, not a derived-index scan.",
    state: "complete",
    metrics: [{ label: "Identities found", value: String(identityResult.identities.length) }],
    findings,
    scanned: 1,
    source: "Dash Platform DAPI · trusted quorum discovery",
    proof: `Balance proof verified at Platform height ${identityResult.proofHeight} · protocol ${identityResult.protocolVersion}`,
  };
  return walletScan.result({
    overview: [
      locatedValueMetric(totalBalance, formatDashFromCredits),
      { label: "Identities found", value: String(identityResult.identities.length) },
    ],
    sections: [section],
    warnings: ["Independently verify identity ownership before treating a balance as spendable."],
  });
}

async function scanOrchard(
  input: RecoveryWatchOnlyInput,
  config: RecoveryWatchOnlyScanConfig,
  context: RecoveryScanContext,
  gateway: RecoveryNetworkGateway,
): Promise<RecoveryWalletResult> {
  if (input.bundleNetwork !== undefined && input.bundleNetwork !== config.network) {
    throw new Error(
      `This viewing bundle is for ${input.bundleNetwork}; select that network before scanning.`,
    );
  }
  const kind =
    input.kind === "orchard-fvk" ? "full" : input.kind === "orchard-ivk" ? "incoming" : "outgoing";
  const viewingKey: NormalizedViewingKey = { kind, hex: input.value };
  const walletScan = new WalletScan(input, DASH_COIN, config.network);
  try {
    const section = await scanDashShieldedWatchOnly(
      input.id,
      viewingKey,
      config.network,
      config.includeUsedZeroBalance,
      gateway,
      context.signal,
      (progress) => context.onProgress(progress),
      (finding) => context.onFinding(input.id, "shielded", finding),
    );
    const balanceMetric = section.metrics.find((metric) => metric.label === "Spendable balance");
    return walletScan.result({
      overview: [
        balanceMetric ?? { label: "Spendable balance", value: "Not available", tone: "neutral" },
        {
          label: "Viewing key capability",
          value:
            kind === "full"
              ? "Full (incoming + outgoing + spend state)"
              : kind === "incoming"
                ? "Incoming only"
                : "Outgoing only",
        },
      ],
      sections: [section],
      warnings:
        kind === "full"
          ? ["Independently verify every note before treating a balance as spendable."]
          : [
              "This viewing key cannot see the full picture of this account; it does not have an authoritative current balance.",
            ],
    });
  } finally {
    viewingKey.hex = "";
  }
}

export async function scanDashWatchOnly(
  input: RecoveryWatchOnlyInput,
  config: RecoveryWatchOnlyScanConfig,
  context: RecoveryScanContext,
): Promise<RecoveryWalletResult> {
  assertWatchOnlyMinimum(config.minimumCount);
  const secrets = new ScanSecrets(context);
  secrets.watchOnly(input, "Dash");
  const gateway = secrets.gateway(context);
  const client = new DashPlatformClient(config.network, gateway);
  switch (input.kind) {
    case "dash-legacy-xpub":
    case "dash-core-xpub":
    case "dash-coinjoin-xpub":
      return scanTransparentXpub(input, config, context, gateway);
    case "dash-platform-xpub":
      return scanPlatformXpub(input, config, context, client);
    case "public-key":
      return new ExactPublicKeyScan(
        input,
        { network: config.network, includeUsedZeroBalance: config.includeUsedZeroBalance },
        {
          signal: context.signal,
          onProgress: (progress) => context.onProgress(progress),
          onFinding: (inputId, section, finding) => context.onFinding(inputId, section, finding),
        },
        gateway,
        client,
      ).run();
    case "identity":
      return scanIdentityLookup(input, config, context, client);
    case "orchard-fvk":
    case "orchard-ivk":
    case "orchard-ovk":
      return scanOrchard(input, config, context, gateway);
    default:
      throw new Error(`Dash watch-only scanning does not support ${input.kind}.`);
  }
}
