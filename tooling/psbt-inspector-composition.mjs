import { resolve } from "node:path";
import { PSBT_INSPECTOR_COINS, PSBT_INSPECTOR_COIN_IDS } from "./psbt-inspector-coins.mjs";

const BIP38_INPUTS = [
  "/bip38-feature.ts",
  "/bip38-decryptor.ts",
  "/bip38-input.ts",
  "/bip38-batch.ts",
  "/bip38-results.ts",
  "/bip38-result-list.ts",
  "/bip38-encryptor.ts",
  "/bip38-encryption-results.ts",
];

/** The stand-in module of each feature a build leaves out, by the import path that names it. */
export const DISABLED_INSPECTOR_MODULES = {
  "./bip38-decryptor.js":
    "export async function decryptBip38Key(){ throw new Error('BIP38 decryption is not included in this build.'); }",
  "./bip38-encryptor.js":
    "export async function encryptBip38Key(){ throw new Error('BIP38 encryption is not included in this build.'); }",
  // The Script decoder imports DescriptorError to tell a descriptor's refusals apart; without the
  // descriptor decoder none is ever thrown, but the class must exist (AUD-035-BLD006).
  "./descriptor.js":
    "const unavailable=()=>{throw new Error('Descriptor decoding is not included in this build.');}; export const decodeDescriptor=unavailable; export class DescriptorDecoder { constructor(){ unavailable(); } static selection(){ return unavailable(); } } export class DescriptorError extends Error {}",
  "./multisig-wallet.js":
    "const unavailable=()=>{throw new Error('Multisig wallet generation is not included in this build.');}; export const buildConcreteMultisigWallet=unavailable, buildRangedWallet=unavailable; export const branchLabel=unavailable;",
  "./policy.js":
    "const unavailable=()=>{throw new Error('Policy Builder is not included in this build.');}; export const buildPolicy=unavailable, policyHex=unavailable;",
  "./preimage.js":
    "export function calculatePhrasePreimage(){ throw new Error('Policy preimage tools are not included in this build.'); }",
  "./psbt.js":
    "const unavailable=()=>{throw new Error('PSBT decoding is not included in this build.');}; export const describeScript=unavailable, feeUnavailableReason=unavailable, inputOutpoints=unavailable, pairName=unavailable, pairSummary=unavailable, parsePsbt=unavailable, parsedTransactionId=unavailable;",
  "./script.js":
    "export function decodeScript(){ throw new Error('Script decoding is not included in this build.'); } export class MalformedScriptError extends Error {}",
  "./message-verifier.js":
    "export async function verifySignedMessage(){ throw new Error('Message verification is not included in this build.'); }",
  "./signing-commitments.js":
    "const unavailable=()=>{throw new Error('PSBT decoding is not included in this build.');}; export const analyzeInputSigning=unavailable, commitmentRows=unavailable, scriptSigSighashLabel=unavailable;",
  "./transaction-display.js":
    "const unavailable=()=>{throw new Error('PSBT transaction display is not included in this build.');}; export const describeOpReturn=unavailable, describePreviousScriptSig=unavailable, feeRateText=unavailable;",
  "./dash-import.js":
    "export function buildDashCoreImport(){ throw new Error('Dash support is not included in this build.'); }",
};

/**
 * The policy engine (policy.ts) compiles the wallet's scripts as well as the builder's
 * (multisig-wallet.ts), so it is left out only when both features are. The stub and the bundle
 * check below both ask this (R63 M-1).
 */
function includesPolicyEngine(options) {
  return options.has("policy-builder") || options.has("multisig-wallet");
}

function selectedAliases(root, options) {
  const aliases = new Map();
  const disable = (path) => aliases.set(path, DISABLED_INSPECTOR_MODULES[path]);
  if (!options.has("bip38-decrypt")) {
    disable("./bip38-decryptor.js");
    disable("./bip38-encryptor.js");
  }
  if (!options.has("descriptor-decoder")) disable("./descriptor.js");
  if (!includesPolicyEngine(options)) disable("./policy.js");
  if (!options.has("policy-builder")) disable("./preimage.js");
  if (!options.has("multisig-wallet")) disable("./multisig-wallet.js");
  if (!options.has("message-verification")) disable("./message-verifier.js");
  if (!options.has("psbt-decoder")) {
    disable("./signing-commitments.js");
    disable("./transaction-display.js");
  }
  if (
    !options.has("psbt-decoder") &&
    !options.has("script-decoder") &&
    !options.has("descriptor-decoder")
  ) {
    disable("./psbt.js");
    disable("./script.js");
  }
  if (!options.hasCoin("dash")) disable("./dash-import.js");
  if (options.has("message-verification")) {
    // Bitcoin's BIP-322 verifier, the compact verifier of the other coins, or both.
    const compact = PSBT_INSPECTOR_COIN_IDS.some((id) => id !== "bitcoin" && options.hasCoin(id));
    aliases.set(
      "./message-verifier.js",
      options.hasCoin("bitcoin") && compact
        ? resolve(root, "apps/psbt-inspector/src/message-verifier.ts")
        : options.hasCoin("bitcoin")
          ? resolve(root, "apps/psbt-inspector/src/message-verifier-bitcoin.ts")
          : resolve(root, "apps/psbt-inspector/src/message-verifier-compact.ts"),
    );
  }
  return aliases;
}

/** A coin's camelCase prefix of its self-test exports: bitcoinCash for "bitcoin-cash". */
const checkPrefix = (id) => id.replace(/-([a-z])/gu, (_, letter) => letter.toUpperCase());
/** A coin's facts export (apps/psbt-inspector/src/coins/<id>.ts): BITCOIN_CASH for "bitcoin-cash". */
const factsExport = (id) => id.toUpperCase().replaceAll("-", "_");

/** The Inspector coins of the build, in menu order. */
function selectedPsbtCoins(options) {
  return PSBT_INSPECTOR_COINS.filter(({ id }) => options.hasCoin(id));
}

/**
 * The coin registry of the build (apps/psbt-inspector/src/inspector-coins.ts): the facts of its
 * coins only, so that a build without a coin holds none of its facts or text.
 */
export function selectedCoinRegistrySource(root, options) {
  const coins = selectedPsbtCoins(options);
  return [
    ...coins.map(
      ({ id }) =>
        `import { ${factsExport(id)} } from ${JSON.stringify(resolve(root, `apps/psbt-inspector/src/coins/${id}.ts`))};`,
    ),
    `export const INSPECTOR_COINS = [${coins.map(({ id }) => factsExport(id)).join(", ")}];`,
  ].join("\n");
}

/** The graph markers of a coin's own Inspector modules, which no build without it may hold. */
export function psbtCoinMarkers(id) {
  return [
    `/psbt-inspector/src/coins/${id}.ts`,
    `/psbt-inspector/src/self-test-${id}.ts`,
    `/psbt-inspector/src/self-test-vectors-${id}.ts`,
    ...(id === "bitcoin" || id === "dash" ? [] : [`/coin-protocols/src/coins/${id}/`]),
    ...(id === "bitcoin-cash"
      ? [
          "/psbt-inspector/src/coins/bitcoin-cash-sighash.ts",
          "/psbt-inspector/src/cash-tokens.ts",
          "/crypto-core/src/cashaddr.ts",
        ]
      : []),
  ];
}

/**
 * The known answers of the selected features for the selected coins (self-test-<coin>.ts): quick
 * ones at every start, slower ones (scrypt, the BIP-322 library) in the full self-test only, but
 * for the first of them in a build that has no quick one, such as one of BIP38 alone. A
 * build without a coin carries none of that coin's checks or vectors. Each check is the coin's
 * export `<coin><Check>`, for the coins of tooling/psbt-inspector-coins.mjs that have it.
 */
export function selectedSelfTestSource(root, options) {
  const every = () => true;
  const check = (feature, stage, name, has = every) => ({ feature, stage, name, has });
  const checks = [
    check("psbt-decoder", "startup", "PsbtDecoder"),
    check("script-decoder", "startup", "ScriptDecoder"),
    check("policy-builder", "startup", "PolicyBuilder"),
    check("multisig-wallet", "startup", "MultisigWallet", ({ wallet }) => wallet),
    check("message-verification", "startup", "MessageVerification"),
    check("message-verification", "full", "Bip322Verification", ({ id }) => id === "bitcoin"),
    check("bip38-decrypt", "full", "Bip38Decrypt", ({ bip38 }) => bip38),
  ];
  const coins = selectedPsbtCoins(options);
  const symbols = Object.fromEntries(coins.map(({ id }) => [id, []]));
  const startup = [];
  const full = [];
  for (const { feature, stage, name, has } of checks) {
    if (!options.has(feature)) continue;
    for (const coin of coins.filter(has)) {
      const symbol = `${checkPrefix(coin.id)}${name}`;
      symbols[coin.id].push(symbol);
      (stage === "startup" ? startup : full).push(symbol);
    }
  }
  // The descriptor checksum vector is the same for every chain: one check is enough, from the
  // first coin that reads descriptors.
  const descriptorCoin = coins.find(({ descriptors }) => descriptors);
  if (options.has("descriptor-decoder") && descriptorCoin !== undefined) {
    const symbol = `${checkPrefix(descriptorCoin.id)}DescriptorDecoder`;
    symbols[descriptorCoin.id].push(symbol);
    startup.push(symbol);
  }
  // A build whose features have slower checks only runs the first of them at every start: with none
  // the startup badge would report a pass that checked nothing (AUD-046-BLD001).
  if (startup.length === 0) startup.push(...full.splice(0, 1));
  const imports = Object.entries(symbols)
    .filter(([, names]) => names.length > 0)
    .map(
      ([coin, names]) =>
        `import { ${names.join(", ")} } from ${JSON.stringify(resolve(root, `apps/psbt-inspector/src/self-test-${coin}.ts`))};`,
    );
  return { imports, startup, full };
}

/**
 * The esbuild plugin that gives the Inspector's selected modules the coins and features of
 * `options`, after `basePlugin`'s own setup where one is given.
 */
export function createPsbtCompositionPlugin(root, options, basePlugin) {
  const aliases = selectedAliases(root, options);
  const installers = [];
  const featureImports = [];
  if (options.has("psbt-decoder")) {
    featureImports.push(
      `import { installPsbtDecoderFeature } from ${JSON.stringify(resolve(root, "apps/psbt-inspector/src/psbt-decoder-feature.ts"))};`,
    );
    installers.push("installPsbtDecoderFeature()");
  }
  if (options.has("script-decoder") || options.has("descriptor-decoder")) {
    featureImports.push(
      `import { installScriptDecoderFeature } from ${JSON.stringify(resolve(root, "apps/psbt-inspector/src/script-decoder-feature.ts"))};`,
    );
    installers.push(
      `installScriptDecoderFeature({ script: ${options.has("script-decoder")}, descriptor: ${options.has("descriptor-decoder")} })`,
    );
  }
  if (options.has("policy-builder")) {
    featureImports.push(
      `import { installPolicyBuilderFeature } from ${JSON.stringify(resolve(root, "apps/psbt-inspector/src/policy-builder-feature.ts"))};`,
    );
    installers.push("installPolicyBuilderFeature()");
  }
  if (options.has("multisig-wallet")) {
    featureImports.push(
      `import { installMultisigWalletFeature } from ${JSON.stringify(resolve(root, "apps/psbt-inspector/src/multisig-wallet-feature.ts"))};`,
    );
    installers.push("installMultisigWalletFeature()");
  }
  if (options.has("message-verification")) {
    featureImports.push(
      `import { installMessageVerificationFeature } from ${JSON.stringify(resolve(root, "apps/psbt-inspector/src/message-verification-feature.ts"))};`,
    );
    installers.push("installMessageVerificationFeature()");
  }
  if (options.has("bip38-decrypt")) {
    featureImports.push(
      `import { installBip38Feature } from ${JSON.stringify(resolve(root, "apps/psbt-inspector/src/bip38-feature.ts"))};`,
    );
    installers.push("installBip38Feature()");
  }
  const selfTests = selectedSelfTestSource(root, options);
  const coinRegistry = selectedCoinRegistrySource(root, options);
  const featureSelection = `${featureImports.join("\n")}\n${selfTests.imports.join("\n")}\nexport function installSelectedPsbtFeatures(){ ${installers.join("; ")}; }\nexport function selectedSelfTests(){ return { startup: [${selfTests.startup.join(", ")}], full: [${selfTests.full.join(", ")}] }; }`;
  return {
    name: "psbt-inspector-composition",
    setup(build) {
      build.onResolve({ filter: /^\.\/feature-selection\.js$/ }, () => ({
        path: "selected-features",
        namespace: "ckd-psbt-selection",
      }));
      build.onLoad({ filter: /.*/, namespace: "ckd-psbt-selection" }, () => ({
        contents: featureSelection,
        loader: "ts",
        resolveDir: root,
      }));
      build.onResolve({ filter: /^\.\/inspector-coins\.js$/ }, ({ importer }) =>
        importer.replaceAll("\\", "/").includes("/apps/psbt-inspector/src/")
          ? { path: "selected-coins", namespace: "ckd-psbt-coins" }
          : undefined,
      );
      build.onLoad({ filter: /.*/, namespace: "ckd-psbt-coins" }, () => ({
        contents: coinRegistry,
        loader: "ts",
        resolveDir: root,
      }));
      build.onResolve(
        {
          filter:
            /^\.\/(?:bip38-decryptor|bip38-encryptor|descriptor|multisig-wallet|policy|preimage|psbt|script|message-verifier|signing-commitments|transaction-display|dash-import)\.js$/,
        },
        ({ path, importer }) => {
          if (!importer.replaceAll("\\", "/").includes("/apps/psbt-inspector/src/"))
            return undefined;
          const selected = aliases.get(path);
          if (selected === undefined) return undefined;
          return typeof selected === "string" && selected.startsWith("/")
            ? { path: selected }
            : { path, namespace: "ckd-disabled-psbt" };
        },
      );
      build.onLoad({ filter: /.*/, namespace: "ckd-disabled-psbt" }, ({ path }) => ({
        contents: aliases.get(path),
        loader: "ts",
      }));
      basePlugin?.setup(build);
    },
  };
}

/**
 * The Inspector's page template for the coins and features of `options`: the other coins' options
 * and the marked blocks of unselected features taken out.
 */
export function applyPsbtCompositionTemplate(template, options) {
  let rendered = template;
  for (const coin of PSBT_INSPECTOR_COIN_IDS) {
    if (!options.hasCoin(coin))
      rendered = rendered.replace(
        new RegExp(`<option value=["']${coin}["'][^>]*>[^<]*<\\/option>`, "giu"),
        "",
      );
  }
  const modes = {
    inspector: options.has("psbt-decoder"),
    script: options.has("script-decoder") || options.has("descriptor-decoder"),
    builder: options.has("policy-builder"),
    wallet: options.has("multisig-wallet"),
    verify: options.has("message-verification"),
    bip38: options.has("bip38-decrypt"),
  };
  for (const [mode, included] of Object.entries(modes)) {
    if (!included)
      rendered = rendered.replace(
        new RegExp(`<button[^>]*data-mode=["']${mode}["'][\\s\\S]*?<\\/button>`, "iu"),
        "",
      );
  }
  const fragments = {
    "psbt-decoder": options.has("psbt-decoder"),
    "script-tools": options.has("script-decoder") || options.has("descriptor-decoder"),
    "policy-builder": options.has("policy-builder"),
    "multisig-wallet": options.has("multisig-wallet"),
    "message-verification": options.has("message-verification"),
    // The embedded btcutil-js verifies BIP-322 messages, in a build with Bitcoin only.
    "bitcoin-message-verification":
      options.hasCoin("bitcoin") && options.has("message-verification"),
    "bip38-decrypt": options.has("bip38-decrypt"),
  };
  for (const [feature, included] of Object.entries(fragments)) {
    const start = `<!-- ckd-feature:${feature}:start -->`;
    const end = `<!-- ckd-feature:${feature}:end -->`;
    const block = new RegExp(`\\s*${start}[\\s\\S]*?${end}`, "u");
    rendered = included
      ? rendered.replaceAll(start, "").replaceAll(end, "")
      : rendered.replace(block, "");
  }
  return rendered;
}

/**
 * Refuses an Inspector bundle graph (`inputs`, its module paths) that holds a module of a feature
 * `options` leaves out, or lacks one it selects.
 */
export function assertPsbtComposition(options, inputs) {
  const normalized = inputs.map((input) => input.replaceAll("\\\\", "/"));
  const markers = {
    "psbt-decoder": [
      "/psbt-decoder-feature.ts",
      "/signing-commitments.ts",
      "/transaction-display.ts",
    ],
    "script-decoder": ["/script-decoder-feature.ts", "/script-decoder.ts"],
    "bip38-decrypt": [...BIP38_INPUTS, "/crypto-core/src/bip38.ts"],
    "descriptor-decoder": ["/psbt-inspector/src/descriptor.ts"],
    "policy-builder": ["/psbt-inspector/src/preimage.ts"],
    "multisig-wallet": ["/psbt-inspector/src/multisig-wallet.ts"],
    "message-verification": [
      "/message-verifier-bitcoin.ts",
      "/message-verifier-compact.ts",
      "/message-verifier.ts",
      "/compact-message-verifier.ts",
    ],
  };
  for (const [feature, forbidden] of Object.entries(markers)) {
    if (options.has(feature) || (feature === "script-decoder" && options.has("descriptor-decoder")))
      continue;
    const leaked = normalized.filter((input) => forbidden.some((marker) => input.includes(marker)));
    if (leaked.length)
      throw new Error(
        `PSBT Inspector excluded ${feature}, but its modules remain:\n${leaked.join("\n")}`,
      );
  }
  if (!includesPolicyEngine(options)) {
    const leaked = normalized.filter((input) => input.includes("/psbt-inspector/src/policy.ts"));
    if (leaked.length)
      throw new Error(
        `PSBT Inspector excluded policy-builder and multisig-wallet, but the policy engine remains:\n${leaked.join("\n")}`,
      );
  }
  if (!options.hasCoin("bitcoin")) {
    const leaked = normalized.filter(
      (input) =>
        input.includes("/bip322-verifier.ts") ||
        input.includes("/message-verifier-bitcoin.ts") ||
        input.includes("/self-test-bitcoin.ts"),
    );
    if (leaked.length)
      throw new Error(
        `Dash-only PSBT Inspector contains Bitcoin verifier modules:\n${leaked.join("\n")}`,
      );
  }
  // A build of Bitcoin alone verifies messages with BIP-322 only.
  if (!PSBT_INSPECTOR_COIN_IDS.some((id) => id !== "bitcoin" && options.hasCoin(id))) {
    const leaked = normalized.filter((input) => input.includes("/compact-message-verifier.ts"));
    if (leaked.length)
      throw new Error(
        `Bitcoin-only PSBT Inspector contains the compact message verifier:\n${leaked.join("\n")}`,
      );
  }
  const requireInput = (feature, marker) => {
    if (!normalized.some((input) => input.includes(marker)))
      throw new Error(
        `PSBT Inspector selected ${feature}, but ${marker} is absent from the bundle graph.`,
      );
  };
  const requiredFeatureModules = {
    "psbt-decoder": [
      "/psbt-decoder-feature.ts",
      "/psbt.ts",
      "/signing-commitments.ts",
      "/transaction-display.ts",
    ],
    "policy-builder": ["/policy-builder-feature.ts", "/policy.ts", "/preimage.ts"],
    "multisig-wallet": ["/multisig-wallet-feature.ts", "/multisig-wallet.ts", "/policy.ts"],
    "message-verification": ["/message-verification-feature.ts"],
    "bip38-decrypt": BIP38_INPUTS,
  };
  for (const [feature, markers] of Object.entries(requiredFeatureModules)) {
    if (options.has(feature)) for (const marker of markers) requireInput(feature, marker);
  }
  if (options.has("script-decoder") || options.has("descriptor-decoder")) {
    requireInput("script/descriptor tools", "/script-decoder-feature.ts");
    requireInput("script/descriptor tools", "/script-decoder.ts");
  }
  if (options.has("script-decoder")) requireInput("script-decoder", "/script.ts");
  if (options.has("descriptor-decoder")) requireInput("descriptor-decoder", "/descriptor.ts");
  // Each coin's facts, checks and coin-only modules belong to builds with that coin.
  for (const id of PSBT_INSPECTOR_COIN_IDS.filter((coin) => !options.hasCoin(coin))) {
    const markers = psbtCoinMarkers(id);
    const leaked = normalized.filter((input) => markers.some((marker) => input.includes(marker)));
    if (leaked.length)
      throw new Error(`PSBT Inspector without ${id} contains its modules:\n${leaked.join("\n")}`);
  }
}
