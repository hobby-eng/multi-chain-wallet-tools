import { isMainScript } from "./run-script.mjs";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BUILD_PROFILES, getToolBuild, profileToolIds } from "./build-profiles.mjs";
import { sidecarRecords } from "./page-sidecar.mjs";
import { ACCOUNT_COIN_GROUP, ACCOUNT_COINS, accountProviderHost } from "./account-coins.mjs";
import { EVM_NETWORKS, evmProviderHosts } from "./evm-networks.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const profile = BUILD_PROFILES["dash-community"];
const DASH_FORBIDDEN_ARTIFACT_PATTERNS = [
  [/\bbitcoin(?:\s+cash)?\b/iu, "Bitcoin"],
  [/\blitecoin\b/iu, "Litecoin"],
  [/\bdogecoin\b/iu, "Dogecoin"],
  [/\bethereum\b/iu, "Ethereum"],
  [/\bSilent Payments?\b/iu, "Silent Payments"],
  [/\bBIP[- ]?352\b/iu, "BIP-352"],
  [/bitcoin-(?:legacy|nested-segwit|native-segwit|taproot)/u, "Bitcoin adapter registration"],
  [/\bethereum\b/u, "Ethereum adapter registration"],
  [
    /\b(?:BIP49|BIP84|BIP86|EIP-55|P2SH-P2WPKH|P2WPKH|P2TR|Ethereum EOA)\b/u,
    "non-Dash protocol copy",
  ],
  [/Multi-Chain (?:Wallet Tools|Edition)/u, "Multi-Chain branding"],
  // The single-key coins of the Multi-Chain Deriver. "Zcash" alone is not one: Dash's Orchard notes
  // name Zcash's protocol, so the transparent adapter is found by its id.
  [/\bbitcoincash\b|\bCashAddr\b/iu, "Bitcoin Cash"],
  [/\b(?:XRP|Tron|Cosmos|Injective|Solana|Stellar|NEAR|Hedera)\b/u, "single-key coin"],
  // Cardano, by its name in any case (its ids and error codes too), its master keys, and the
  // prefixes of its addresses and of its CIP-5 key texts.
  [
    /\b(?:Cardano|Icarus|CIP-1852)\b|\b(?:addr|stake)1|\b(?:root|acct|addr|stake)_x?[sv]k1/iu,
    "Cardano",
  ],
  // Cardano's provider in the connected tools: its name, its API's name and host, the header of the
  // person's key, and that key's field.
  [
    /\bDemeter\b|\bBlockfrost\b|dmtr\.host|\bproject_id\b|cardano-provider-key/iu,
    "Cardano provider",
  ],
  [/\bzcash\b|Zcash transparent|\bTransparent · BIP44\b/u, "Zcash transparent adapter"],
  // Zcash's Sapling keys, by their ZIP-32 personalization, the word Sapling of the tab and its texts,
  // the prefixes of their key texts and a zs1 address (75 Bech32 characters after its prefix); Dash's
  // Orchard has none of these.
  [
    /ZcashIP32Sapling|\bSapling\b|\bzxviews1|secret-extended-key-main|\bzs1[02-9ac-hj-np-z]{75}\b/u,
    "Zcash Sapling",
  ],
  // Zcash's Orchard keys: the binding's error codes, the module's name and the tab's label. Dash's
  // own Orchard module names none of these.
  [/zcash\.orchard\.|zcash_orchard_wasm|\bShielded Orchard and Sapling\b/u, "Zcash Orchard"],
  // The stablecoins (USDT, USDC) by name and their Network picker's markup. The generic token
  // plumbing of the Deriver's script (the "#token-network" lookup, the derivation stream's label
  // hook) is code without a token and stays allowed; only a token or its picker is refused.
  [/\bUSD[CT]\b|\bstablecoins?\b|\bTether\b/iu, "stablecoin"],
  [/\bid=["']?(?:bip85-wallet-)?token-(?:network|fee)/u, "stablecoin network picker"],
  // The Deriver's Avalanche and BNB Smart Chain, by name, by an X- or P-Chain address prefix and by
  // the Binance-Peg copies of the stablecoins; Polygon is among the EVM networks below.
  [/\bAvalanche\b|\bavax1|\bBNB Smart Chain\b|\bBinance-Peg\b/u, "Avalanche or BNB Smart Chain"],
  // The EVM networks of the connected tools, by name ("Base" is too common a word; the endpoint
  // pattern finds it), by endpoint and by their chain-id request.
  ...EVM_NETWORKS.filter(({ label }) => label !== "Base").map(({ label }) => [
    new RegExp(`\\b${label.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}\\b`, "u"),
    `EVM network ${label}`,
  ]),
  [
    new RegExp(
      [
        ...EVM_NETWORKS.flatMap(evmProviderHosts).map((host) => host.replaceAll(".", "\\.")),
        "\\beth_chainId\\b",
      ].join("|"),
      "u",
    ),
    "EVM endpoint",
  ],
  // The account coins of the connected tools: their group, endpoints and Solana's batch request
  // (the single-key coin pattern above forbids their names).
  [
    new RegExp(
      [
        `\\b${ACCOUNT_COIN_GROUP}\\b`,
        ...ACCOUNT_COINS.map(accountProviderHost).map((host) => host.replaceAll(".", "\\.")),
        "\\bgetMultipleAccounts\\b",
      ].join("|"),
      "u",
    ),
    "account coin endpoint",
  ],
];

const DASH_DERIVATION_ADAPTER_IDS = new Set([
  "dash-core",
  "dash-legacy-mobile",
  "dash-platform",
  "dash-identity",
  "dash-identity-funding",
  "dash-masternode",
  "dash-dashpay",
  "dash-multisig-p2sh",
  "dash-multisig-core-pkh",
  "dash-shielded",
]);
const DASH_RECOVERY_ADAPTER_IDS = new Set(["dash"]);

function registeredAdapterViolations(html) {
  const violations = [];
  const normalized = html.replaceAll('\\"', '"');
  for (const match of normalized.matchAll(/\bid:"([^"]+)",group:"([^"]+)"/gu)) {
    if (!DASH_DERIVATION_ADAPTER_IDS.has(match[1]) || match[2] !== "Dash") {
      violations.push(`non-Dash derivation adapter registration: ${match[1]}`);
    }
  }
  for (const match of normalized.matchAll(/\bid:"([^"]+)",label:"([^"]+)",networks:\[/gu)) {
    if (!DASH_RECOVERY_ADAPTER_IDS.has(match[1]) || match[2] !== "Dash") {
      violations.push(`non-Dash recovery adapter registration: ${match[1]}`);
    }
  }
  return violations;
}

/** The shortest base64 run taken for an embedded binary rather than text or code. */
const EMBEDDED_BINARY_RUN = 512;

/** Whether the UTF-16 code is a base64 character (A–Z, a–z, 0–9, "+", "/", "="). */
function isBase64Code(code) {
  return (
    (code >= 0x30 && code <= 0x39) ||
    (code >= 0x41 && code <= 0x5a) ||
    (code >= 0x61 && code <= 0x7a) ||
    code === 0x2b ||
    code === 0x2f ||
    code === 0x3d
  );
}

/**
 * `html` without its base64 runs of embedded WebAssembly, images and compressed data: a short word
 * could appear in them by chance, as "+XRP/" might, and no word of their content can, so the
 * lexical scan leaves them out. Adapter registrations are code, which no such run holds. A linear
 * scan, since a regular expression over a 12 MB run exhausts the stack.
 */
function withoutEmbeddedBinary(html) {
  const kept = [];
  let from = 0;
  let run = -1;
  for (let at = 0; at <= html.length; at += 1) {
    if (at < html.length && isBase64Code(html.charCodeAt(at))) {
      if (run < 0) run = at;
      continue;
    }
    if (run >= 0 && at - run >= EMBEDDED_BINARY_RUN) {
      kept.push(html.slice(from, run));
      from = at;
    }
    run = -1;
  }
  kept.push(html.slice(from));
  return kept.join("");
}

/**
 * What the connected tools' Dash Community artifacts must not hold besides the patterns above: the
 * account coin TON by name. The shared pattern cannot name it yet, since the Dash Community
 * Deriver's phrase generation writes "TON phrase" (noted for the Deriver's audit).
 */
const DASH_CONNECTED_TOOL_PATTERNS = [[/\bTON\b/u, "account coin TON"]];

/** The violations of a connected tool's (the Scanner's or the Viewer's) Dash Community artifact. */
export function findDashConnectedToolViolations(html) {
  const text = withoutEmbeddedBinary(html);
  return [
    ...findDashArtifactViolations(html),
    ...DASH_CONNECTED_TOOL_PATTERNS.filter(([pattern]) => pattern.test(text)).map(
      ([, label]) => label,
    ),
  ];
}

export function findDashArtifactViolations(html) {
  const protocolNeutralHtml = withoutEmbeddedBinary(html).replace(/(['"`])Bitcoin seed\1/gu, "");
  const lexicalViolations = DASH_FORBIDDEN_ARTIFACT_PATTERNS.filter(([pattern]) =>
    pattern.test(protocolNeutralHtml),
  ).map(([, label]) => label);
  return [...new Set([...lexicalViolations, ...registeredAdapterViolations(protocolNeutralHtml)])];
}

const DASH_INSPECTOR_SHARED_DECODER_ALLOWLIST = [
  // Refusal/descriptive branches in the shared descriptor decoder, no implementation on Dash.
  [/\bSilent Payments?\b/giu, 4, "Silent Payments shared-decoder terms"],
  [/\bBIP[- ]?352\b/giu, 1, "BIP-352 shared-decoder terms"],
  [/\bbitcoin\b/giu, 71, "Bitcoin shared-decoder terms"],
  [/\bP2WPKH\b/gu, 2, "P2WPKH shared-decoder terms"],
  [/\bP2TR\b/gu, 3, "P2TR shared-decoder terms"],
  [/\bTaproot\b/gu, 48, "Taproot shared-decoder terms"],
  [/\bMuSig(?:2)?\b/gu, 41, "MuSig shared-decoder terms"],
  [/\brawtr\b/gu, 13, "rawtr shared-decoder terms"],
  [/\bmulti_a\b/gu, 43, "multi_a shared-decoder terms"],
];

export function findDashInspectorArtifactViolations(html) {
  const scriptStart = html.indexOf("<script>");
  const scriptEnd = html.lastIndexOf("</script>");
  if (scriptStart < 0 || scriptEnd <= scriptStart)
    return ["missing Inspector inline script boundary"];
  const markup = html.slice(0, scriptStart) + html.slice(scriptEnd + "</script>".length);
  const allowedScopeCopy = markup
    .replaceAll("SegWit, Taproot, Schnorr, and MuSig2 are excluded", "")
    .replaceAll("SegWit, Taproot, Schnorr, MuSig2, and their PSBT fields are rejected", "");
  const violations = findDashArtifactViolations(allowedScopeCopy);
  for (const [pattern, maximum, label] of DASH_INSPECTOR_SHARED_DECODER_ALLOWLIST) {
    const count = [...html.matchAll(pattern)].length;
    if (count > maximum)
      violations.push(`${label} exceed reviewed allowlist: ${count} > ${maximum}`);
  }
  for (const [pattern, label] of [
    [/btcutil-js/u, "Bitcoin BIP322 implementation"],
    [/BIP0322-signed-message/u, "Bitcoin BIP322 message framing"],
    [/TapTweak/u, "Bitcoin Taproot tweak implementation"],
    [/keyAggregate/u, "Bitcoin MuSig2 aggregation implementation"],
    [/\bethereum\b/iu, "Ethereum code or copy"],
    [
      /\b(?:BIP49|BIP84|BIP86|EIP-55|P2SH-P2WPKH|Ethereum EOA)\b/u,
      "non-Dash protocol implementation",
    ],
  ])
    if (pattern.test(html)) violations.push(label);
  return [...new Set(violations)];
}

function verifyDashCommunityArtifacts(projectRoot = root) {
  for (const toolId of profileToolIds(profile)) {
    const tool = getToolBuild(profile, toolId);
    const path = resolve(projectRoot, "dist", tool.artifactRelativePath);
    const html = readFileSync(path, "utf8");
    for (const marker of [
      profile.editionName,
      `profile:"${profile.id}"`,
      `edition:"${profile.editionName}"`,
      `releaseRepository:"${profile.releaseRepository}"`,
      `<title>${tool.documentTitle}</title>`,
      // The primary button takes the Dash theme's button token, whose default is Dash blue.
      ".primary{background:var(--dash-surface-button-3)",
      /--dash-surface-button-3:\s*#008de4/u,
      // The Dash default theme's page background.
      /--bg:\s*#102f63/u,
      "var(--dash-deep-blue)",
    ]) {
      if (typeof marker === "string" ? !html.includes(marker) : !marker.test(html)) {
        throw new Error(`${tool.artifactName} is missing Dash Community marker: ${marker}`);
      }
    }
    const violations =
      toolId === "psbt-inspector"
        ? findDashInspectorArtifactViolations(html)
        : toolId === "discovery-scanner" || toolId === "activity-viewer"
          ? findDashConnectedToolViolations(html)
          : findDashArtifactViolations(html);
    if (violations.length > 0) {
      throw new Error(
        `${tool.artifactName} contains forbidden non-Dash adapter, registration, or user-facing copy: ${violations.join(", ")}`,
      );
    }
    const digest = createHash("sha256").update(html).digest("hex");
    if (!sidecarRecords(path, digest, tool.artifactName)) {
      throw new Error(
        `${tool.artifactName} metadata sidecar does not use the Dash Community filename.`,
      );
    }
  }

  const keyTool = getToolBuild(profile, "key-derivation");
  const keyArtifact = readFileSync(
    resolve(projectRoot, "dist", keyTool.artifactRelativePath),
    "utf8",
  );
  // Zcash's Orchard module, by its bytes: the lexical scan leaves embedded base64 out.
  const zcashOrchardWasm = readFileSync(
    resolve(projectRoot, "packages/zcash-orchard-wasm/generated/zcash_orchard_wasm_bg.wasm"),
  ).toString("base64");
  if (keyArtifact.includes(zcashOrchardWasm.slice(0, 4096)))
    throw new Error("Dash Community key derivation artifact embeds the Zcash Orchard module.");
  for (const adapterId of [
    "dash-core",
    "dash-legacy-mobile",
    "dash-platform",
    "dash-identity",
    "dash-identity-funding",
    "dash-masternode",
    "dash-dashpay",
    "dash-multisig-p2sh",
    "dash-multisig-core-pkh",
    "dash-shielded",
  ]) {
    if (!keyArtifact.includes(adapterId)) {
      throw new Error(`Dash Community key derivation artifact omitted ${adapterId}.`);
    }
  }
  console.log(
    "Verified Dash Community artifact branding, filenames, metadata, and non-Dash code/copy exclusion.",
  );
}

if (isMainScript(import.meta.url)) {
  verifyDashCommunityArtifacts();
}
