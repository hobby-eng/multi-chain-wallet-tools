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
import { CARDANO_PROVIDER } from "./cardano-provider.mjs";
import { TOOL_MANIFESTS } from "./tool-manifests.mjs";
import { replaceBalancedElement as replaceHtmlElement } from "./html-elements.mjs";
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
  // Cardano reads Blockfrost with the person's own project ID, through one reader for the page, so
  // that its pace and its stops hold across lookups: a 402 stops only that project ID, a 418 every
  // read.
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
  if (accounts.length > 0) {
    const { imports, readers } = accountReadersSource(accounts, module);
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

/**
 * The provider line of a Viewer build without Dash: Bitcoin's provider, the EVM networks grouped by
 * the operator of their JSON-RPC (operators in table order) and those with a history by Blockscout,
 * and each account coin's host; the coins of each part, and the account coins, in the coin lists'
 * order (coin-order.ts).
 */
export function activityProviderSummary(options) {
  const names = (rows) => orderCoins(rows, ({ label }) => label).map(({ label }) => label);
  const operators = Map.groupBy(selectedEvmNetworks(options), ({ rpcOperator }) => rpcOperator);
  const histories = names(selectedEvmHistoryNetworks(options));
  return [
    ...(options.hasCoin("bitcoin") ? ["Bitcoin: Blockstream Esplora"] : []),
    ...(options.hasCoin("cardano") ? ["Cardano: Blockfrost, with your own project ID"] : []),
    ...[...operators].map(([operator, rows]) => `${names(rows).join(", ")}: ${operator} JSON-RPC`),
    ...(histories.length > 0 ? [`${histories.join(", ")} history: Blockscout`] : []),
    ...orderCoins(selectedAccountCoins(options), ({ label }) => label).map(
      ({ label, endpoint }) => `${label}: ${new URL(endpoint).host}`,
    ),
  ].join(" · ");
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
  if (!options.hasCoin("dash")) {
    const evm = selectedEvmNetworks(options);
    const accounts = selectedAccountCoins(options);
    // The build's coins in the coin lists' order (coin-order.ts).
    const labels = orderCoins(
      [
        ...(options.hasCoin("bitcoin") ? ["Bitcoin"] : []),
        ...(options.hasCoin("cardano") ? ["Cardano"] : []),
        ...[...evm, ...accounts].map(({ label }) => label),
      ],
      (label) => label,
    );
    const providerSummary = activityProviderSummary(options);
    rendered = replaceBalancedElement(
      rendered,
      /<div\b[^>]*class=["'][^"']*\bviewer-detection-tabs\b[^"']*["'][^>]*>/iu,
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
        "FOUR RESOURCE TYPES",
        `${labels.length} PUBLIC ${labels.length === 1 ? "NETWORK" : "NETWORKS"}`,
      )
      .replace("Verify with confidence", "Inspect public activity")
      .replace(
        /<div class="capability-list">[\s\S]*?<\/div>\s*<\/aside>/u,
        `<div class="capability-list">${labels.map((label) => `<div><span class="capability-check">✓</span><span>${label} address activity</span></div>`).join("")}<div class="capability-safe"><span>✓</span><span>Public-address input only</span></div></div></aside>`,
      )
      .replace("Proof-verified Platform DAPI", "Validated public providers")
      .replace("Local note recovery", "Local address validation")
      .replace("Public L1 history", "Confirmed public history")
      .replace(
        /<strong>Viewing keys and public lookups are privacy-sensitive\.<\/strong>[\s\S]*?private-key-like input is erased before any request\./u,
        "<strong>Public addresses remain privacy-sensitive.</strong> This viewer sends each locally validated public address only to the fixed provider for its selected network. Mnemonics, passphrases, private keys, WIF, xprv, descriptors, and extended public keys are rejected.",
      )
      .replace(
        /<div class="viewer-control-heading">\s*<strong>Input type<\/strong>[\s\S]*?<\/div>/u,
        "",
      )
      .replace(
        '<label for="viewer-network">Dash network</label>',
        '<label for="viewer-network">Network</label>',
      )
      .replace(
        '<p class="field-note">Choose the network containing the address, Identity, or Orchard activity.</p>',
        '<p class="field-note">Choose the network containing the public address.</p>',
      )
      .replace(
        /<label id="viewer-input-label"[\s\S]*?<\/label>/u,
        '<label id="viewer-input-label" for="full-viewing-key">Public address</label>',
      )
      .replace(
        /<p id="viewer-input-help" class="field-note">[\s\S]*?<\/p>/u,
        '<p id="viewer-input-help" class="field-note">The address is validated locally before any request.</p>',
      )
      .replace(
        '<p class="viewer-action-note">Proof verification and complete indexed lookups may take a moment.</p>',
        '<p class="viewer-action-note">Complete indexed address-history lookups may take a moment.</p>',
      )
      .replace("Height / protocol", "Height / provider")
      .replace("Recovered shielded activity", "Public address activity")
      .replace(
        "A local view reconstructed from the encrypted pool.",
        "A validated view returned by the selected public provider.",
      )
      .replace(
        /<p id="viewer-crypto-self-test-details" class="field-note">[\s\S]*?<\/p>/u,
        '<p id="viewer-crypto-self-test-details" class="field-note">Inputs are validated locally and private-material formats are rejected before a provider request.</p>',
      )
      .replace(
        /<p class="field-note passport-dependencies">[\s\S]*?<\/p>/u,
        '<p class="field-note passport-dependencies"><strong>Embedded dependency versions and licenses:</strong> the exact selected provider closure is pinned in the lockfile and documented in THIRD_PARTY_NOTICES.md.</p>',
      )
      .replace(
        /<p class="field-note">\s*<strong>Upstream attribution:<\/strong>[\s\S]*?<\/p>/u,
        `<p class="field-note"><strong>Public data providers:</strong> ${providerSummary}. Exact endpoints, versions, and licenses are recorded in the source distribution.</p>`,
      )
      .replace(
        /<footer>[\s\S]*?<div class="footer-main">\s*<p>[\s\S]*?<\/p>/u,
        `<footer><div class="footer-main"><p>${providerSummary}</p>`,
      );
    rendered = replaceBalancedElement(
      rendered,
      /<code\b[^>]*id=["']viewer-runtime["'][^>]*>/iu,
      '<code id="viewer-runtime">Selected public-provider modules · public-address input boundary</code>',
    );
    rendered = replaceBalancedElement(
      rendered,
      /<span\b[^>]*id=["']viewer-crypto-self-test-status["'][^>]*>/iu,
      '<span id="viewer-crypto-self-test-status" class="self-test-badge pass">Public-input checks active</span>',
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
  return [
    ...(options.hasCoin("bitcoin") || selectedEvmNetworks(options).length > 0
      ? ["packages/public-data-providers/src/address-normalization.ts"]
      : []),
    ...(apis.length > 0 ? ["packages/public-data-providers/src/account-form.ts"] : []),
    ...apis.flatMap(accountFormFiles),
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
