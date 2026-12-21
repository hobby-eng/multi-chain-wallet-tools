// The selective builds of the connected tools (the Activity Viewer, the Discovery Scanner) and of
// the PSBT Inspector: their endpoints, templates, EVM networks and engines.
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";
import {
  activityProviderSummary,
  activityViewerEntry,
  applyActivityCoinTemplate,
  assertActivityViewerComposition,
  assertOrchardBoundaryComposition,
  createActivityViewerCompositionPlugin,
  orchardBoundaryEntry,
} from "./activity-viewer-composition.mjs";
import {
  applyDiscoveryFeatureTemplate,
  assertDiscoveryComposition,
  createDiscoveryCompositionPlugin,
  discoveryNetworkRuntimeSource,
  discoveryNetworkWorkerEntry,
} from "./discovery-composition.mjs";
import { applySelectedNetworkCsp, fetchAllowlistDefine } from "./tool-feature-options.mjs";
import { assertPsbtComposition } from "./psbt-inspector-composition.mjs";
import { hasEvmHistory as runtimeHasEvmHistory } from "@ckd/public-data-providers/evm-network-facts.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { normalizeEthereumAddress } from "@ckd/public-data-providers/address-normalization.js";
import {
  assertSelectedEvmEndpoints,
  EVM_NETWORKS,
  evmWalletCoin,
  hasEvmHistory,
} from "./evm-networks.mjs";
import { singleKeyAddressesModule } from "./single-key-coins.mjs";
import { composedSource, options } from "./composition-test-helpers.mjs";

describe("the fetch allowlist of connected builds with Dash", () => {
  it("narrows a Dash build's fetch to its providers' origins and public evonodes", () => {
    const dashOrigins = [
      "https://dashscan.pshenmic.dev",
      "https://testnet.dashscan.pshenmic.dev",
      "https://platform-explorer.pshenmic.dev",
      "https://testnet.platform-explorer.pshenmic.dev",
      "https://quorums.mainnet.networks.dash.org",
      "https://quorums.testnet.networks.dash.org",
    ];
    const allowlist = (coins) =>
      JSON.parse(fetchAllowlistDefine(options(coins)).__FETCH_ALLOWLIST__);
    expect(allowlist(["dash"])).toEqual({ origins: dashOrigins, literalHostPorts: [443, 1443] });
    expect(new Set(allowlist(["bitcoin", "dash"]).origins)).toEqual(
      new Set([
        ...dashOrigins,
        "https://blockstream.info",
        "https://mempool.space",
        "https://blockchain.info",
        "https://api.blockcypher.com",
      ]),
    );
    expect(fetchAllowlistDefine(options(["bitcoin", "ethereum"]))).toEqual({});
  });

  it("installs the fetch allowlist first in a Dash build's Viewer page and Scanner Network Worker", () => {
    const installer = "packages/network-boundary/src/build-fetch-allowlist.ts";
    for (const entry of [
      activityViewerEntry("/repo", options(["dash"])),
      discoveryNetworkWorkerEntry("/repo", options(["dash"])),
    ])
      expect(entry.split("\n")[0]).toBe(`import ${JSON.stringify(`/repo/${installer}`)};`);
    for (const entry of [
      activityViewerEntry("/repo", options(["bitcoin"])),
      discoveryNetworkWorkerEntry("/repo", options(["bitcoin"])),
    ])
      expect(entry).not.toContain(installer);
  });
});

describe("connected tools' endpoints and Activity templates", () => {
  it("pins fixed provider origins in connected builds without Dash", () => {
    const rendered = applySelectedNetworkCsp(
      "connect-src https:;",
      options(["bitcoin", "ethereum"]),
    );
    expect(rendered).not.toContain("connect-src https:;");
    // Exactly Bitcoin's providers and Ethereum's four origins (JSON-RPC and Blockscout, mainnet
    // and Sepolia); no other EVM network's endpoint.
    expect(
      new Set(
        rendered
          .replace(/^connect-src /u, "")
          .replace(/;$/u, "")
          .split(" "),
      ),
    ).toEqual(
      new Set([
        "https://blockstream.info",
        "https://mempool.space",
        "https://blockchain.info",
        "https://api.blockcypher.com",
        "https://ethereum-rpc.publicnode.com",
        "https://ethereum-sepolia-rpc.publicnode.com",
        "https://eth.blockscout.com",
        "https://eth-sepolia.blockscout.com",
      ]),
    );
    expect(applySelectedNetworkCsp("connect-src https:;", options(["dash"]))).toBe(
      "connect-src https:;",
    );
  });

  it("requires the complete Dash Activity suite and rejects it when Dash is excluded", () => {
    const dashInputs = [
      "apps/activity-viewer/src/dash-core-activity.ts",
      "apps/activity-viewer/src/dash-transaction-activity.ts",
      "apps/activity-viewer/src/dash-platform-activity.ts",
      "apps/activity-viewer/src/dash-identity-activity.ts",
      "apps/activity-viewer/src/orchard-boundary-client.ts",
    ];
    expect(() => assertActivityViewerComposition(options(["dash"]), dashInputs)).not.toThrow();
    expect(() => assertActivityViewerComposition(options(["dash"]), dashInputs.slice(1))).toThrow(
      /complete Dash/u,
    );
    expect(() =>
      assertActivityViewerComposition(options(["bitcoin"]), [
        "apps/activity-viewer/src/activity-bitcoin.ts",
        ...dashInputs,
      ]),
    ).toThrow(/excluded dash/u);
  });
});

describe("the Activity Viewer's Orchard boundary composition", () => {
  it("keeps Orchard key code in the Viewer's boundary and network code out of it", () => {
    const dash = options(["dash"]);
    const page = [
      "apps/activity-viewer/src/start.ts",
      "apps/activity-viewer/src/orchard-boundary-client.ts",
      "packages/dash-network/src/dash-source.ts",
    ];
    const boundary = [
      "apps/activity-viewer/src/orchard-boundary-frame.ts",
      "apps/activity-viewer/src/orchard-input.ts",
      "apps/activity-viewer/src/field-values.ts",
      "apps/activity-viewer/src/dash-orchard-activity.ts",
      "packages/dash-network/src/orchard-scanner.ts",
      "packages/dash-network/src/address-forms.ts",
      "packages/dash-network/src/identity-lookup-input.ts",
      "packages/dash-shielded-wasm/generated/dash_shielded_wasm_bg.wasm",
    ];
    expect(() => assertOrchardBoundaryComposition(dash, page, boundary)).not.toThrow();
    expect(() =>
      assertOrchardBoundaryComposition(
        dash,
        [...page, "packages/dash-network/src/viewing-key.ts"],
        boundary,
      ),
    ).toThrow(/page bundle holds Orchard key code/u);
    // Network code never enters, a selected coin's provider included.
    for (const network of [
      "packages/dash-network/src/evo-sdk.ts",
      "packages/dash-network/src/public-address.ts",
      "packages/dash-network/src/platform-identity-source.ts",
      "packages/public-data-providers/src/http.ts",
      "packages/public-data-providers/src/account-coins/xrpl.ts",
    ])
      expect(() =>
        assertOrchardBoundaryComposition(options(["dash", "xrp"]), page, [...boundary, network]),
      ).toThrow(/boundary bundle holds network code/u);
    expect(() => assertOrchardBoundaryComposition(dash, page, boundary.slice(0, 2))).toThrow(
      /lacks \/orchard-scanner.ts/u,
    );
    // A boundary without the check of what the page may see is refused as well.
    const unchecked = boundary.filter((input) => !input.endsWith("/field-values.ts"));
    expect(() => assertOrchardBoundaryComposition(dash, page, unchecked)).toThrow(
      /lacks \/field-values.ts/u,
    );
    // The lookup checks of the coins besides Dash make no request and enter the boundary; an
    // account coin's check enters only with its coin, and only the composed form files do.
    const xrp = options(["dash", "bitcoin", "xrp"]);
    const forms = [
      ...boundary,
      "apps/activity-viewer/src/bitcoin-lookup-form.ts",
      "packages/public-data-providers/src/address-normalization.ts",
      "packages/public-data-providers/src/account-form.ts",
      "packages/public-data-providers/src/account-forms/xrpl.ts",
    ];
    expect(() => assertOrchardBoundaryComposition(xrp, page, forms)).not.toThrow();
    expect(() =>
      assertOrchardBoundaryComposition(xrp, page, [
        ...forms,
        "packages/public-data-providers/src/account-forms/horizon.ts",
      ]),
    ).toThrow(/unselected account coins/u);
    for (const stray of [
      "packages/public-data-providers/src/account-forms/network-probe.ts",
      "packages/public-data-providers/src/account-states-service.ts",
    ])
      expect(() => assertOrchardBoundaryComposition(xrp, page, [...forms, stray])).toThrow(
        /boundary bundle holds network code/u,
      );
    // Without Bitcoin or an EVM network the address checks are no form of the build.
    expect(() => assertOrchardBoundaryComposition(options(["dash", "xrp"]), page, forms)).toThrow(
      /address-normalization/u,
    );
    // Cosmos's and Injective's forms bring the shared Cosmos SDK form.
    expect(() =>
      assertOrchardBoundaryComposition(options(["dash", "cosmos"]), page, [
        ...boundary,
        "packages/public-data-providers/src/account-form.ts",
        "packages/public-data-providers/src/account-forms/cosmos-rest.ts",
        "packages/public-data-providers/src/account-forms/cosmos-sdk.ts",
      ]),
    ).not.toThrow();
  });

  it("composes the Orchard boundary with the lookup checks of exactly the selected coins", () => {
    const forms = (coins) =>
      composedSource(
        createActivityViewerCompositionPlugin("/repo", options(coins)),
        "ckd:selected-lookup-forms",
      );
    // Dash's own types need no composed check: its boundary takes none of another coin.
    expect(forms(["dash"])).toBe("\nexport const SELECTED_LOOKUP_FORMS = [];");
    const multi = forms(["dash", "bitcoin", "ethereum", "xrp", "cosmos", "injective"]);
    expect(multi).toContain(
      'export const SELECTED_LOOKUP_FORMS = [BITCOIN_LOOKUP_FORM, evmLookupForm("ethereum"), ',
    );
    expect(multi).toContain(
      'import { BITCOIN_LOOKUP_FORM } from "/repo/apps/activity-viewer/src/bitcoin-lookup-form.ts";',
    );
    expect(multi).toContain(
      'import { evmLookupForm } from "/repo/apps/activity-viewer/src/evm-lookup-form.ts";',
    );
    expect(multi).toContain(
      'import { accountLookupForm } from "/repo/packages/public-data-providers/src/account-form.ts";',
    );
    expect(multi).toContain('accountLookupForm({"id":"xrp","label":"XRP"}, XRPL_FORM)');
    expect(multi).toContain("/repo/packages/public-data-providers/src/account-forms/xrpl.ts");
    expect(multi).toContain(
      "/repo/packages/public-data-providers/src/account-forms/cosmos-rest.ts",
    );
    expect(multi).not.toMatch(/account-coins\/|horizon|solana/u);
    // Each family's checks enter only with its coins.
    expect(forms(["dash", "solana"])).not.toMatch(/lookup-form\.ts/u);
    expect(forms(["dash", "ethereum"])).not.toContain("bitcoin-lookup-form.ts");
    expect(forms(["dash", "bitcoin"])).not.toMatch(/evm-lookup-form|account-form/u);
    expect(orchardBoundaryEntry("/repo")).toBe(
      [
        // The boundary holds viewing keys: its first import removes the other transports.
        'import "/repo/packages/network-boundary/src/remove-transports.ts";',
        "import { SELECTED_LOOKUP_FORMS } from 'ckd:selected-lookup-forms';",
        'import { startOrchardBoundary } from "/repo/apps/activity-viewer/src/orchard-boundary-frame.ts";',
        "startOrchardBoundary(SELECTED_LOOKUP_FORMS);",
      ].join("\n"),
    );
  });
});

describe("public-address Activity templates", () => {
  it("removes Dash-only controls and copy from public-address Activity templates", () => {
    const template = `
      <select><option value="bitcoin">Bitcoin</option><option value="dash">Dash</option></select>
      <div id="viewer-input-type-row" class="segmented-row"><strong>Input type</strong><div class="viewer-detection-tabs segmented"><button>Auto</button></div></div>
      <div id="viewer-advanced-modes"><div><button>Dash Core</button></div></div>
      <label for="viewer-network">Network</label>
      <div id="viewer-capability-controls"><div>Orchard</div></div>
      <div id="viewer-history-field"><input></div>
      <div id="viewer-batch-controls"><div>Orchard pages</div></div>
      <label id="viewer-input-label">Any supported Dash lookup</label>
      <div class="viewer-key-row">
        <iframe id="viewer-orchard-boundary" title="Orchard boundary" srcdoc="__ORCHARD_BOUNDARY_SRCDOC__"></iframe>
        <button id="reveal-viewing-key">Show key</button><button id="reveal-batch-input">Show keys</button>
      </div>
      <p id="viewer-input-help">Mixed batches may contain Dash and Orchard.</p>
      <code id="viewer-runtime">Core, Platform, Identity &amp; Orchard network reads</code
      >
      <span id="viewer-crypto-self-test-status">Cryptographic self-test running…</span
      >
      <div><code id="viewer-build-fingerprint">fingerprint</code></div>
      <p id="viewer-crypto-self-test-details" class="field-note self-test-failure" role="alert" hidden></p>
      <p class="field-note passport-dependencies">Noble. <span id="viewer-passport-dash-orchard-dependency">Dash Orchard dependencies.</span></p>
      <p class="field-note"><strong>Upstream attribution:</strong> Dash Platform and Dash Orchard.</p>
      <footer><div class="footer-main"><p>Safe</p></div></footer>`;
    const rendered = applyActivityCoinTemplate(template, options(["bitcoin"]));
    expect(rendered).not.toMatch(/\b(?:Dash|Orchard)\b/u);
    expect(rendered).not.toContain("data-viewer-mode");
    expect(rendered).not.toContain("reveal-viewing-key");
    // Without Dash the fields are the page's own: no Orchard boundary is carried.
    expect(rendered).not.toContain("viewer-orchard-boundary");
    expect(rendered).toContain('id="full-viewing-key"');
    expect(rendered).toContain('id="viewer-batch-input"');
    expect(rendered).toContain('id="viewer-advanced-modes" hidden');
    // Without Dash the input type is always detected: its row goes, its name too.
    expect(rendered).not.toContain("Input type");
    expect(rendered).toContain('<div class="viewer-detection-tabs" hidden></div>');
    expect(rendered).toContain('id="viewer-capability-controls" hidden');
    expect(rendered).toContain('id="viewer-build-fingerprint"');
    // The passport keeps the libraries of every build, without the Dash ones (R66 M-3).
    expect(rendered).toContain('<p class="field-note passport-dependencies">Noble. </p>');
    // Only Cardano reads single transactions: its builds keep the history limit, hidden at first.
    expect(rendered).toContain('<div id="viewer-history-field" hidden></div>');
    const cardano = applyActivityCoinTemplate(template, options(["bitcoin", "cardano"]));
    expect(cardano).toContain('<div id="viewer-history-field" hidden><input></div>');
  });
});

describe("Discovery's Cardano network composition", () => {
  it("composes Cardano's two operations with their payload checks only where Cardano is chosen", () => {
    const plugin = createDiscoveryCompositionPlugin(
      "/workspace",
      options(["cardano"], ["seed-discovery"]),
    );
    const service = composedSource(plugin, "ckd:selected-discovery-network-service");
    expect(service).toContain("const cardano = new CardanoStakeService();");
    expect(service).toContain("cardanoStakeAccounts(network, stakeAddresses, key, signal)");
    expect(service).toContain("cardanoStakeAccountDetail(network, stakeAddress, key, signal)");
    const runtime = composedSource(plugin, "ckd:selected-discovery-network-runtime");
    expect(runtime).toContain("'cardano.stake-accounts': validateCardanoStakeAccountsPayload");
    expect(runtime).toContain(
      "'cardano.stake-account-detail': validateCardanoStakeAccountDetailPayload",
    );
    // The key reaches the service as a ProviderKey, read from the checked payload.
    expect(runtime).toContain("payloadProviderKey(request.payload.providerKey)");
    expect(runtime).not.toMatch(/core\.|platform\.|shielded\.|utxo\.|evm\.|account\.states/u);
    const bitcoin = discoveryNetworkRuntimeSource("/workspace", options(["bitcoin"]));
    expect(bitcoin).not.toMatch(/cardano/iu);
  });
});

describe("Discovery and EVM network composition", () => {
  it("generates only the network operations selected for each Discovery coin set", () => {
    const dash = discoveryNetworkRuntimeSource("/workspace", options(["dash"]));
    expect(dash).toContain("case 'core.status'");
    expect(dash).toContain("case 'shielded.page'");
    expect(dash).not.toMatch(/bitcoin|ethereum|address\.history|utxo\.addresses|evm\.accounts/iu);

    const bitcoin = discoveryNetworkRuntimeSource("/workspace", options(["bitcoin"]));
    expect(bitcoin).toContain("case 'address.history'");
    expect(bitcoin).toContain("case 'utxo.addresses'");
    expect(bitcoin).not.toMatch(/core\.|platform\.|shielded\.|ethereum|evm\.accounts/iu);
  });

  it("composes an EVM network alone with its own row, endpoint and Ethereum's derivation only", () => {
    const base = options(["base"], ["seed-discovery"]);
    const runtime = discoveryNetworkRuntimeSource("/workspace", base);
    expect(runtime).toContain(`validateEvmAccountsPayload(value, ["base"])`);
    expect(runtime).toContain("request.payload.coin");
    expect(runtime).not.toMatch(/ethereum|bnb-chain|address\.history|utxo\.addresses/u);
    const csp = applySelectedNetworkCsp("connect-src https:;", base);
    expect(csp).toBe("connect-src https://base-rpc.publicnode.com;");
    const shared = [
      "apps/discovery-scanner/src/coins/evm/seed.ts",
      "packages/public-data-providers/src/evm-service.ts",
      "packages/public-data-providers/src/evm-network-facts.ts",
      "packages/coin-protocols/src/coins/keccak-account.ts",
      // Ethereum's derivation self-test comes with every EVM network.
      "packages/coin-protocols/src/coins/ethereum/index.ts",
      "packages/network-boundary/src/request-validation.ts",
      "apps/discovery-scanner/src/seed-scan-input.ts",
      "packages/secret-vault/src/worker-bootstrap.ts",
    ];
    expect(() => assertDiscoveryComposition(base, shared)).not.toThrow();
    expect(() =>
      assertDiscoveryComposition(base, [
        ...shared,
        "apps/discovery-scanner/src/coins/ethereum/index.ts",
      ]),
    ).toThrow(/excluded ethereum/u);
    expect(() =>
      assertDiscoveryComposition(base, [
        ...shared,
        "apps/discovery-scanner/src/coins/evm/history.ts",
      ]),
    ).toThrow(/selected no EVM history/u);
    expect(() =>
      assertDiscoveryComposition(options(["bitcoin"], ["seed-discovery"]), [
        "apps/discovery-scanner/src/coins/bitcoin/seed.ts",
        "packages/network-boundary/src/request-validation.ts",
        "apps/discovery-scanner/src/seed-scan-input.ts",
        "packages/secret-vault/src/worker-bootstrap.ts",
        "apps/discovery-scanner/src/coins/evm/seed.ts",
      ]),
    ).toThrow(/excluded ethereum/u);
    expect(() =>
      assertSelectedEvmEndpoints(base, "https://base-rpc.publicnode.com", "page"),
    ).not.toThrow();
    expect(() =>
      assertSelectedEvmEndpoints(base, "https://bsc-rpc.publicnode.com", "page"),
    ).toThrow(/bsc-rpc\.publicnode\.com/u);
  });

  it("composes Ethereum Classic alone with its own endpoints, its history and both derivations", () => {
    const etc = options(["ethereum-classic"], ["seed-discovery"]);
    const runtime = discoveryNetworkRuntimeSource("/workspace", etc);
    expect(runtime).toContain(`validateEvmAccountsPayload(value, ["ethereum-classic"])`);
    expect(runtime).toContain(
      `assertOneOf(body.coin, ["ethereum-classic"], 'Public history coin')`,
    );
    expect(runtime).toContain(
      `if (["ethereum-classic"].includes(request.payload.coin)) return service.evmAddressHistory(`,
    );
    expect(runtime).not.toMatch(/'ethereum'|"ethereum"|bitcoin|utxo\.addresses/u);
    expect(applySelectedNetworkCsp("connect-src https:;", etc)).toBe(
      "connect-src https://etc.etcdesktop.com https://etc.blockscout.com;",
    );
    const inputs = [
      "apps/discovery-scanner/src/coins/evm/seed.ts",
      "apps/discovery-scanner/src/coins/evm/history.ts",
      "packages/public-data-providers/src/evm-service.ts",
      "packages/public-data-providers/src/evm-history-service.ts",
      "packages/public-data-providers/src/evm-network-facts.ts",
      "packages/coin-protocols/src/coins/keccak-account.ts",
      // Ethereum's derivation self-test comes with every EVM network, and Ethereum Classic's own
      // with its wallets' layouts.
      "packages/coin-protocols/src/coins/ethereum/index.ts",
      "packages/coin-protocols/src/coins/ethereum-classic/index.ts",
      "packages/verification/src/derivation-self-test-ethereum-classic.ts",
      "packages/network-boundary/src/request-validation.ts",
      "apps/discovery-scanner/src/seed-scan-input.ts",
      "packages/secret-vault/src/worker-bootstrap.ts",
    ];
    expect(() => assertDiscoveryComposition(etc, inputs)).not.toThrow();
    const without = (suffix) => inputs.filter((input) => !input.endsWith(suffix));
    for (const suffix of ["/coins/evm/history.ts", "/evm-history-service.ts"])
      expect(() => assertDiscoveryComposition(etc, without(suffix))).toThrow(
        /ethereum-classic history/u,
      );
    expect(() =>
      assertDiscoveryComposition(etc, without("/coins/ethereum-classic/index.ts")),
    ).toThrow(/ethereum-classic wallet layouts/u);
    expect(() =>
      assertDiscoveryComposition(etc, without("derivation-self-test-ethereum-classic.ts")),
    ).toThrow(/ethereum-classic derivation self-test/u);
    expect(() =>
      assertSelectedEvmEndpoints(options(["ethereum"]), "https://etc.blockscout.com", "page"),
    ).toThrow(/etc\.blockscout\.com/u);
  });

  it("composes Ethereum and Ethereum Classic with one history service and Ethereum Classic's own layouts", () => {
    const both = options(["ethereum", "ethereum-classic"], ["seed-discovery"]);
    const plugin = createDiscoveryCompositionPlugin("/workspace", both);
    const service = composedSource(plugin, "ckd:selected-discovery-network-service");
    expect(service).toMatch(
      /new EvmHistoryService\(\[\{"id":"ethereum",.*\{"id":"ethereum-classic",/u,
    );
    expect(service).toContain("evmAddressHistory(coin, network, address, signal)");
    const runtime = composedSource(plugin, "ckd:selected-discovery-network-runtime");
    expect(runtime).toContain(
      `assertOneOf(body.coin, ["ethereum","ethereum-classic"], 'Public history coin')`,
    );
    expect(runtime).toContain(
      `if (["ethereum","ethereum-classic"].includes(request.payload.coin)) return service.evmAddressHistory(`,
    );
    const registry = composedSource(plugin, "ckd:selected-discovery-registry");
    expect(registry).toContain(`getHistory: evmHistory("ethereum")`);
    expect(registry).toContain(`getHistory: evmHistory("ethereum-classic")`);
    expect(registry.match(/addresses: ETHEREUM_CLASSIC_ADDRESSES/gu)).toHaveLength(1);
    expect(registry).toContain(
      `evmNetworkPrivacy([{"rpcOperator":"PublicNode"},{"rpcOperator":"HebeBlock"}])`,
    );
    const selfTest = composedSource(plugin, "ckd:selected-discovery-self-test");
    expect(selfTest).toContain("runEthereumDerivationSelfTest");
    expect(selfTest).toContain("runEthereumClassicDerivationSelfTest");
  });
});

describe("EVM network tables in the Viewer and the Discovery Scanner", () => {
  it("keeps Ethereum Classic's derivation modules out of a build without seed scans", () => {
    const watchOnly = options(["ethereum-classic"], ["watch-only-discovery"]);
    const registry = composedSource(
      createDiscoveryCompositionPlugin("/workspace", watchOnly),
      "ckd:selected-discovery-registry",
    );
    expect(registry).toContain("createEvmWatchOnlyRecoveryAdapter");
    expect(registry).not.toContain("ETHEREUM_CLASSIC_ADDRESSES");
    const inputs = [
      "apps/discovery-scanner/src/coins/evm/watch-adapter.ts",
      "apps/discovery-scanner/src/coins/evm/history.ts",
      "packages/public-data-providers/src/evm-service.ts",
      "packages/public-data-providers/src/evm-history-service.ts",
      "packages/public-data-providers/src/evm-network-facts.ts",
      "packages/wallet-recovery/src/watch-only/evm.ts",
      "packages/coin-protocols/src/coins/keccak-account.ts",
      "packages/network-boundary/src/request-validation.ts",
      "apps/discovery-scanner/src/watch-only-input.ts",
    ];
    expect(() => assertDiscoveryComposition(watchOnly, inputs)).not.toThrow();
    expect(() =>
      assertDiscoveryComposition(watchOnly, [
        ...inputs,
        "packages/coin-protocols/src/coins/ethereum-classic/index.ts",
      ]),
    ).toThrow(/scans no seed, but EVM wallet layout modules remain/u);
  });

  it("keeps Dash's CoinJoin layout out of the Scanner page of a build without Dash", async () => {
    // AUD-042-UI002: the page's estimate module carried the DIP9 paths into every build. The Dash
    // adapter now gives the preview, so the page itself holds no Dash module and no DIP9 path.
    const root = fileURLToPath(new URL("..", import.meta.url));
    const { metafile, outputFiles } = await build({
      absWorkingDir: root,
      entryPoints: ["apps/discovery-scanner/src/view.ts"],
      bundle: true,
      format: "esm",
      platform: "browser",
      write: false,
      metafile: true,
      logLevel: "silent",
      plugins: [createDiscoveryCompositionPlugin(root, options(["bitcoin"], ["seed-discovery"]))],
    });
    expect(Object.keys(metafile.inputs).filter((input) => input.includes("/coins/dash/"))).toEqual(
      [],
    );
    expect(outputFiles[0].text).not.toContain("m/9'");
  });

  it("names the Viewer's EVM providers by the operator of their JSON-RPC, and their history", () => {
    expect(activityProviderSummary(options(["base", "ethereum-classic", "gnosis"]))).toBe(
      "Base, Gnosis: PublicNode JSON-RPC · Ethereum Classic: HebeBlock JSON-RPC · Ethereum Classic history: Blockscout",
    );
    expect(activityProviderSummary(options(["ethereum", "bnb-chain"]))).toBe(
      "BNB Chain, Ethereum: PublicNode JSON-RPC · Ethereum history: Blockscout",
    );
    const source = composedSource(
      createActivityViewerCompositionPlugin(
        "/workspace",
        options(["ethereum", "ethereum-classic"]),
      ),
      "ckd:selected-activity-adapters",
    );
    expect(source).toMatch(
      /new EvmHistoryService\(\[\{"id":"ethereum",.*\{"id":"ethereum-classic",/u,
    );
    expect(source).toContain("createEvmActivityAdapter(evmNetworks[0], evmAccounts, evmHistory)");
    expect(source).toContain("createEvmActivityAdapter(evmNetworks[1], evmAccounts, evmHistory)");
  });

  it("ties an EVM row to its own wallets' layouts only by its walletCoin, a scheme of EIP-55 0x addresses", async () => {
    const tied = EVM_NETWORKS.filter((row) => evmWalletCoin(row) !== undefined);
    expect(tied.map(({ id, walletCoin }) => [id, walletCoin])).toEqual([
      ["ethereum-classic", "ethereum-classic"],
    ]);
    const seed = mnemonicToSeed(`${"abandon ".repeat(11)}about`);
    for (const row of tied) {
      const { symbol, file } = singleKeyAddressesModule(evmWalletCoin(row));
      const scheme = (await import(new URL(`../${file}`, import.meta.url).href))[symbol];
      const opened = scheme.open(seed);
      try {
        const address = opened.address(scheme.layouts[0], 0, 0);
        expect(address).toMatch(/^0x[0-9a-fA-F]{40}$/u);
        // The EIP-55 checksum form: normalizing the address leaves it as it is.
        expect(normalizeEthereumAddress(address)).toBe(address);
      } finally {
        opened.wipe();
      }
    }
    expect(() => evmWalletCoin({ id: "base", walletCoin: "no-such-coin" })).toThrow(
      /names no single-key coin/u,
    );
  });

  it("reads history where the EVM network table names it, in the tooling as in the runtime", () => {
    expect(EVM_NETWORKS.filter(hasEvmHistory).map(({ id }) => id)).toEqual([
      "ethereum",
      "ethereum-classic",
    ]);
    for (const row of EVM_NETWORKS) expect(hasEvmHistory(row)).toBe(runtimeHasEvmHistory(row));
    expect(() =>
      assertActivityViewerComposition(options(["ethereum-classic"]), [
        "apps/activity-viewer/src/activity-evm.ts",
        "packages/public-data-providers/src/evm-service.ts",
      ]),
    ).toThrow(/ethereum-classic history/u);
    expect(() =>
      assertActivityViewerComposition(options(["gnosis"]), [
        "apps/activity-viewer/src/activity-evm.ts",
        "packages/public-data-providers/src/evm-service.ts",
        "packages/public-data-providers/src/evm-history-service.ts",
      ]),
    ).toThrow(/selected no EVM history/u);
  });

  it("offers the EVM networks of the EVM network table in the Activity Viewer and removes unselected ones", () => {
    const template =
      '<select id="viewer-coin"><option value="bitcoin">Bitcoin</option><optgroup label="EVM networks"><option value="ethereum">Ethereum</option><option value="gnosis">Gnosis</option></optgroup><option value="dash">Dash</option></select>';
    expect(applyActivityCoinTemplate(template, options(["dash", "gnosis"]))).toBe(
      '<select id="viewer-coin"><optgroup label="EVM networks"><option value="gnosis">Gnosis</option></optgroup><option value="dash">Dash</option></select>',
    );
    expect(applyActivityCoinTemplate(template, options(["bitcoin", "dash"]))).not.toContain(
      "optgroup",
    );
    expect(() =>
      assertActivityViewerComposition(options(["gnosis"]), [
        "apps/activity-viewer/src/activity-evm.ts",
        "packages/public-data-providers/src/evm-service.ts",
      ]),
    ).not.toThrow();
    expect(() =>
      assertActivityViewerComposition(options(["bitcoin"]), [
        "apps/activity-viewer/src/activity-bitcoin.ts",
        "packages/public-data-providers/src/evm-service.ts",
      ]),
    ).toThrow(/every EVM network/u);
  });
});

describe("Discovery inputs and PSBT engines", () => {
  // The watch-only page rewrites the template's seed wording: a template that no longer holds a
  // text it rewrites fails the build, instead of keeping the seed page's words (R67 L-2). The real
  // template's watch-only page, without its seed controls, is in discovery-page-text.test.mjs.
  it("fails a watch-only Discovery build whose template lacks a text it rewrites", () => {
    const template = `<div><button id="seed-source-tab">Seed phrase</button><button id="public-source-tab" class="recovery-mode-tab primary-mode-tab" aria-selected="false" tabindex="-1">Public keys</button></div>
      <div id="seed-source-panel"><textarea id="single-mnemonic"></textarea><input id="single-passphrase"><textarea id="batch-mnemonics"></textarea><textarea id="batch-passphrases"></textarea></div>
      <div class="secret-actions"><button id="reveal-recovery-input">Show input</button></div>
      <p>Secret Vault</p>
      <p>use your original recovery phrase or wallet backup, confirm paths. The export intentionally contains no mnemonic, passphrase, seed, private key, spending key, or viewing key.</p>`;
    expect(() =>
      applyDiscoveryFeatureTemplate(template, options(["bitcoin"], ["watch-only-discovery"])),
    ).toThrow(/^Discovery template no longer holds the text it rewrites: /u);
  });

  it("keeps Discovery seed and watch-only input runtimes independently selectable", () => {
    expect(() =>
      assertDiscoveryComposition(options(["bitcoin"], ["seed-discovery"]), [
        "packages/network-boundary/src/request-validation.ts",
        "apps/discovery-scanner/src/coins/bitcoin/seed.ts",
        "apps/discovery-scanner/src/seed-scan-input.ts",
        "apps/discovery-scanner/src/candidate-scan.ts",
        "packages/secret-vault/src/worker-bootstrap.ts",
      ]),
    ).not.toThrow();
    expect(() =>
      assertDiscoveryComposition(options(["bitcoin"], ["watch-only-discovery"]), [
        "packages/network-boundary/src/request-validation.ts",
        "apps/discovery-scanner/src/coins/bitcoin/watch-adapter.ts",
        "apps/discovery-scanner/src/watch-only-input.ts",
        "packages/wallet-recovery/src/watch-only/index.ts",
      ]),
    ).not.toThrow();
    expect(() =>
      assertDiscoveryComposition(options(["bitcoin"], ["watch-only-discovery"]), [
        "packages/network-boundary/src/request-validation.ts",
        "apps/discovery-scanner/src/coins/bitcoin/watch-adapter.ts",
        "apps/discovery-scanner/src/watch-only-input.ts",
        "apps/discovery-scanner/src/seed-scan-input.ts",
      ]),
    ).toThrow(/excluded seed-discovery/u);
  });

  it("requires every selected PSBT workflow engine and rejects excluded engines", () => {
    const psbtInputs = [
      "apps/psbt-inspector/src/psbt-decoder-feature.ts",
      "apps/psbt-inspector/src/psbt.ts",
      "apps/psbt-inspector/src/signing-commitments.ts",
      "apps/psbt-inspector/src/transaction-display.ts",
    ];
    expect(() =>
      assertPsbtComposition(options(["bitcoin"], ["psbt-decoder"]), psbtInputs),
    ).not.toThrow();
    expect(() =>
      assertPsbtComposition(options(["bitcoin"], ["psbt-decoder"]), psbtInputs.slice(1)),
    ).toThrow(/psbt-decoder-feature/u);
    expect(() => assertPsbtComposition(options(["bitcoin"]), psbtInputs)).toThrow(
      /excluded psbt-decoder/u,
    );
  });
});

describe("the lookup checks' bundles", () => {
  it("bundles no Bitcoin address facts with the EVM check alone, and no EVM check with Bitcoin's", async () => {
    const root = fileURLToPath(new URL("..", import.meta.url));
    const bundle = async (contents) =>
      (
        await build({
          absWorkingDir: root,
          stdin: { contents, resolveDir: root, loader: "ts" },
          bundle: true,
          format: "esm",
          minify: true,
          platform: "browser",
          write: false,
          logLevel: "silent",
        })
      ).outputFiles[0].text;
    // The two forms share address-normalization.ts; a Dash + Ethereum boundary takes the EVM one.
    const evm = await bundle(
      'import { evmLookupForm } from "./apps/activity-viewer/src/evm-lookup-form.ts"; export const form = evmLookupForm("ethereum");',
    );
    for (const marker of ["bech32Hrp", "p2pkh", "p2sh", "Bitcoin"])
      expect(evm).not.toContain(marker);
    const bitcoin = await bundle(
      'import { BITCOIN_LOOKUP_FORM } from "./apps/activity-viewer/src/bitcoin-lookup-form.ts"; export const form = BITCOIN_LOOKUP_FORM;',
    );
    // Each marker is in the bundle of its own family.
    expect(bitcoin).toContain("bech32Hrp");
    expect(evm).toContain("Ethereum");
    expect(bitcoin).not.toContain("Ethereum");
  });
});
