import { orderCoins } from "../packages/coin-protocols/src/coins/coin-order.ts";
import {
  ACCOUNT_SHARED_MARKERS,
  accountFormFiles,
  accountFormModule,
  accountReadersSource,
  selectedAccountCoins,
  unselectedAccountMarkers,
} from "./account-coins.mjs";
import {
  EVM_HISTORY_MARKERS,
  hasEvmHistory,
  isEvmCoin,
  selectedEvmHistoryNetworks,
  selectedEvmNetworks,
} from "./evm-networks.mjs";
import { BITCOIN_PROVIDERS } from "./bitcoin-providers.mjs";
import { CARDANO_PROVIDER } from "./cardano-provider.mjs";
import {
  selectedTokenRows,
  STABLECOIN_IDS,
  stablecoinLabel,
  TOKEN_SHARED_MARKERS,
  tokenFormModule,
  tokenServiceSource,
  unselectedTokenMarkers,
} from "./stablecoins.mjs";
import { TOOL_MANIFESTS } from "./tool-manifests.mjs";
import { replaceBalancedElement as replaceHtmlElement } from "./html-elements.mjs";
import { applyReleasePassport } from "./release-passports.mjs";
import { resolve } from "node:path";

export function activityViewerEntry(root, options) {
  const module = (file) => JSON.stringify(resolve(root, file));
  const imports = [];
  const start = [];
  if (options.hasCoin("dash")) {
    // First, so that the build's fetch allowlist holds before any other module is evaluated.
    imports.push(`import ${module("packages/network-boundary/src/build-fetch-allowlist.ts")};`);
    imports.push(
      `import { startActivityViewer } from ${module("apps/activity-viewer/src/start.ts")};`,
    );
    start.push("const view = startActivityViewer();");
  } else {
    imports.push(
      `import { BUILD_INFO } from ${module("packages/build-security/src/build-info.ts")};`,
    );
    imports.push(
      `import { createPublicAddressActivityView } from ${module("apps/activity-viewer/src/public-address-view.ts")};`,
    );
    start.push("const view = createPublicAddressActivityView(document, BUILD_INFO);");
  }
  if (options.coins.some((coin) => coin !== "dash")) {
    imports.push(
      `import { installExternalActivity } from ${module("apps/activity-viewer/src/external-activity.ts")};`,
    );
    imports.push(
      "import { SELECTED_EXTERNAL_ACTIVITY_ADAPTERS } from 'ckd:selected-activity-adapters';",
    );
    start.push("installExternalActivity(document, view, SELECTED_EXTERNAL_ACTIVITY_ADAPTERS);");
  }
  imports.push(
    `import { startsOnlyAtTopLevel } from ${module("packages/shared-ui/src/top-level-guard.ts")};`,
  );
  // A framed page starts nothing: it shows a message instead of the tool.
  return [...imports, "if (startsOnlyAtTopLevel()) {", ...start, "}"].join("\n");
}

/**
 * The entry of the Orchard boundary's bundle: it starts the boundary with the lookup checks of the
 * build's coins besides Dash (`ckd:selected-lookup-forms`).
 */
export function orchardBoundaryEntry(root) {
  const module = (file) => JSON.stringify(resolve(root, file));
  return [
    // The boundary holds viewing keys: the other transports leave its realm first.
    `import ${module("packages/network-boundary/src/remove-transports.ts")};`,
    "import { SELECTED_LOOKUP_FORMS } from 'ckd:selected-lookup-forms';",
    `import { startOrchardBoundary } from ${module("apps/activity-viewer/src/orchard-boundary-frame.ts")};`,
    "startOrchardBoundary(SELECTED_LOOKUP_FORMS);",
  ].join("\n");
}

/**
 * The lookup checks of the selected coins besides Dash, for the Orchard boundary, which runs each
 * on every typed value before the page may see it: the checks their activity adapters take
 * (bitcoin-lookup-form.ts, evm-lookup-form.ts; each account coin's typed form, with its inlined
 * row). They come from modules that make no request, one per family, and nothing else of a coin
 * enters the boundary.
 */
function selectedLookupFormsSource(root, options) {
  const module = (file) => JSON.stringify(resolve(root, file));
  const forms = [];
  const evm = selectedEvmNetworks(options);
  const accounts = selectedAccountCoins(options);
  if (options.hasCoin("bitcoin")) forms.push("BITCOIN_LOOKUP_FORM");
  if (options.hasCoin("cardano")) forms.push("CARDANO_LOOKUP_FORM");
  for (const { id } of evm) forms.push(`evmLookupForm(${JSON.stringify(id)})`);
  const apis = [...new Set(accounts.map(({ api }) => api))].map(accountFormModule);
  const formOf = new Map(apis.map((form) => [form.api, form.symbol]));
  for (const { id, label, api } of accounts)
    forms.push(`accountLookupForm(${JSON.stringify({ id, label })}, ${formOf.get(api)})`);
  // Each stablecoin's check reads a value with its networks' forms, which the networks' own checks
  // already bring (the account coins' forms) or the EVM networks' token form.
  const tokens = selectedTokenRows(options);
  const tokenForms = new Map(
    tokens.map(({ balance }) => [balance.form, tokenFormModule(balance.form)]),
  );
  for (const token of STABLECOIN_IDS.filter((id) => tokens.some((row) => row.token === id))) {
    const networks = tokens
      .filter((row) => row.token === token)
      .map(
        ({ network, balance }) =>
          `{ network: ${JSON.stringify(network)}, form: ${tokenForms.get(balance.form).symbol} }`,
      );
    forms.push(
      `tokenLookupForm(${JSON.stringify({ id: token, label: stablecoinLabel(token) })}, [${networks.join(", ")}])`,
    );
  }
  const lines = [
    ...(options.hasCoin("bitcoin")
      ? [
          `import { BITCOIN_LOOKUP_FORM } from ${module("apps/activity-viewer/src/bitcoin-lookup-form.ts")};`,
        ]
      : []),
    ...(options.hasCoin("cardano")
      ? [
          `import { CARDANO_LOOKUP_FORM } from ${module("apps/activity-viewer/src/cardano-lookup-form.ts")};`,
        ]
      : []),
    ...(evm.length > 0
      ? [`import { evmLookupForm } from ${module("apps/activity-viewer/src/evm-lookup-form.ts")};`]
      : []),
    ...(apis.length === 0
      ? []
      : [
          `import { accountLookupForm } from ${module("packages/public-data-providers/src/account-form.ts")};`,
          ...apis.map(({ symbol, file }) => `import { ${symbol} } from ${module(file)};`),
        ]),
    ...(tokens.length === 0
      ? []
      : [
          `import { tokenLookupForm } from ${module("apps/activity-viewer/src/token-lookup-form.ts")};`,
          ...[...tokenForms.values()]
            .filter(({ form }) => !apis.some(({ api }) => api === form))
            .map(({ symbol, file }) => `import { ${symbol} } from ${module(file)};`),
        ]),
  ];
  return `${lines.join("\n")}\nexport const SELECTED_LOOKUP_FORMS = [${forms.join(", ")}];`;
}

/**
 * The selected public-address adapters: Bitcoin's, one per EVM network with its inlined row, and one
 * per account coin with its inlined row and its api's provider.
 */
function selectedAdaptersSource(root, options) {
  const module = (file) => JSON.stringify(resolve(root, file));
  const lines = [];
  const adapters = [];
  if (options.hasCoin("bitcoin")) {
    lines.push(
      `import { BITCOIN_ACTIVITY_ADAPTER } from ${module("apps/activity-viewer/src/activity-bitcoin.ts")};`,
    );
    adapters.push("BITCOIN_ACTIVITY_ADAPTER");
  }
  // Cardano reads Demeter's Blockfrost-compatible API with the person's own Demeter key, through
  // one reader for the page, so that its pace and the wait after a 429 hold across lookups.
  if (options.hasCoin("cardano")) {
    lines.push(
      `import { createCardanoActivityAdapter } from ${module("apps/activity-viewer/src/activity-cardano.ts")};`,
      `import { BlockfrostReader } from ${module("packages/public-data-providers/src/cardano/blockfrost.ts")};`,
    );
    adapters.push("createCardanoActivityAdapter(new BlockfrostReader())");
  }
  const evm = selectedEvmNetworks(options);
  if (evm.length > 0) {
    lines.push(
      `import { createEvmActivityAdapter } from ${module("apps/activity-viewer/src/activity-evm.ts")};`,
      `import { EvmAccountService } from ${module("packages/public-data-providers/src/evm-service.ts")};`,
      `const evmNetworks = ${JSON.stringify(evm)};`,
      "const evmAccounts = new EvmAccountService(evmNetworks);",
    );
    // A network whose row names a history endpoint reads its history from Blockscout; the others
    // load balance and nonce.
    if (evm.some(hasEvmHistory))
      lines.push(
        `import { EvmHistoryService } from ${module("packages/public-data-providers/src/evm-history-service.ts")};`,
        `const evmHistory = new EvmHistoryService(${JSON.stringify(evm.filter(hasEvmHistory))});`,
      );
    for (const [index, row] of evm.entries())
      adapters.push(
        `createEvmActivityAdapter(evmNetworks[${index}], evmAccounts${hasEvmHistory(row) ? ", evmHistory" : ""})`,
      );
  }
  const accounts = selectedAccountCoins(options);
  const tokens = selectedTokenRows(options);
  // The account coins' readers and the token service share one pace per provider origin.
  if (accounts.length > 0 || tokens.length > 0)
    lines.push(
      `import { OriginPaces } from ${module("packages/public-data-providers/src/pacer.ts")};`,
      "const paces = new OriginPaces();",
    );
  if (accounts.length > 0) {
    const { imports, readers } = accountReadersSource(accounts, module, "paces");
    lines.push(
      `import { createAccountActivityAdapter } from ${module("apps/activity-viewer/src/activity-account.ts")};`,
      `import { AccountStatesService } from ${module("packages/public-data-providers/src/account-states-service.ts")};`,
      ...imports,
      `const accountReaders = ${readers};`,
      "const accountStates = new AccountStatesService(accountReaders);",
    );
    adapters.push(
      "...accountReaders.map((reader) => createAccountActivityAdapter(reader, accountStates))",
    );
  }
  // The stablecoins, each read on the build's networks of it through one token service.
  if (tokens.length > 0) {
    const { imports, service } = tokenServiceSource(tokens, module, true, "paces");
    lines.push(
      `import { createTokenActivityAdapter } from ${module("apps/activity-viewer/src/activity-token.ts")};`,
      ...imports,
      `const tokenService = ${service};`,
    );
    for (const token of STABLECOIN_IDS.filter((id) => tokens.some((row) => row.token === id))) {
      const { symbol } = tokens.find((row) => row.token === token);
      adapters.push(
        `createTokenActivityAdapter(${JSON.stringify({ id: token, label: stablecoinLabel(token), symbol })}, tokenService)`,
      );
    }
  }
  return `${lines.join("\n")}\nexport const SELECTED_EXTERNAL_ACTIVITY_ADAPTERS = [${adapters.join(", ")}];`;
}

/**
 * The virtual modules of a Viewer build: the page's adapters (`ckd:selected-activity-adapters`)
 * and the Orchard boundary's lookup checks (`ckd:selected-lookup-forms`) of the selected coins.
 */
export function createActivityViewerCompositionPlugin(root, options) {
  const sources = new Map([
    ["ckd:selected-activity-adapters", selectedAdaptersSource(root, options)],
    ["ckd:selected-lookup-forms", selectedLookupFormsSource(root, options)],
  ]);
  return {
    name: "activity-viewer-composition",
    setup(build) {
      build.onResolve(
        { filter: /^ckd:selected-(?:activity-adapters|lookup-forms)$/ },
        ({ path }) => ({
          path,
          namespace: "ckd-activity-selection",
        }),
      );
      build.onLoad({ filter: /.*/, namespace: "ckd-activity-selection" }, ({ path }) => ({
        contents: sources.get(path),
        loader: "ts",
        resolveDir: root,
      }));
    },
  };
}

/** The lookup fields of a build without Dash, in the page: one address, or one per line. */
const PUBLIC_ADDRESS_FIELDS = `<div id="viewer-single-input-panel" class="viewer-key-row">
                <div class="viewer-secret-input">
                  <span class="viewer-key-icon" aria-hidden="true">◇</span>
                  <input id="full-viewing-key" type="text" autocomplete="off" autocapitalize="none" data-1p-ignore="true" data-lpignore="true" data-form-type="other" placeholder="Paste a public address" />
                </div>
              </div>
              <div id="viewer-batch-input-panel" class="viewer-batch-input-panel" hidden>
                <textarea id="viewer-batch-input" rows="7" autocomplete="off" autocapitalize="none" data-1p-ignore="true" data-lpignore="true" data-form-type="other" placeholder="One public address per line"></textarea>
              </div>`;

const replaceBalancedElement = (source, openingPattern, replacement = "") =>
  replaceHtmlElement(source, openingPattern, replacement, "Activity Viewer template");

/** The names of the Bitcoin providers of `role` (BITCOIN_PROVIDERS), joined by "and". */
function bitcoinProviders(role) {
  return BITCOIN_PROVIDERS.filter((provider) => provider.role === role)
    .map(({ label }) => label)
    .join(" and ");
}

/**
 * The provider line of a Viewer build without Dash: Bitcoin's providers with what each reads, the
 * EVM networks grouped by the operator of their JSON-RPC (operators in table order) and those with
 * a history by Blockscout, and each account coin's host; the coins of each part, and the account
 * coins, in the coin lists' order (coin-order.ts).
 */
export function activityProviderSummary(options) {
  const names = (rows) => orderCoins(rows, ({ label }) => label).map(({ label }) => label);
  const operators = Map.groupBy(selectedEvmNetworks(options), ({ rpcOperator }) => rpcOperator);
  const histories = names(selectedEvmHistoryNetworks(options));
  return [
    ...(options.hasCoin("bitcoin")
      ? [
          `Bitcoin: balances from ${bitcoinProviders("balances")}, history and fallback from ${bitcoinProviders("history")}`,
        ]
      : []),
    ...(options.hasCoin("cardano") ? ["Cardano: Demeter, with your own Demeter key"] : []),
    ...[...operators].map(([operator, rows]) => `${names(rows).join(", ")}: ${operator} JSON-RPC`),
    ...(histories.length > 0 ? [`${histories.join(", ")} history: Blockscout`] : []),
    ...orderCoins(selectedAccountCoins(options), ({ label }) => label).map(
      ({ label, endpoint }) => `${label}: ${new URL(endpoint).host}`,
    ),
    ...tokenProviderLines(options),
  ].join(" · ");
}

/** Orders two tickers alphabetically. */
const compareText = (first, second) => first.localeCompare(second, "en");

/** The attributions that history providers ask of a public use of their APIs. */
const ATTRIBUTIONS = Object.freeze({
  Routescan: " (Powered by Routescan.io APIs)",
  NearBlocks: " (Powered by NearBlocks.io APIs)",
});

/**
 * The provider lines of a build's stablecoins: their balances come from each network's own
 * provider, named above; each history operator with the networks it serves, and the attributions
 * Routescan and NearBlocks ask for.
 */
function tokenProviderLines(options) {
  const rows = selectedTokenRows(options);
  if (rows.length === 0) return [];
  const symbols = [...new Set(rows.map(({ symbol }) => symbol))].sort(compareText).join(", ");
  const operators = Map.groupBy(
    rows.filter(({ history }) => history !== undefined),
    ({ history }) => history.operator,
  );
  return [
    `${symbols} balances: each network's provider`,
    ...[...operators].map(([operator, histories]) => {
      const tokens = [...new Set(histories.map(({ symbol }) => symbol))]
        .sort(compareText)
        .join(", ");
      const networks = [...new Set(histories.map(({ name }) => name))].join(", ");
      return `${tokens} history on ${networks}: ${operator}${ATTRIBUTIONS[operator] ?? ""}`;
    }),
  ];
}

/**
 * The history limit of a build without Dash: Cardano's lookups read an address's newest
 * transactions up to it, and the page shows it while Cardano is selected (history-limit-field.ts);
 * the other coins read no single entries, so without Cardano it is an empty placeholder.
 */
function publicHistoryField(rendered, options) {
  const opening = /<div\b[^>]*id=["']viewer-history-field["'][^>]*>/iu;
  return options.hasCoin("cardano")
    ? rendered.replace(opening, '<div id="viewer-history-field" hidden>')
    : replaceBalancedElement(rendered, opening, '<div id="viewer-history-field" hidden></div>');
}

/** The page without the field of the person's Cardano provider key, in a build without Cardano. */
function removeUnselectedKeyFields(template, options) {
  if (options.hasCoin("cardano")) return template;
  return replaceBalancedElement(
    template,
    new RegExp(`<div\\b[^>]*id=["']${CARDANO_PROVIDER.fieldId}-block["'][^>]*>`, "iu"),
    "",
  );
}

/**
 * The Viewer's page template for the coins of `options`: the options, rows and texts of the other
 * coins taken out, and without Dash, the Orchard parts and their CSP grants too. Throws when
 * Dash-only text is left in a build without Dash.
 */
export function applyActivityCoinTemplate(template, options) {
  let rendered = template;
  for (const coin of TOOL_MANIFESTS["activity-viewer"].coins) {
    if (!options.hasCoin(coin))
      rendered = rendered.replace(
        new RegExp(`<option value=["']${coin}["'][^>]*>[^<]*<\\/option>`, "giu"),
        "",
      );
  }
  // A coin group none of whose coins was selected leaves no empty <optgroup>.
  rendered = rendered.replace(/<optgroup\b[^>]*>\s*<\/optgroup>/giu, "");
  rendered = removeUnselectedKeyFields(rendered, options);
  // The passport names the libraries that the build bundles, those of a build without Dash too
  // (R66 M-3).
  rendered = applyReleasePassport(rendered, "activity-viewer", options);
  if (!options.hasCoin("dash")) {
    const providerSummary = activityProviderSummary(options);
    // Without Dash the input type is always detected: the Input type row and its choice go.
    rendered = replaceBalancedElement(
      rendered,
      /<div\b[^>]*id=["']viewer-input-type-row["'][^>]*>/iu,
      '<div class="viewer-detection-tabs" hidden></div>',
    );
    rendered = replaceBalancedElement(
      rendered,
      /<div\b[^>]*id=["']viewer-advanced-modes["'][^>]*>/iu,
      '<div id="viewer-advanced-modes" hidden></div>',
    );
    rendered = replaceBalancedElement(
      rendered,
      /<div\b[^>]*id=["']viewer-capability-controls["'][^>]*>/iu,
      '<div id="viewer-capability-controls" hidden></div>',
    );
    rendered = publicHistoryField(rendered, options);
    rendered = replaceBalancedElement(
      rendered,
      /<div\b[^>]*id=["']viewer-batch-controls["'][^>]*>/iu,
      "",
    );
    rendered = replaceBalancedElement(
      rendered,
      /<label\b[^>]*id=["']viewer-input-label["'][^>]*>/iu,
      '<label id="viewer-input-label" for="full-viewing-key">Public address</label>',
    );
    // Without Dash there is no Orchard input to keep apart: the fields are the page's own.
    rendered = replaceBalancedElement(
      rendered,
      /<div\b[^>]*class=["']viewer-key-row["'][^>]*>/iu,
      PUBLIC_ADDRESS_FIELDS,
    );
    rendered = rendered
      .replace(
        "script-src __INLINE_SCRIPT_CSP__ 'wasm-unsafe-eval'",
        "script-src __INLINE_SCRIPT_CSP__",
      )
      .replace("worker-src blob:", "worker-src 'none'")
      .replace(
        /<strong>Viewing keys and public lookups are privacy-sensitive\.<\/strong>[\s\S]*?private-key-like input is erased before any request\./u,
        "<strong>Public addresses remain privacy-sensitive.</strong> This viewer sends each locally validated public address only to the fixed public data providers listed below. Mnemonics, passphrases, private keys, WIF, xprv, descriptors, and extended public keys are rejected.",
      )
      .replace(
        /<label id="viewer-input-label"[\s\S]*?<\/label>/u,
        '<label id="viewer-input-label" for="full-viewing-key">Public address</label>',
      )
      .replace(
        /<p id="viewer-input-help">[\s\S]*?<\/p>/u,
        '<p id="viewer-input-help">The address is validated locally before any request.</p>',
      )
      .replace("Height / protocol", "Height / provider")
      .replace("Recovered shielded activity", "Public address activity")
      .replace(
        "A local view reconstructed from the encrypted pool.",
        "A validated view returned by the selected public provider.",
      )
      .replace(
        /<p class="field-note">\s*<strong>Upstream attribution:<\/strong>[\s\S]*?<\/p>/u,
        `<p class="field-note"><strong>Public data providers:</strong> ${providerSummary}. Exact endpoints, versions, and licenses are recorded in the source distribution.</p>`,
      );
    rendered = replaceBalancedElement(
      rendered,
      /<code\b[^>]*id=["']viewer-runtime["'][^>]*>/iu,
      '<code id="viewer-runtime">Selected public-provider modules · public-address input boundary</code>',
    );
    const residualDashCopy = rendered.match(/.{0,80}\b(?:Dash|Orchard)\b.{0,120}/gu);
    if (residualDashCopy !== null) {
      throw new Error(
        `Activity Viewer build without Dash retained Dash-only HTML copy:\n${residualDashCopy.join("\n")}`,
      );
    }
  }
  return rendered;
}

/**
 * Refuses a Viewer bundle graph (`inputs`, its module paths) that holds a module of a coin
 * `options` leaves out, or lacks one of a coin it selects.
 */
export function assertActivityViewerComposition(options, inputs) {
  const normalized = inputs.map((input) => input.replaceAll("\\", "/"));
  const markers = {
    bitcoin: ["/activity-bitcoin.ts", "/bitcoin-service.ts"],
    cardano: [
      "/activity-cardano.ts",
      "/cardano-lookup-form.ts",
      "/public-data-providers/src/cardano/",
    ],
    dash: [
      "/dash-network/",
      "/activity-viewer/src/start.ts",
      "/activity-viewer/src/view.ts",
      "/dash-core-activity.ts",
      "/dash-transaction-activity.ts",
      "/dash-platform-activity.ts",
      "/dash-identity-activity.ts",
      "/dash-orchard-activity.ts",
      "/orchard-boundary-client.ts",
    ],
  };
  for (const [coin, forbidden] of Object.entries(markers)) {
    if (options.hasCoin(coin)) continue;
    const leaked = normalized.filter((input) => forbidden.some((marker) => input.includes(marker)));
    if (leaked.length > 0)
      throw new Error(
        `Activity Viewer excluded ${coin}, but its modules remain:\n${leaked.join("\n")}`,
      );
  }
  const requireInput = (label, marker) => {
    if (!normalized.some((input) => input.includes(marker)))
      throw new Error(
        `Activity Viewer selected ${label}, but ${marker} is absent from the bundle graph.`,
      );
  };
  if (options.hasCoin("bitcoin")) requireInput("Bitcoin", "/activity-bitcoin.ts");
  if (options.hasCoin("cardano")) {
    requireInput("Cardano", "/activity-cardano.ts");
    requireInput("Cardano", "/public-data-providers/src/cardano/blockfrost.ts");
  }
  // Each selected network whose row names a history endpoint reads it; without one, no EVM history
  // service stays.
  const histories = selectedEvmHistoryNetworks(options);
  for (const { id } of histories) requireInput(`${id} history`, EVM_HISTORY_MARKERS.service);
  if (histories.length === 0) {
    const leaked = normalized.filter((input) => input.includes(EVM_HISTORY_MARKERS.service));
    if (leaked.length > 0)
      throw new Error(
        `Activity Viewer selected no EVM history, but its modules remain:\n${leaked.join("\n")}`,
      );
  }
  // Each selected account coin's provider, the modules they share, and no unselected coin's modules.
  const accounts = selectedAccountCoins(options);
  for (const { api } of accounts) requireInput("account coins", `/account-coins/${api}.ts`);
  const shared = ACCOUNT_SHARED_MARKERS["activity-viewer"];
  if (accounts.length > 0) for (const marker of shared) requireInput("account coins", marker);
  const absent = [...unselectedAccountMarkers(options), ...(accounts.length > 0 ? [] : shared)];
  const leakedAccounts = normalized.filter((input) =>
    absent.some((marker) => input.includes(marker)),
  );
  if (leakedAccounts.length > 0)
    throw new Error(
      `Activity Viewer excluded account coins, but their modules remain:\n${leakedAccounts.join("\n")}`,
    );
  // Each selected token's readers and the modules they share; no unselected reader.
  const tokens = selectedTokenRows(options);
  const tokenShared = TOKEN_SHARED_MARKERS["activity-viewer"];
  for (const { balance } of tokens) requireInput("tokens", `/tokens/balances/${balance.api}.ts`);
  if (tokens.length > 0) for (const marker of tokenShared) requireInput("tokens", marker);
  const tokenAbsent = [
    ...unselectedTokenMarkers(options, "activity-viewer"),
    ...(tokens.length > 0 ? [] : [...tokenShared, "/token-lookup-form.ts"]),
  ];
  const leakedTokens = normalized.filter((input) =>
    tokenAbsent.some((marker) => input.includes(marker)),
  );
  if (leakedTokens.length > 0)
    throw new Error(
      `Activity Viewer excluded tokens or their readers, but their modules remain:\n${leakedTokens.join("\n")}`,
    );
  if (options.coins.some(isEvmCoin)) {
    requireInput("EVM networks", "/activity-evm.ts");
    requireInput("EVM networks", "/evm-service.ts");
  } else {
    const leaked = normalized.filter((input) =>
      ["/activity-evm.ts", "/evm-service.ts", "/evm-network-facts.ts"].some((marker) =>
        input.includes(marker),
      ),
    );
    if (leaked.length > 0)
      throw new Error(
        `Activity Viewer excluded every EVM network, but its modules remain:\n${leaked.join("\n")}`,
      );
  }
  if (options.hasCoin("dash")) {
    for (const marker of [
      "/dash-core-activity.ts",
      "/dash-transaction-activity.ts",
      "/dash-platform-activity.ts",
      "/dash-identity-activity.ts",
      "/orchard-boundary-client.ts",
    ])
      requireInput("the complete Dash activity suite", marker);
  }
}

/** The modules that hold or derive from an Orchard viewing key, and run only in the boundary. */
const ORCHARD_KEY_MODULES = [
  "/orchard-scanner.ts",
  "/dash-shielded-wasm/",
  "/viewing-key.ts",
  "/viewing-capability.ts",
  "/dash-orchard-activity.ts",
  "/orchard-boundary-runtime.ts",
  "/orchard-input.ts",
  "/orchard-boundary-frame.ts",
];
/** The modules that reach the network, which the boundary never holds. */
const NETWORK_MODULES = [
  "@dashevo/evo-sdk",
  "/evo-sdk.ts",
  "/dash-source.ts",
  "/provider-http.ts",
  "/public-address.ts",
  "/dashscan-index.ts",
  "/core-transaction-detail.ts",
  "/dashscan-masternode.ts",
  "/core-transaction-lookup.ts",
  "/platform-explorer.ts",
  "/platform-identity-source.ts",
  "/public-data-providers/",
  "/export-core/src/download.ts",
];
/**
 * The modules of the providers' package that make no request and that the boundary of a build with
 * `options` takes, by exact path: the address checks of Bitcoin and the EVM networks, and the typed
 * forms of the selected account coins. Every other module of that package stays out.
 */
function lookupFormFiles(options) {
  const apis = [...new Set(selectedAccountCoins(options).map(({ api }) => api))];
  const tokens = selectedTokenRows(options);
  return [
    ...(options.hasCoin("bitcoin") || selectedEvmNetworks(options).length > 0
      ? ["packages/public-data-providers/src/address-normalization.ts"]
      : []),
    ...(apis.length > 0 ? ["packages/public-data-providers/src/account-form.ts"] : []),
    ...apis.flatMap(accountFormFiles),
    ...(tokens.length > 0
      ? ["packages/public-data-providers/src/tokens/token-address-form.ts"]
      : []),
    ...(tokens.some(({ balance }) => balance.form === "evm")
      ? ["packages/public-data-providers/src/tokens/evm-form.ts"]
      : []),
  ].map((file) => `/${file.replace(/^packages\//u, "")}`);
}

/**
 * Refuses a Dash Viewer whose page bundle holds Orchard key code, or whose boundary bundle holds
 * network code, the typed form of an account coin the build (`options`) did not select, or lacks
 * the Orchard scan and the check of what the page may see.
 */
export function assertOrchardBoundaryComposition(options, pageInputs, boundaryInputs) {
  const normalize = (inputs) => inputs.map((input) => input.replaceAll("\\", "/"));
  const page = normalize(pageInputs);
  const boundary = normalize(boundaryInputs);
  const matching = (inputs, markers) =>
    inputs.filter((input) => markers.some((marker) => input.includes(marker)));
  const keyCodeInPage = matching(page, ORCHARD_KEY_MODULES);
  if (keyCodeInPage.length > 0)
    throw new Error(
      `The Viewer page bundle holds Orchard key code outside its boundary:\n${keyCodeInPage.join("\n")}`,
    );
  const unselected = matching(boundary, unselectedAccountMarkers(options));
  if (unselected.length > 0)
    throw new Error(
      `The Orchard boundary bundle holds modules of unselected account coins:\n${unselected.join("\n")}`,
    );
  const formFiles = lookupFormFiles(options);
  const lookupForms = new Set(
    boundary.filter((input) => formFiles.some((file) => input.endsWith(file))),
  );
  const networkInBoundary = matching(boundary, NETWORK_MODULES).filter(
    (input) => !lookupForms.has(input),
  );
  if (networkInBoundary.length > 0)
    throw new Error(
      `The Orchard boundary bundle holds network code:\n${networkInBoundary.join("\n")}`,
    );
  for (const marker of [
    "/orchard-scanner.ts",
    "/dash-orchard-activity.ts",
    "/orchard-input.ts",
    "/field-values.ts",
  ])
    if (!boundary.some((input) => input.includes(marker)))
      throw new Error(`The Orchard boundary bundle lacks ${marker}.`);
}
