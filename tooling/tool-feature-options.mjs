import { existsSync, lstatSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";

import { ACCOUNT_COIN_IDS, accountProviderOrigins } from "./account-coins.mjs";
import { EVM_NETWORKS, evmProviderOrigins } from "./evm-networks.mjs";
import { CARDANO_PROVIDER } from "./cardano-provider.mjs";
import { tokenProviderOrigins } from "./stablecoins.mjs";
import { ToolBuildPolicy } from "./tool-build-policy.mjs";
import { defaultCustomArtifact } from "./custom-artifact-name.mjs";
import { admitBuildArguments, TOOL_BUILD_OPTIONS } from "./build-arguments.mjs";
import { TOOL_MANIFESTS } from "./tool-manifests.mjs";
import DASH_ENDPOINTS from "../packages/dash-network/src/dash-endpoints.json" with { type: "json" };

export const TOOL_FEATURE_DEFINITIONS = TOOL_MANIFESTS;

/** The comma-separated values of every `name` option among `args`, trimmed. */
export function commaOptionValues(args, name) {
  const found = [];
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === name) {
      const value = args[++index];
      if (
        value === undefined ||
        value.startsWith("--") ||
        value.split(",").some((entry) => entry.trim() === "")
      )
        throw new Error(`${name} requires a comma-separated value.`);
      found.push(value);
    } else if (argument.startsWith(`${name}=`)) {
      const value = argument.slice(name.length + 1);
      if (value.split(",").some((entry) => entry.trim() === ""))
        throw new Error(`${name} requires a comma-separated value.`);
      found.push(value);
    }
  }
  return found
    .flatMap((value) => value.split(","))
    .map((value) => value.trim())
    .filter(Boolean);
}

/**
 * The coins and features of a Viewer, Scanner or Inspector build for `profile` from the command
 * line `args`. Throws on an unknown option, coin or feature, and on a selection the profile does
 * not allow.
 */
export function parseToolFeatureOptions(toolId, profile, args = process.argv.slice(2)) {
  admitBuildArguments(args, { values: TOOL_BUILD_OPTIONS });
  const policy = new ToolBuildPolicy(toolId, profile);
  const definition = policy.definition;
  const includedCoins = policy.normalize(commaOptionValues(args, "--coins"), "--coins");
  const excludedCoins = policy.normalize(
    commaOptionValues(args, "--exclude-coins"),
    "--exclude-coins",
  );
  const included = policy.normalize(commaOptionValues(args, "--features"), "--features");
  const excluded = policy.normalize(commaOptionValues(args, "--exclude"), "--exclude");
  const { coins, features } = policy.select(includedCoins, excludedCoins, included, excluded);
  const selectedCoins = new Set(coins);
  const selected = new Set(features);
  const custom =
    includedCoins.length + excludedCoins.length + included.length + excluded.length > 0;
  return Object.freeze({
    tool: toolId,
    custom,
    coins: Object.freeze(definition.coins.filter((coin) => selectedCoins.has(coin))),
    selected: Object.freeze(definition.features.filter((feature) => selected.has(feature))),
    hasCoin: (coin) => selectedCoins.has(coin),
    has: (feature) => selected.has(feature),
  });
}

const FIXED_PROVIDER_ORIGINS = Object.freeze({
  bitcoin: [
    "https://blockstream.info",
    "https://mempool.space",
    "https://blockchain.info",
    "https://api.blockcypher.com",
  ],
  // Each EVM network's JSON-RPC and history origins, from the EVM network table.
  ...Object.fromEntries(EVM_NETWORKS.map(({ id }) => [id, evmProviderOrigins(id)])),
  // Demeter's Cardano mainnet origin (cardano-provider.mjs).
  cardano: [CARDANO_PROVIDER.origin],
  // Each account coin's provider origin, from the account coin table.
  ...Object.fromEntries(ACCOUNT_COIN_IDS.map((id) => [id, accountProviderOrigins(id)])),
  // Dash's Core and Platform indexes and the quorum hosts the Dash SDK asks for its evonode list,
  // from the Dash endpoint table. The evonodes themselves are found at run time.
  dash: [DASH_ENDPOINTS.dashScan, DASH_ENDPOINTS.platformExplorer, DASH_ENDPOINTS.quorums].flatMap(
    (perNetwork) => Object.values(perNetwork),
  ),
});

/**
 * The fixed provider origins of the selected coins, with the token history providers of a Viewer
 * build (the Scanner reads token balances only, from the networks' own endpoints); refuses a
 * selection that has none.
 */
export function selectedProviderOrigins(options) {
  const origins = [
    ...new Set([
      ...options.coins.flatMap((coin) => FIXED_PROVIDER_ORIGINS[coin] ?? []),
      ...(options.tool === "activity-viewer" ? tokenProviderOrigins(options) : []),
    ]),
  ];
  if (origins.length === 0)
    throw new Error("No fixed CSP provider origins exist for the selected coins.");
  return origins;
}

/**
 * The esbuild define of a build's fetch allowlist (packages/network-boundary/src/fetch-allowlist.ts),
 * which a build with Dash needs because its CSP keeps `connect-src https:`: Dash Platform's
 * evonodes are found at run time. It admits the fixed provider origins of every selected coin, and
 * public IPv4-literal hosts on the evonode ports. Empty for a build without Dash, whose CSP pins
 * its origins and which carries no allowlist.
 */
export function fetchAllowlistDefine(options) {
  if (!options.hasCoin("dash")) return {};
  const allowlist = {
    origins: selectedProviderOrigins(options),
    literalHostPorts: DASH_ENDPOINTS.evonodePorts,
  };
  return { __FETCH_ALLOWLIST__: JSON.stringify(allowlist) };
}

/**
 * The esbuild define of a fetch allowlist that admits no host: the Scanner's outer shell asks none
 * itself, and keeps `connect-src https:` only because its Network Worker takes the shell's policy.
 */
export const REFUSE_EVERY_FETCH_DEFINE = Object.freeze({
  __FETCH_ALLOWLIST__: JSON.stringify({ origins: [], literalHostPorts: [] }),
});

/**
 * `template` with its `connect-src https:` narrowed to the provider origins of the selected coins;
 * a build with Dash keeps it, since Dash Platform finds its nodes at run time. Throws when the
 * template lacks that marker.
 */
export function applySelectedNetworkCsp(template, options) {
  // Dash Platform discovers its evonodes at run time, so Dash builds retain the HTTPS scheme
  // boundary, narrowed in code by the fetch allowlist of fetchAllowlistDefine. Fixed-provider Bitcoin, EVM network and
  // account coin builds can pin every permitted origin directly in CSP.
  if (options.hasCoin("dash")) return template;
  const origins = selectedProviderOrigins(options);
  const marker = "connect-src https:";
  if (!template.includes(marker))
    throw new Error("Connected-tool template is missing its connect-src marker.");
  return template.replace(marker, `connect-src ${origins.join(" ")}`);
}

export function assertSafeCustomOutput(root, output) {
  for (const directory of ["multi-chain-edition", "dash-community-edition"]) {
    const canonicalRoot = resolve(root, "dist", directory);
    const pathFromCanonicalRoot = relative(canonicalRoot, output);
    if (
      pathFromCanonicalRoot === "" ||
      (!pathFromCanonicalRoot.startsWith("..") && !isAbsolute(pathFromCanonicalRoot))
    ) {
      throw new Error(
        `--output cannot write inside ${relative(root, canonicalRoot)}. Canonical release artifacts are reserved for full profile builds.`,
      );
    }
  }
}

/** `path` with its nearest existing folder resolved through every link, the rest as given. */
function realPathOf(path) {
  const rest = [];
  let existing = path;
  while (!existsSync(existing) && dirname(existing) !== existing) {
    rest.unshift(basename(existing));
    existing = dirname(existing);
  }
  return join(realpathSync(existing), ...rest);
}

/**
 * The check of assertSafeCustomOutput on the disk: the page must not be a symbolic link, and its
 * real path, every link on the way followed, must lie outside the real release folders, a linked
 * dist/ included, so that no link leads a custom build over a canonical artifact. It holds before
 * the output's folders are made, from the nearest folder that exists (AUD-035-BLD002).
 */
export function assertSafeCustomOutputOnDisk(root, output) {
  if (lstatSync(output, { throwIfNoEntry: false })?.isSymbolicLink() === true)
    throw new Error("--output must not name a symbolic link.");
  const realOutput = realPathOf(output);
  for (const directory of ["multi-chain-edition", "dash-community-edition"]) {
    const canonicalRoot = realPathOf(resolve(root, "dist", directory));
    const pathFromCanonicalRoot = relative(canonicalRoot, realOutput);
    if (
      pathFromCanonicalRoot === "" ||
      (!pathFromCanonicalRoot.startsWith("..") && !isAbsolute(pathFromCanonicalRoot))
    )
      throw new Error(
        `--output cannot write inside ${relative(root, resolve(root, "dist", directory))}. Canonical release artifacts are reserved for full profile builds.`,
      );
  }
}

/** The page that `--output` names, refused unless it is an .html file outside release folders. */
export function requestedArtifact(root, requestedOutput) {
  const output = resolve(root, requestedOutput);
  if (!output.endsWith(".html")) throw new Error("--output must name an .html file.");
  assertSafeCustomOutput(root, output);
  return output;
}

/**
 * The page a custom Viewer, Scanner or Inspector build writes: the one `--output` names, else the
 * bounded default name of its selection, as the Deriver's (AUD-039-BLD001).
 */
export function customToolArtifact(root, profile, toolId, tool, options, requestedOutput) {
  if (!options.custom && requestedOutput === undefined) return undefined;
  if (requestedOutput !== undefined) return requestedArtifact(root, requestedOutput);
  return defaultCustomArtifact(root, profile, tool.artifactName.replace(/\.html$/u, ""), options);
}

/**
 * The path that `--output` names in `args`, or undefined without it. Throws when the option has no
 * value.
 */
export function parseRequestedOutput(args = process.argv.slice(2)) {
  const inline = args.find((argument) => argument.startsWith("--output="));
  const index = args.indexOf("--output");
  const output = inline?.slice("--output=".length) ?? (index >= 0 ? args[index + 1] : undefined);
  if (
    (inline !== undefined || index >= 0) &&
    (output === undefined || output.trim() === "" || output.startsWith("--"))
  ) {
    throw new Error("--output requires an .html path.");
  }
  return output;
}

/** The file name by which a build's log names the page at `path`. */
export function artifactDisplayName(path) {
  return basename(path);
}
