import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assertValidMnemonic } from "@ckd/core/bip39.js";
import type { RecoveryNetworkApi } from "@ckd/network-boundary/protocol.js";
import { candidateSummary, scanCandidates } from "../src/candidate-scan.js";
import { failedReport } from "../src/wallet-result.js";
import { DASH_SEED_RECOVERY_ADAPTER } from "../src/coins/dash/seed.js";
import type {
  RecoveryCoinAdapter,
  RecoveryScanConfig,
  RecoveryScanContext,
  RecoverySeedInput,
  RecoverySection,
} from "../src/types.js";

vi.mock("@ckd/dash-wasm/dash_shielded_wasm_bg.wasm", async () => {
  const { readFileSync } = await import("node:fs");
  return {
    default: readFileSync(
      new URL(
        "../../../packages/dash-shielded-wasm/generated/dash_shielded_wasm_bg.wasm",
        import.meta.url,
      ),
    ),
  };
});

// Counts each Orchard key's derivation and page check of the real engine, keeps each derived key to
// see it wiped, and lets a test cancel at one of them (R66 M-1).
const keyWork = vi.hoisted(() => ({
  derived: 0,
  checked: 0,
  keys: [] as Array<{ hex: string }>,
  onDerive: undefined as (() => void) | undefined,
  onCheck: undefined as (() => void) | undefined,
}));
vi.mock("@ckd/coins/dash/shielded.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ckd/coins/dash/shielded.js")>();
  return {
    ...actual,
    deriveDashShielded: (...args: Parameters<typeof actual.deriveDashShielded>) => {
      keyWork.derived += 1;
      keyWork.onDerive?.();
      return actual.deriveDashShielded(...args);
    },
  };
});
vi.mock("@ckd/dash-network/orchard-scanner.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ckd/dash-network/orchard-scanner.js")>();
  return {
    ...actual,
    assertCanonicalViewingKey: (key: Parameters<typeof actual.assertCanonicalViewingKey>[0]) => {
      keyWork.keys.push(key);
      actual.assertCanonicalViewingKey(key);
    },
    scanEncryptedPage: (...args: Parameters<typeof actual.scanEncryptedPage>) => {
      keyWork.checked += 1;
      keyWork.onCheck?.();
      return actual.scanEncryptedPage(...args);
    },
  };
});
beforeEach(() => {
  keyWork.derived = keyWork.checked = 0;
  keyWork.keys = [];
  keyWork.onDerive = keyWork.onCheck = undefined;
});
afterEach(() => vi.useRealTimers());

const config = {
  network: "mainnet",
  account: 7,
  scanCore: false,
  scanCustomPath: true,
  includeUsedZeroBalance: false,
} as RecoveryScanConfig;
function context(signal = new AbortController().signal): RecoveryScanContext {
  return {
    signal,
    networkApi: {} as RecoveryScanContext["networkApi"],
    onProgress: vi.fn(),
    onFinding: vi.fn(),
  };
}
function inputs(): RecoverySeedInput[] {
  return [1, 2].map((n) => ({
    id: `candidate-${n}`,
    label: `Candidate ${n}`,
    mnemonic: `phrase${n}`,
    passphrase: `password${n}`,
  }));
}
function adapter(id: string): RecoveryCoinAdapter {
  return {
    id,
    label: id,
    networks: ["mainnet"],
    scan: vi.fn(async (input, cfg) => {
      const report = failedReport(input, cfg, id, id, "");
      report.warnings = [];
      report.sections[0]!.state = "complete";
      report.sections[0]!.balanceAvailable = true;
      return report;
    }),
  };
}

describe("automatic ready-candidate scanning", () => {
  it("visits each candidate then each coin, preserves the phrase until all coins finish and respects configured result visibility", async () => {
    const candidates = inputs();
    const order: string[] = [];
    const coins = ["bitcoin", "dash"].map((id) => {
      const coin = adapter(id);
      const original = coin.scan;
      coin.scan = vi.fn(async (input, cfg, ctx) => {
        order.push(`${input.mnemonic}:${id}`);
        expect(input.passphrase).toBe(input.mnemonic.replace("phrase", "password"));
        expect(cfg.account).toBe(7);
        expect(cfg.scanCustomPath).toBe(false);
        expect(cfg.includeUsedZeroBalance).toBe(false);
        expect(cfg.scanCore).toBe(id !== "dash");
        await Promise.resolve();
        return original(input, cfg, ctx);
      });
      return coin;
    });
    const results = vi.fn();
    await scanCandidates(candidates, coins, config, context(), (s) => s, results);
    expect(order).toEqual(["phrase1:bitcoin", "phrase1:dash", "phrase2:bitcoin", "phrase2:dash"]);
    expect(results.mock.calls.map(([r]) => r.inputId)).toEqual([
      "candidate-1-bitcoin",
      "candidate-1-dash",
      "candidate-2-bitcoin",
      "candidate-2-dash",
    ]);
    expect(candidates.every((input) => input.mnemonic === "" && input.passphrase === "")).toBe(
      true,
    );
  });
  it("does not expose invalid phrases or stop subsequent candidates", async () => {
    const coin = adapter("dash");
    const results = vi.fn();
    await scanCandidates(
      inputs(),
      [coin],
      config,
      context(),
      (s) => {
        if (s === "phrase1") throw new Error(s);
        return s;
      },
      results,
    );
    expect(coin.scan).toHaveBeenCalledTimes(1);
    expect(results.mock.calls[0]![0].coinId).toBe("input");
    expect(JSON.stringify(results.mock.calls)).not.toContain("phrase1");
    expect(results.mock.calls).toHaveLength(2);
  });
  it("retains explicit failures and proceeds to the next coin without exposing provider errors", async () => {
    const broken = adapter("bitcoin");
    broken.scan = vi.fn(async () => {
      throw new Error("phrase1");
    });
    const results = vi.fn();
    await scanCandidates(inputs(), [broken, adapter("dash")], config, context(), (s) => s, results);
    expect(results.mock.calls).toHaveLength(4);
    expect(results.mock.calls[0]![0].sections[0].state).toBe("failed");
    expect(JSON.stringify(results.mock.calls)).not.toContain("phrase1");
  });
  it("marks unsupported networks unknown without calling their adapter", async () => {
    const coin: RecoveryCoinAdapter = { ...adapter("dash"), networks: ["testnet"] };
    const results = vi.fn();
    await scanCandidates(inputs(), [coin], config, context(), (s) => s, results);
    expect(coin.scan).not.toHaveBeenCalled();
    expect(candidateSummary(results.mock.calls[0]![0])).toContain("unknown");
  });
  it("stops between bounded operations, records cancellation and wipes all candidates", async () => {
    const abort = new AbortController();
    const coin = adapter("dash");
    coin.scan = vi.fn(async () => {
      abort.abort();
      throw new Error("stopped");
    });
    const candidates = inputs();
    const results = vi.fn();
    const later = adapter("other");
    await expect(
      scanCandidates(candidates, [coin, later], config, context(abort.signal), (s) => s, results),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(later.scan).not.toHaveBeenCalled();
    expect(results).toHaveBeenCalledTimes(1);
    expect(candidates.every((input) => input.mnemonic === "" && input.passphrase === "")).toBe(
      true,
    );
  });
  it("keeps a coin's found balance when Cancel comes after its discovery, before its history", async () => {
    const abort = new AbortController();
    const coin = adapter("bitcoin");
    coin.scan = vi.fn(async (input, cfg) => {
      const report = failedReport(input, cfg, "bitcoin", "Bitcoin", "");
      report.warnings = [];
      const section = report.sections[0]!;
      section.state = "complete";
      section.balanceAvailable = true;
      section.findings = [
        {
          id: "funded",
          title: "1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH",
          subtitle: "",
          balanceAtomic: 1n,
          balanceLabel: "0.00000001 BTC",
          fields: [],
        },
      ];
      // Cancel arrives once discovery has finished, before the history of the finding is read.
      abort.abort();
      return report;
    });
    const later = adapter("dash");
    const results = vi.fn();
    await expect(
      scanCandidates(inputs(), [coin, later], config, context(abort.signal), (s) => s, results),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(later.scan).not.toHaveBeenCalled();
    expect(results).toHaveBeenCalledTimes(1);
    const [published] = results.mock.calls[0]!;
    expect(published.coinId).toBe("bitcoin");
    expect(published.sections[0].findings[0].balanceAtomic).toBe(1n);
    expect(published.sections[0].findings[0].history?.status).not.toBe("complete");
    expect(published.warnings.join(" ")).toMatch(/cancelled/iu);
  });
  it("does not confuse missing balances, skipped coverage, zero balances and funded partial findings", () => {
    const report = failedReport(inputs()[0]!, config, "dash", "Dash", "failed");
    expect(candidateSummary(report)).toContain("unknown");
    const section = report.sections[0]!;
    section.state = "complete";
    section.balanceAvailable = true;
    expect(candidateSummary(report)).toContain("within scanned coverage");
    section.findings.push({
      id: "a",
      title: "a",
      subtitle: "",
      balanceAtomic: 0n,
      balanceLabel: "0",
      fields: [],
    });
    expect(candidateSummary(report)).toContain("Resources / activity");
    section.findings[0]!.balanceAtomic = null;
    expect(candidateSummary(report)).toContain("incomplete");
    section.findings[0]!.balanceAtomic = 1n;
    section.state = "partial";
    expect(candidateSummary(report)).toContain("1 funded resource found · incomplete");
    section.state = "skipped";
    expect(candidateSummary(report)).toContain("unknown");
  });
});

/** The Orchard pool alone, so that the shared pass is the only network work. */
const orchardOnly: RecoveryScanConfig = {
  network: "mainnet",
  account: 0,
  scanCore: false,
  coreReceiveCount: 0,
  coreChangeCount: 0,
  scanLegacyCore: false,
  legacyCoreCount: 0,
  scanCoinJoin: false,
  coinJoinExternalCount: 0,
  coinJoinInternalCount: 0,
  scanIdentityFunding: false,
  identityFundingCount: 0,
  scanProviderCollateral: false,
  providerCollateralCount: 0,
  scanPlatformAddresses: false,
  platformAddressCount: 0,
  scanPlatformIdentities: false,
  identityStartIndex: 0,
  identityGapLimit: 1,
  identityScanLimit: 1,
  includeUsedZeroBalance: false,
  scanShieldedPool: true,
};

/**
 * A pool at a steady proof height that records each page start: empty, so that a stream ends
 * after two empty reads at 0, or with one synthetic action at 0 (all-zero bytes that no key
 * decrypts), so that it ends after two empty reads at 2048.
 */
function poolApi(pageStarts: string[], firstAction = false): RecoveryNetworkApi {
  const unavailable = async (): Promise<never> => {
    throw new Error("Unexpected network operation.");
  };
  return new Proxy({} as RecoveryNetworkApi, {
    get: (_target, name) =>
      name === "shieldedPage"
        ? async (_network: string, start: string) => {
            pageStarts.push(start);
            return {
              notes:
                firstAction && start === "0"
                  ? [
                      {
                        cmx: new Uint8Array(32),
                        nullifier: new Uint8Array(32).fill(1),
                        cvNet: new Uint8Array(32),
                        encryptedNote: new Uint8Array(216),
                      },
                    ]
                  : [],
              metadata: {
                height: "10",
                coreChainLockedHeight: 1,
                protocolVersion: 1,
                timeMs: "1",
              },
            };
          }
        : unavailable,
  });
}

/** Three public BIP39 test vectors, as ready candidates with the given passphrases. */
function vectorCandidates(passphrases = ["", "", ""]): RecoverySeedInput[] {
  return [
    "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
    "legal winner thank year wave sausage worth useful legal winner thank yellow",
    "letter advice cage absurd amount doctor acoustic avoid letter advice cage above",
  ].map((mnemonic, n) => ({
    id: `c${n}`,
    label: `Candidate ${n}`,
    mnemonic,
    passphrase: passphrases[n]!,
  }));
}

const wiped = (candidates: RecoverySeedInput[]): boolean =>
  candidates.every((input) => input.mnemonic === "" && input.passphrase === "");

describe("the Orchard pool in a search across coins", () => {
  it("downloads the pool once for every ready candidate, as a seed batch does (R65 L-1)", async () => {
    // Public BIP39 test vectors, and one invalid candidate that the shared pass leaves out.
    const candidates = [
      "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
      "abandon abandon",
      "legal winner thank year wave sausage worth useful legal winner thank yellow",
      "letter advice cage absurd amount doctor acoustic avoid letter advice cage above",
    ].map((mnemonic, n) => ({ id: `c${n}`, label: `Candidate ${n}`, mnemonic, passphrase: "" }));
    const pageStarts: string[] = [];
    const results = vi.fn();
    await scanCandidates(
      candidates,
      [DASH_SEED_RECOVERY_ADAPTER],
      orchardOnly,
      { ...context(), networkApi: poolApi(pageStarts) },
      assertValidMnemonic,
      results,
    );
    expect(pageStarts).toEqual(["0", "0"]);
    expect(
      results.mock.calls.map(([result]) => [
        result.inputId,
        result.sections.map((section: { id: string; state: string }) => section.state).join(" "),
      ]),
    ).toEqual([
      ["c0-dash", "skipped skipped skipped skipped skipped skipped complete"],
      ["c1", "failed"],
      ["c2-dash", "skipped skipped skipped skipped skipped skipped complete"],
      ["c3-dash", "skipped skipped skipped skipped skipped skipped complete"],
    ]);
    expect(wiped(candidates)).toBe(true);
  });

  it("derives the pass's keys one phrase per turn, so that Cancel stops it before the next key (R66 M-1)", async () => {
    const abort = new AbortController();
    keyWork.onDerive = () => abort.abort();
    const candidates = vectorCandidates();
    const pageStarts: string[] = [];
    await expect(
      scanCandidates(
        candidates,
        [DASH_SEED_RECOVERY_ADAPTER],
        orchardOnly,
        { ...context(abort.signal), networkApi: poolApi(pageStarts) },
        assertValidMnemonic,
        vi.fn(),
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect([keyWork.derived, keyWork.checked, pageStarts.length]).toEqual([1, 0, 0]);
    expect(keyWork.keys.map((key) => key.hex)).toEqual([""]);
    expect(wiped(candidates)).toBe(true);
  });

  it("derives no key for a run that is already cancelled (R66 M-1)", async () => {
    const abort = new AbortController();
    abort.abort();
    const candidates = vectorCandidates();
    await expect(
      scanCandidates(
        candidates,
        [DASH_SEED_RECOVERY_ADAPTER],
        orchardOnly,
        { ...context(abort.signal), networkApi: poolApi([]) },
        assertValidMnemonic,
        vi.fn(),
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    // The pass outlives the run's rejection by its first turn; it must stop there.
    for (let turn = 0; turn < 3; turn += 1) await new Promise((next) => setTimeout(next, 0));
    expect(keyWork.derived).toBe(0);
    expect(wiped(candidates)).toBe(true);
  });

  it("checks a page with one key per turn, so that Cancel stops it before the next key (R66 M-1)", async () => {
    const abort = new AbortController();
    keyWork.onCheck = () => abort.abort();
    const candidates = vectorCandidates();
    const pageStarts: string[] = [];
    await expect(
      scanCandidates(
        candidates,
        [DASH_SEED_RECOVERY_ADAPTER],
        orchardOnly,
        { ...context(abort.signal), networkApi: poolApi(pageStarts, true) },
        assertValidMnemonic,
        vi.fn(),
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect([keyWork.derived, keyWork.checked]).toEqual([3, 1]);
    expect(pageStarts).toEqual(["0"]);
    expect(keyWork.keys.map((key) => key.hex)).toEqual(["", "", ""]);
    expect(wiped(candidates)).toBe(true);
  });

  it("takes the pass's key turns while timers stand still, as they nearly do in a background tab (R68 Scanner/Viewer M-1)", async () => {
    vi.useFakeTimers();
    const candidates = vectorCandidates();
    const pageStarts: string[] = [];
    const results = vi.fn();
    await scanCandidates(
      candidates,
      [DASH_SEED_RECOVERY_ADAPTER],
      orchardOnly,
      { ...context(), networkApi: poolApi(pageStarts, true) },
      assertValidMnemonic,
      results,
    );
    // Every phrase's key, and every key's check of the page with an action, each in its turn.
    expect([keyWork.derived, keyWork.checked]).toEqual([3, 3]);
    expect(pageStarts).toEqual(["0", "2048", "2048"]);
    expect(
      results.mock.calls.map(
        ([result]) => result.sections.find(({ id }: RecoverySection) => id === "shielded")!.state,
      ),
    ).toEqual(["complete", "complete", "complete"]);
  });

  it.each(["0", "2048"])(
    "checks every candidate's pool when one passphrase is the pool position %s (R66 L-1, L-2)",
    async (passphrase) => {
      const candidates = vectorCandidates(["", passphrase, ""]);
      const pageStarts: string[] = [];
      const results = vi.fn();
      await scanCandidates(
        candidates,
        [DASH_SEED_RECOVERY_ADAPTER],
        orchardOnly,
        { ...context(), networkApi: poolApi(pageStarts, true) },
        assertValidMnemonic,
        results,
      );
      expect(pageStarts).toEqual(["0", "2048", "2048"]);
      const orchard = results.mock.calls.map(([result]) => {
        const section = result.sections.find(({ id }: RecoverySection) => id === "shielded")!;
        return [
          result.inputId,
          section.state,
          section.metrics.find(({ label }: { label: string }) => label === "DAPI pages")?.value,
          section.proof,
        ];
      });
      const proof =
        "Complete from pool position 0 through 2 proof-verified empty terminal reads at aligned position 2048 · proof height 10 · protocol 1 · bounded-memory page stream shared by this run's phrases";
      const pages = "3 · one-pass stream shared by this run's phrases";
      expect(orchard).toEqual([
        ["c0-dash", "complete", pages, proof],
        ["c1-dash", "complete", pages, proof],
        ["c2-dash", "complete", pages, proof],
      ]);
      expect(keyWork.checked).toBe(3);
      expect(keyWork.keys.map((key) => key.hex)).toEqual(["", "", ""]);
      expect(wiped(candidates)).toBe(true);
    },
  );
});

describe("a candidate scan whose run already ended", () => {
  it("registers no phrase in any guard and wipes the candidates (AUD-037-API004)", async () => {
    const abort = new AbortController();
    abort.abort();
    const registered: string[] = [];
    const guard = {
      registerString: (label: string) => registered.push(label),
      registerBytes: (label: string) => registered.push(label),
    };
    const candidates = inputs();
    const results = vi.fn();
    await expect(
      scanCandidates(
        candidates,
        [adapter("dash")],
        config,
        { ...context(abort.signal), sessionSecretGuard: guard } as unknown as RecoveryScanContext,
        (s) => s,
        results,
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(registered).toEqual([]);
    expect(results).not.toHaveBeenCalled();
    expect(
      candidates.every(({ mnemonic, passphrase }) => mnemonic === "" && passphrase === ""),
    ).toBe(true);
  });
});
