import { describe, expect, it } from "vitest";
import { isAccountCoin } from "./account-coins.mjs";
import { EVM_NETWORKS } from "./evm-networks.mjs";
import { createBuildMatrixPlan, createBuildMatrixSmokePlan } from "./build-matrix-plan.mjs";
import { isStablecoin } from "./stablecoins.mjs";
import { offersCustomPaths } from "./tool-build-policy.mjs";

const EVM_COINS = new Set(EVM_NETWORKS.map(({ id }) => id));

describe("full standalone build matrix", () => {
  const plan = createBuildMatrixPlan();

  it("plans each representative valid composition exactly once", () => {
    // The nine account coins add 9 Viewer coin sets and 36 Scanner builds (256, against 220 before
    // them); Ethereum Classic, an EVM network, adds 1 Viewer coin set and 10 Scanner builds.
    // Message signing for Litecoin, Dogecoin, Bitcoin Cash and Zcash adds 4,608 Deriver builds:
    // message-signing with one of them and neither Bitcoin nor Dash, refused before (142,897).
    // Ethereum, Ethereum Classic and Tron add 2,304 more: each alone now admits message-signing in
    // its 768 feature sets (147,505 before). Solana, Stellar, NEAR and TON add 3,072 the same way
    // (149,809 before), and Cosmos, Injective and Hedera 2,304 more (152,881 before). Cardano, a
    // coin of the single-key table, adds itself alone in the Deriver's 768 feature sets (155,185
    // before), and its message signing 768 more, message-signing with Cardano alone (155,953
    // before); the sets of all the table's coins only gain its name. MnemoCode makes the SSKR
    // panel's shares, so sskr needs mnemocode: the 25,984 Deriver builds with sskr and without
    // mnemocode are refused (156,721 before). Cardano in the Viewer adds 1 Viewer coin set
    // (130,737 before). Cardano in the Scanner, scanned from seed phrases only, adds itself alone in
    // its 4 seed feature sets, as an account coin does (130,738 before). Without the Scanner's
    // wallet-matcher feature (R64 Scanner M-1), the Scanner has 6 feature sets of 10: 112
    // Multi-Chain and 4 Dash Community Scanner builds fewer (130,742 before). Avalanche, BNB Smart
    // Chain and Polygon, coins of the single-key table that sign as Ethereum Classic does, add
    // 3,840 Deriver builds, 1,280 each in the sets of a coin alone (130,626 before). Litecoin,
    // Bitcoin Cash and Dogecoin in the Inspector, table coins, add 585 Multi-Chain Inspector builds:
    // Litecoin and Bitcoin Cash alone in 63 feature sets each, Dogecoin alone in 15 (without
    // descriptors, the wallet and BIP38), and the four sets with all three in 63 or 127 (134,466
    // before). BIP38 for these three coins doubles the feature sets of each alone and of one set
    // with all three: Dogecoin alone 15 to 31, Litecoin and Bitcoin Cash alone 63 to 127 each, and
    // that set 63 to 127, 208 builds more (135,051 before). The Deriver's BIP38 encryption of these
    // coins' P2PKH keys admits bip38-encrypt without Bitcoin and Dash: the five Deriver coin sets
    // that hold one of them and neither of those (each of the three alone, and the two sets of the
    // table's coins with and without Ethereum) gain 1,280 feature sets each, 6,400 builds
    // (135,259 before). Each stablecoin with each of its 20 networks alone adds 20 Viewer builds
    // and 60 Scanner builds (AUD-042-BLD001), and custom paths now need seed discovery and a coin
    // that offers them, which takes 33 Multi-Chain and 1 Dash Community Scanner builds away
    // (AUD-042-BLD003; 141,659 before).
    expect(plan).toHaveLength(141705);
    expect(new Set(plan.map(({ relativePath }) => relativePath)).size).toBe(plan.length);
  });

  it("preserves required feature invariants", () => {
    for (const job of plan) {
      expect(job.coins.length).toBeGreaterThan(0);
      if (job.profileId === "dash-community") expect(job.coins).toEqual(["dash"]);
      if (job.toolId === "key-derivation") expect(job.features).toContain("derive");
      for (const needsMnemoCode of ["mnemocode-cards", "sskr"])
        if (job.features.includes(needsMnemoCode)) expect(job.features).toContain("mnemocode");
      if (job.toolId === "psbt-inspector") expect(job.features.length).toBeGreaterThan(0);
      if (job.toolId === "discovery-scanner") {
        expect(
          job.features.some(
            (feature) => feature === "seed-discovery" || feature === "watch-only-discovery",
          ),
        ).toBe(true);
        if (job.coins.some((coin) => isAccountCoin(coin) || coin === "cardano"))
          expect(job.features).toContain("seed-discovery");
        if (job.features.includes("custom-paths")) {
          expect(job.features).toContain("seed-discovery");
          expect(job.coins.some(offersCustomPaths)).toBe(true);
        }
      }
    }
  });

  it("can constrain planning without changing composition rules", () => {
    const discovery = createBuildMatrixPlan(["multi-chain"], "discovery-scanner");
    // 15 coin sets without an account coin × 5 feature sets (custom paths only with seed
    // discovery); each account coin and Cardano alone × 1 (seed discovery: no custom path and no
    // public-key scan); 8 sets with every table coin × 4 (seed discovery), and the same 8 sets
    // without the account coins × 1 (watch-only); each stablecoin with one of its networks, 10
    // EVM networks × 5 and 10 account coins × 1. Cardano, a coin of the single-key table, is one
    // of those table coins (266 before); the Scanner's wallet-matcher feature is gone (R64 Scanner
    // M-1, 270 before); 158 before the stablecoins' pairs and the needs of custom paths
    // (AUD-042-BLD001, AUD-042-BLD003).
    expect(discovery).toHaveLength(185);
    // Watch-only builds hold several EVM networks again, never an account coin.
    const watchOnly = discovery.filter(({ features }) => !features.includes("seed-discovery"));
    expect(
      watchOnly.some(({ coins }) => coins.filter((coin) => EVM_COINS.has(coin)).length > 1),
    ).toBe(true);
    expect(watchOnly.every(({ coins }) => !coins.some((coin) => isAccountCoin(coin)))).toBe(true);
    expect(discovery.every(({ toolId }) => toolId === "discovery-scanner")).toBe(true);
  });
});

// AUD-042-BLD001: the plan held no stablecoin beside one network alone; every pair is planned now.
describe("the stablecoins' pairs in the plan of the connected tools", () => {
  // Each stablecoin with each network it is read on, listed by hand: Base and USDC, Tron and USDT
  // first, as the audit found them missing.
  const PAIRS = [
    ["base", "usdc"],
    ["tron", "usdt"],
    ...["ethereum", "avalanche", "solana", "near", "ton", "bnb-chain"].map((host) => [
      host,
      "usdt",
    ]),
    ...[
      "ethereum",
      "arbitrum",
      "optimism",
      "polygon",
      "avalanche",
      "solana",
      "stellar",
      "near",
      "hedera",
      "xrp",
      "injective",
      "bnb-chain",
    ].map((host) => [host, "usdc"]),
  ];

  it.each(["activity-viewer", "discovery-scanner"])("builds each pair alone in the %s", (tool) => {
    const planned = new Set(
      createBuildMatrixPlan(["multi-chain"], tool)
        .filter(({ coins }) => coins.length === 2 && coins.some(isStablecoin))
        .map(({ coins }) => coins.join("+")),
    );
    expect(PAIRS).toHaveLength(20);
    expect(planned).toEqual(new Set(PAIRS.map((pair) => pair.join("+"))));
  });
});

describe("bounded standalone build smoke matrix", () => {
  const full = createBuildMatrixPlan();
  const smoke = createBuildMatrixSmokePlan();
  const fullKeys = new Set(
    full.map(({ profileId, toolId, coins, features }) =>
      [profileId, toolId, coins.join(","), features.join(",")].join("|"),
    ),
  );

  it("selects a stable unique subset of valid builds", () => {
    // Each of the nine account coins and of the EVM networks alone, in the Scanner and in the
    // Viewer; Cardano alone in the Deriver (120 before), in the Viewer (121 before), and in the
    // Scanner (122 before). The Scanner's wallet-matcher feature, gone (R64 Scanner M-1), took one
    // minimal build in each edition (123 before). Avalanche, BNB Smart Chain and Polygon add their
    // own Deriver builds (121 before). Litecoin, Bitcoin Cash and Dogecoin each add an Inspector
    // build of its own (124 before). The watch-only Scanner builds with custom paths, one in each
    // edition, are no longer valid (AUD-042-BLD003, 127 before).
    expect(smoke).toHaveLength(125);
    expect(new Set(smoke.map(({ relativePath }) => relativePath)).size).toBe(smoke.length);
    for (const job of smoke) {
      expect(
        fullKeys.has(
          [job.profileId, job.toolId, job.coins.join(","), job.features.join(",")].join("|"),
        ),
      ).toBe(true);
    }
  });

  it("covers every supported coin and optional feature in each applicable profile", () => {
    for (const profileId of ["multi-chain", "dash-community"]) {
      const profileJobs = smoke.filter((job) => job.profileId === profileId);
      for (const toolId of new Set(profileJobs.map(({ toolId }) => toolId))) {
        const jobs = profileJobs.filter((job) => job.toolId === toolId);
        const fullJobs = full.filter((job) => job.profileId === profileId && job.toolId === toolId);
        for (const coin of new Set(fullJobs.flatMap(({ coins }) => coins))) {
          // A stablecoin stands on its networks' coins, so it is never built alone.
          const covers = isStablecoin(coin)
            ? (job) => job.coins.includes(coin)
            : (job) => job.coins.length === 1 && job.coins[0] === coin;
          expect(jobs.some(covers)).toBe(true);
        }
        for (const feature of new Set(fullJobs.flatMap(({ features }) => features))) {
          expect(jobs.some((job) => job.features.includes(feature))).toBe(true);
        }
      }
    }
  });
});
