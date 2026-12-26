import { afterEach, describe, expect, it, vi } from "vitest";
// First, so that the fixture's mock of the page's downloads stands before the page's modules load.
import {
  exportedText,
  fixture,
  network,
  renderedSummaries,
  settle,
  type Control,
} from "./multichain-fixture.js";
import { clearAll } from "@ckd/test-support/clear-all.js";
import { BITCOIN_LOOKUP_FORM } from "../src/bitcoin-lookup-form.js";
import { emptyPublicHistory as emptyHistory } from "@ckd/public-data-providers/history.js";
import { ShieldedActivityLedger } from "@ckd/dash-network/activity.js";
import { streamShieldedPages } from "@ckd/dash-network/shielded-stream-policy.js";
import { normalizeViewingKey } from "@ckd/dash-network/viewing-key.js";
import { orchardLoopback } from "./orchard-boundary-loopback.js";

afterEach(() => vi.clearAllMocks());

describe("shared Activity Viewer query ownership", () => {
  it("keeps the selected coin's label when the Dash presentation is asked again", async () => {
    const { element, view } = fixture();
    await settle();
    const label = element("viewer-input-label").textContent;
    expect(label).toMatch(/^Bitcoin /u);
    // Typing, a key choice and a network change ask the Dash presentation again; with Bitcoin
    // selected it must leave Bitcoin's label as it is.
    view.updateInputMode("core");
    expect(element("viewer-input-label").textContent).toBe(label);
  });

  it("locks Coin during Dash queries and lets Clear/Cancel reach the Dash owner even after a scripted coin change", async () => {
    const { element, view } = fixture();
    await settle();
    element("viewer-coin").value = "dash";
    view.setRunning(true, true, "core");
    expect(element("viewer-coin").disabled).toBe(true);
    element("viewer-coin").value = "bitcoin";
    const cancel = vi.fn();
    element("cancel-button").addEventListener("click", cancel);
    element("cancel-button").click();
    // Clear all stays with the Dash queries: the external lookups do not take it over.
    expect(view.clearHandedOver()).toBe(false);
    expect(cancel).toHaveBeenCalledOnce();
    view.setRunning(false, true, "core");
    expect(element("viewer-coin").disabled).toBe(false);
  });

  it("gives Clear all to exactly one owner: the external lookups or the Dash queries", async () => {
    const dash = vi.fn();
    const { element, view, document } = fixture(false, undefined, dash);
    await settle();
    // The external lookups' own clear empties the lookup fields; the Dash stand-in does not.
    const external = vi.spyOn(view.fields, "clear");
    const owner = () => {
      const owners = [
        dash.mock.calls.length > 0 && "dash",
        external.mock.calls.length > 0 && "external",
      ];
      dash.mockClear();
      external.mockClear();
      return owners.filter(Boolean);
    };
    // Bitcoin selected and idle: the external lookups own the page.
    clearAll(document);
    expect(owner()).toEqual(["external"]);
    // Dash selected and idle.
    element("viewer-coin").value = "dash";
    clearAll(document);
    expect(owner()).toEqual(["dash"]);
    // A Dash query runs, and script turns the locked Coin control to Bitcoin.
    view.setRunning(true, true, "core");
    element("viewer-coin").value = "bitcoin";
    clearAll(document);
    expect(owner()).toEqual(["dash"]);
    view.setRunning(false, true, "core");
    // A Bitcoin lookup runs, and script turns the Coin control to Dash.
    network.addressHistory.mockImplementation(() => new Promise(() => {}));
    element("full-viewing-key").value = "1BoatSLRHtKNngkdXEeobR76b53LETtpyT";
    element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(view.isQueryRunning()).toBe(true));
    element("viewer-coin").value = "dash";
    external.mockClear();
    clearAll(document);
    expect(owner()).toEqual(["external"]);
  });

  for (const action of ["clear-viewer", "cancel-button"]) {
    it(`discards a late successful Bitcoin response after ${action}`, async () => {
      const { element, view, document } = fixture();
      await settle();
      let resolveHistory: (value: ReturnType<typeof emptyHistory>) => void = () => {};
      network.addressHistory.mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveHistory = resolve;
          }),
      );
      network.utxoAddresses.mockResolvedValue([{ balance: "1" }]);
      element("full-viewing-key").value = "1BoatSLRHtKNngkdXEeobR76b53LETtpyT";
      element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
      // The fields settle before they are read: the query starts a microtask later.
      await vi.waitFor(() => expect(view.isQueryRunning()).toBe(true));
      for (const id of [
        "viewer-coin",
        "viewer-network",
        "full-viewing-key",
        "viewer-batch-input",
        "[data-query-mode]",
      ]) {
        expect(element(id).disabled).toBe(true);
      }
      const signal = network.addressHistory.mock.calls[0]![2] as AbortSignal;
      // Even a programmatic coin change must not redirect cancellation to Dash.
      element("viewer-coin").value = "dash";
      // Clear all runs the page's wipes (ClearButtons); Cancel is the button's own.
      if (action === "clear-viewer") clearAll(document);
      else element(action).click();
      expect(signal.aborted).toBe(true);
      resolveHistory({ ...emptyHistory("BTC", "satoshi", 8), status: "complete" });
      await settle();
      expect(element("viewer-results").hidden).toBe(true);
      expect(renderedSummaries(element)).toEqual([]);
      expect(view.isQueryRunning()).toBe(false);
      if (action === "clear-viewer") {
        expect(element("viewer-status").hidden).toBe(true);
        expect(element("full-viewing-key").value).toBe("");
      } else expect(element("viewer-status").textContent).toBe("Query cancelled.");
    });
  }

  it("renders a successful external query and restores shared controls", async () => {
    const { element, view } = fixture();
    await settle();
    network.addressHistory.mockResolvedValue({
      ...emptyHistory("BTC", "satoshi", 8),
      status: "complete",
    });
    network.utxoAddresses.mockResolvedValue([{ balance: "1" }]);
    element("full-viewing-key").value = "1BoatSLRHtKNngkdXEeobR76b53LETtpyT";
    element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
    await settle();
    expect(element("viewer-results").hidden).toBe(false);
    expect(renderedSummaries(element)).toHaveLength(1);
    expect(view.canStartQuery()).toBe(true);
    expect(element("viewer-coin").disabled).toBe(false);
    expect(element("cancel-button").disabled).toBe(true);
  });

  it("cannot bypass the startup self-test through an external-coin submit event", async () => {
    const { element, view } = fixture();
    await settle();
    view.setRunning(false, false, "core");
    element("full-viewing-key").value = "1BoatSLRHtKNngkdXEeobR76b53LETtpyT";
    element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
    expect(network.addressHistory).not.toHaveBeenCalled();
    expect(element("scan-button").disabled).toBe(true);
  });
});

it("presses Auto only when Dash is entered from another coin, keeping a chosen type (AUD-042-UI004)", async () => {
  const { element } = fixture();
  await settle();
  let autoClicks = 0;
  element('[data-detection-mode="auto"]').addEventListener("click", () => {
    autoClicks += 1;
  });
  const change = (id: string, value: string): Promise<void> => {
    element(id).value = value;
    element(id).dispatchEvent(new Event("change"));
    return settle();
  };
  await change("viewer-coin", "dash");
  expect(autoClicks).toBe(1);
  // A network change and an input-mode click leave the type the person chose, Auto or Advanced.
  await change("viewer-network", "testnet");
  element("[data-query-mode]").click();
  await settle();
  await change("viewer-network", "mainnet");
  expect(autoClicks).toBe(1);
  await change("viewer-coin", "bitcoin");
  await change("viewer-coin", "dash");
  expect(autoClicks).toBe(2);
});

it.each([1, 5])(
  "looks up %i external batch line(s) at once, in input order, keeping the others when one fails (AUD-042-UI005)",
  async (limit) => {
    const { element } = fixture(true);
    await settle();
    element("viewer-batch-concurrency").value = String(limit);
    // Three public Bitcoin addresses (BIP173's example, a P2PKH and a P2SH); the middle one fails.
    const lines = [
      "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
      "1BoatSLRHtKNngkdXEeobR76b53LETtpyT",
      "3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy",
    ];
    const answers = new Map<string, { answer: () => void; fail: () => void }>();
    let outstanding = 0;
    let peak = 0;
    network.addressHistory.mockImplementation(
      (_network: string, address: string) =>
        new Promise((resolve, reject) => {
          peak = Math.max(peak, (outstanding += 1));
          const settled = (): void => {
            outstanding -= 1;
          };
          answers.set(address, {
            answer: () => {
              settled();
              resolve({ ...emptyHistory("BTC", "satoshi", 8), status: "complete" });
            },
            fail: () => {
              settled();
              reject(new Error("Synthetic provider failure on line two."));
            },
          });
        }),
    );
    network.utxoAddresses.mockResolvedValue([{ balance: "1" }]);
    element("viewer-batch-input").value = lines.join("\n");
    element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
    for (const [index, address] of lines.entries()) {
      // One at a time, each line starts once the one before it settled; at 5 all start at once.
      await vi.waitFor(() => expect(answers.size).toBe(limit === 1 ? index + 1 : lines.length));
      if (index === 1) answers.get(address)!.fail();
      else answers.get(address)!.answer();
    }
    await vi.waitFor(() => expect(element("viewer-results").hidden).toBe(false));
    expect(peak).toBe(Math.min(limit, lines.length));
    expect(element("viewer-error").hidden).toBe(true);
    const report = JSON.parse(await exportedText(element, "json")) as {
      results: {
        address: string;
        balanceAtomic: string | null;
        history: { status: string; note: string };
      }[];
    };
    expect(report.results.map(({ address, balanceAtomic }) => [address, balanceAtomic])).toEqual([
      [lines[0], "1"],
      [lines[1], null],
      [lines[2], "1"],
    ]);
    expect(report.results[1]!.history).toMatchObject({ status: "unavailable" });
    expect(report.results[1]!.history.note).toContain("Synthetic provider failure on line two.");
  },
);

it("counts Ethereum addresses once regardless of casing, while keeping distinct accounts", async () => {
  const { element } = fixture(true);
  await settle();
  element("viewer-coin").value = "ethereum";
  const address = "0x52908400098527886E0F7030069857D2E4169EE7";
  const other = "0xde709f2102306220921060314715629080e2fb77";
  element("viewer-batch-input").value = [address, address.toLowerCase(), other].join("\n");
  network.addressHistory.mockResolvedValue({
    ...emptyHistory("ETH", "wei", 18),
    status: "complete",
  });
  network.evmAccounts.mockImplementation(async (_coin, _network, addresses) => ({
    chainId: "1",
    blockNumber: "1",
    entries: addresses.map((address: string) => ({
      address,
      balance: "1000000000000000000",
      nonce: "0",
    })),
  }));
  element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
  await settle();
  expect(network.evmAccounts).toHaveBeenCalledTimes(2);
  expect(element("viewer-results-description").textContent).toBe("2 public addresses");
  const [cards = []] = renderedSummaries(element);
  expect(cards[0]!.append.mock.calls[0]![2].textContent).toBe("2 ETH");
});

it("refuses a batch of more than 100 distinct lines before any request, and takes 100", async () => {
  const { element } = fixture(true);
  await settle();
  element("viewer-coin").value = "ethereum";
  // 100 addresses, then the first again in capitals: one account more than once, a 101st line.
  const address = (at: number): string => `0x${(0xabc + at).toString(16).padStart(40, "0")}`;
  const lines = Array.from({ length: 100 }, (_, at) => address(at));
  element("viewer-batch-input").value = [
    ...lines,
    address(0).toUpperCase().replace("0X", "0x"),
  ].join("\n");
  element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
  await vi.waitFor(() => expect(element("viewer-error").hidden).toBe(false));
  expect(element("viewer-error").textContent).toBe(
    "A batch takes at most 100 distinct lines. Split it into several batches.",
  );
  expect(network.evmAccounts).not.toHaveBeenCalled();
  element("viewer-batch-input").value = lines.join("\n");
  element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
  await vi.waitFor(() => expect(network.evmAccounts).toHaveBeenCalled());
});

it("refuses a batch longer than the screen reads before the screen and any request, and keeps it", async () => {
  const { element } = fixture(true);
  await settle();
  element("viewer-coin").value = "ethereum";
  const address = (at: number): string => `0x${(0xabc + at).toString(16).padStart(40, "0")}`;
  // 100 addresses twice, blank lines between: 200 non-empty lines, at the limit.
  const lines = Array.from({ length: 100 }, (_, at) => address(at));
  const atLimit = [...lines, ...lines].join("\n\n");
  // One line more, a private key among them: refused by its size before the screen reads it, so
  // the text stays in its field (the private key 1, a public test value).
  const over = `${atLimit}\nKwDiBf89QgGbjEhKnhXJuH7LrciVrZi3qYjgd9M7rFU73sVHnoWn`;
  element("viewer-batch-input").value = over;
  element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
  await vi.waitFor(() => expect(element("viewer-error").hidden).toBe(false));
  expect(element("viewer-error").textContent).toBe(
    "A batch takes at most 100 distinct lines, 200 lines in all and 65,536 characters. Split it into several batches.",
  );
  expect(element("viewer-batch-input").value).toBe(over);
  expect(network.evmAccounts).not.toHaveBeenCalled();
  element("viewer-batch-input").value = atLimit;
  element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
  await vi.waitFor(() => expect(network.evmAccounts).toHaveBeenCalled());
});

it("counts a Hedera account that two lookups reach once in the batch's current balance", async () => {
  const { element } = fixture(true);
  await settle();
  element("viewer-coin").value = "hedera";
  element("viewer-coin").dispatchEvent(new Event("change"));
  await settle();
  // The account by its number and by its long-zero EVM address, and the key that holds it and one
  // more account, read a moment later: three lookups reach 0.0.163372, which counts once.
  const der =
    "302a300506032b657003210010fcec8c5db29aeab62272a08be39b1ec75eba50624351fba9948ff5d3d78ecf";
  const longZero = "0x0000000000000000000000000000000000027e2c";
  element("viewer-batch-input").value = ["0.0.163372", longZero, der].join("\n");
  network.accountStates.mockImplementation(async (coin: string, _network, addresses: string[]) => ({
    coin,
    height: null,
    entries: addresses.map((address) => {
      const accounts =
        address === "0.0.163372" || address.startsWith("0x")
          ? [{ id: "0.0.163372", balance: "14285" }]
          : [
              { id: "0.0.163372", balance: "14285" },
              { id: "0.0.629081", balance: "1" },
            ];
      const balance = accounts.reduce((sum, { balance }) => sum + BigInt(balance), 0n);
      return {
        address,
        exists: true,
        used: true,
        balance: String(balance),
        sequence: null,
        accounts,
      };
    }),
  }));
  element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
  await settle();
  expect(network.accountStates).toHaveBeenCalledTimes(3);
  const [cards = []] = renderedSummaries(element);
  // 14285 + 1 tinybar, not 14285 + 14285 + 14286.
  expect(cards[0]!.append.mock.calls[0]![2].textContent).toBe("0.00014286 HBAR");
  expect(element("viewer-result-help").textContent).toContain(
    "1 account was reached by more than one lookup and counts once in the current balance.",
  );
});

for (const input of [
  "1BoatSLRHtKNngkdXEeobR76b53LETtpyT\n1BoatSLRHtKNngkdXEeobR76b53LETtpyU",
  "1BoatSLRHtKNngkdXEeobR76b53LETtpyT\n" + "abandon ".repeat(11) + "about",
])
  it("preflights the entire batch before any network call and erases detected secrets", async () => {
    const { element } = fixture(true);
    await settle();
    element("viewer-batch-input").value = input;
    element("full-viewing-key").value = "stale input";
    element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
    await settle();
    expect(network.addressHistory).not.toHaveBeenCalled();
    expect(network.utxoAddresses).not.toHaveBeenCalled();
    expect(element("viewer-error").hidden).toBe(false);
    if (input.includes("abandon")) {
      expect(element("viewer-batch-input").value).toBe("");
      expect(element("full-viewing-key").value).toBe("");
    }
  });

it("offers Gnosis on Mainnet only and loads its balance and nonce without a history", async () => {
  const { element } = fixture();
  await settle();
  element("viewer-network").value = "testnet";
  element("viewer-coin").value = "gnosis";
  element("viewer-coin").dispatchEvent(new Event("change"));
  await settle();
  expect(element("viewer-network").options[1]).toMatchObject({ disabled: true });
  expect(element("viewer-network").value).toBe("mainnet");
  const address = "0x52908400098527886E0F7030069857D2E4169EE7";
  element("full-viewing-key").value = address;
  network.evmAccounts.mockResolvedValue({
    chainId: "100",
    blockNumber: "7",
    entries: [{ address, balance: "1500000000000000000", nonce: "2" }],
  });
  element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
  await settle();
  expect(network.evmAccounts).toHaveBeenCalledWith(
    "gnosis",
    "mainnet",
    [address],
    expect.anything(),
  );
  expect(network.addressHistory).not.toHaveBeenCalled();
  const [cards = []] = renderedSummaries(element);
  expect(cards[0]!.append.mock.calls[0]![2].textContent).toBe("1.5 xDAI");
  expect(element("viewer-completeness").textContent).toMatch(/not read for this network/u);
  element("viewer-coin").value = "ethereum";
  element("viewer-coin").dispatchEvent(new Event("change"));
  await settle();
  expect(element("viewer-network").options[1]).toMatchObject({ disabled: false });
});

// NEAR's first implicit account of the public "abandon … about" phrase, its public key and its
// secret key as the Deriver shows them, Solana's first keypair in Phantom's import form and
// Stellar's first secret seed.
const NEAR_ACCOUNT = "5510e2b44cae6eb807e3e0e45d579dda058c274abcba15e5cb84636f5d1ee412";
const NEAR_PUBLIC_KEY = "ed25519:6j4b6zUaty6fD1awqcGCCU9JYGCWYUgdJhQrzfZhqE25";
const NEAR_SECRET_KEY =
  "ed25519:F1kPR175szkGxEL52A9H6Z5ocS2BtaipprK2Hiob9DjGzHTkScrBb1yt44baXPZ3LxyHcsTPdBjHmn6zx147txH";
const SOLANA_KEYPAIR =
  "27npWoNE4HfmLeQo1TyWcW7NEA28qnsnDK7kcttDQEWrCWnro83HMJ97rMmpvYYZRwDAvG4KRuB7hTBacvwD7bgi";
const STELLAR_SECRET_SEED = "SBUV3MRWKNS6AYKZ6E6MOUVF2OYMON3MIUASWL3JLY5E3ISDJFELYBRZ";
// Hedera's first Ed25519 key of the phrase, raw and as its DER private key, and TON's first Trust
// Wallet secret key (seed and public key), as the Deriver shows them.
const HEDERA_KEY = "10fcec8c5db29aeab62272a08be39b1ec75eba50624351fba9948ff5d3d78ecf";
const HEDERA_PRIVATE_DER =
  "302e020100300506032b657004220420523f9ff611ac02e8e188617750e7e50feabd2ef9ee9b218a5c8ce2693275361d";
const TON_SECRET_KEY =
  "b477ef5ed17fb8a2b8faddd7a9835a227243a82c70b190c7af4896155aa7df9f7952e94118f34607c75e23258dd9220d66ccac5a3ee074125c25068e8107bfbf";

/** A fixture with `coin` selected and `input` in the single field, submitted. */
async function submitted(coin: string, input: string) {
  const fixed = fixture();
  await settle();
  fixed.element("viewer-coin").value = coin;
  fixed.element("viewer-coin").dispatchEvent(new Event("change"));
  await settle();
  fixed.element("full-viewing-key").value = input;
  fixed.element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
  await settle();
  return fixed;
}

it("reads a NEAR public key's implicit account, the value screened before it is read", async () => {
  network.accountStates.mockImplementation(async (coin: string, _network, addresses: string[]) => ({
    coin,
    height: "9",
    entries: addresses.map((address) => ({
      address,
      exists: true,
      used: true,
      balance: "2000000000000000000000000",
      sequence: null,
    })),
  }));
  const { element } = await submitted("near", NEAR_PUBLIC_KEY);
  expect(element("viewer-input-label").textContent).toBe("NEAR account public key");
  expect(network.accountStates).toHaveBeenCalledWith(
    "near",
    "mainnet",
    [NEAR_ACCOUNT],
    expect.anything(),
  );
  expect(element("viewer-results-description").textContent).toBe(NEAR_ACCOUNT);
  expect(element("diagnostic-proof").textContent).toBe("Account query heights 9");
});

it.each([
  ["NEAR's 64 hex digits", "near", NEAR_ACCOUNT, "public key (ed25519:…)"],
  ["a NEAR secret key", "near", NEAR_SECRET_KEY, "public key (ed25519:…)"],
  ["a Solana keypair", "solana", SOLANA_KEYPAIR, null],
  ["a Stellar secret seed", "stellar", STELLAR_SECRET_SEED, null],
  [
    "Hedera's raw key, 64 hex digits",
    "hedera",
    HEDERA_KEY,
    "public key in DER form (302a… or 302d…)",
  ],
  [
    "a Hedera DER private key",
    "hedera",
    HEDERA_PRIVATE_DER,
    "public key in DER form (302a… or 302d…)",
  ],
  ["a TON secret key in hex", "ton", TON_SECRET_KEY, null],
])(
  "refuses %s as private material: input erased, no request made",
  async (_name, coin, input, hint) => {
    const { element } = await submitted(coin, input);
    expect(network.accountStates).not.toHaveBeenCalled();
    expect(element("full-viewing-key").value).toBe("");
    expect(element("viewer-error").hidden).toBe(false);
    expect(element("viewer-error").textContent).toMatch(/Private key-like material/u);
    expect(element("viewer-error").textContent.includes(input)).toBe(false);
    if (hint === null) expect(element("viewer-error").textContent).not.toMatch(/lookups take/u);
    else expect(element("viewer-error").textContent.includes(hint)).toBe(true);
  },
);

// AUD-048-UI003: a batch that finished without any answer read no history.
it("names in the proof line how many lookups' confirmed history was read", async () => {
  const history = (address: string, received: string) => {
    if (address === FAILING) throw new Error("HTTP 404");
    return {
      ...emptyHistory("BTC", "satoshis", 8),
      status: "complete",
      source: "Esplora",
      totalReceivedAtomic: received,
      totalSentAtomic: "0",
      transactionCount: received === "0" ? 0 : 1,
    };
  };
  const FAILING = "1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH";
  const ANSWERED = "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4";
  for (const [lines, received, proof] of [
    [[FAILING], "0", "No confirmed history was read"],
    [[FAILING, ANSWERED], "1000", "Confirmed history of 1 of 2 lookups"],
    [[ANSWERED], "0", "Confirmed history"],
    [[ANSWERED], "1000", "Confirmed history"],
  ] as const) {
    const { element } = fixture(true);
    await settle();
    network.addressHistory.mockImplementation(async (_network, address: string) =>
      history(address, received),
    );
    network.utxoAddresses.mockImplementation(async (_network, [address]: string[]) => [
      { address, balance: received, transactionCount: 0 },
    ]);
    element("viewer-batch-input").value = lines.join("\n");
    element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
    await settle();
    expect(element("diagnostic-proof").textContent).toBe(proof);
  }
});

// AUD-048-FUN015: a stale read beside a newer one gives no current balance.
it("shows no balance where a live and a deleted read of one Hedera account meet in a batch", async () => {
  const { element } = fixture(true);
  await settle();
  element("viewer-coin").value = "hedera";
  element("viewer-coin").dispatchEvent(new Event("change"));
  await settle();
  const longZero = "0x0000000000000000000000000000000000027e2c";
  element("viewer-batch-input").value = ["0.0.163372", longZero].join("\n");
  network.accountStates.mockImplementation(async (coin: string, _network, [address]: string[]) => ({
    coin,
    height: null,
    entries: [
      address === "0.0.163372"
        ? {
            address,
            exists: true,
            used: true,
            balance: "14285",
            sequence: null,
            accounts: [{ id: "0.0.163372", balance: "14285" }],
          }
        : {
            address,
            exists: false,
            used: true,
            balance: "0",
            sequence: null,
            accounts: [],
            deletedAccounts: ["0.0.163372"],
          },
    ],
  }));
  element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
  await settle();
  const [cards = []] = renderedSummaries(element);
  expect(cards[0]!.append.mock.calls[0]![2].textContent).toBe("Unavailable");
  expect(element("viewer-result-help").textContent).toContain(
    "The provider gave different states of 0.0.163372",
  );
  expect(await exportedText(element, "csv")).toContain('"deleted_account_ids"');
});

// AUD-048-UI006: only a coin whose reads take a limit shows the field, and only then it can refuse.
it("shows the history limit for Dash and hides it for the coins that take none", async () => {
  const { element } = fixture();
  await settle();
  const field = element("viewer-history-field");
  const limit = element("viewer-history-limit") as Control & { min: string; max: string };
  const select = async (coin: string) => {
    element("viewer-coin").value = coin;
    element("viewer-coin").dispatchEvent(new Event("change"));
    await settle();
  };
  await select("dash");
  const own = { min: limit.min, max: limit.max, value: "7" };
  limit.value = "7";
  for (const coin of ["bitcoin", "ethereum", "gnosis", "tron", "hedera"]) {
    await select(coin);
    expect({ coin, hidden: field.hidden, disabled: limit.disabled }).toEqual({
      coin,
      hidden: true,
      disabled: true,
    });
  }
  await select("dash");
  expect({ min: limit.min, max: limit.max, value: limit.value }).toEqual(own);
  expect([field.hidden, limit.disabled]).toEqual([false, false]);
});

it("claims no history for a balance read without a height (Tron)", async () => {
  network.accountStates.mockImplementation(async (coin: string, _network, addresses: string[]) => ({
    coin,
    height: null,
    entries: addresses.map((address) => ({
      address,
      exists: true,
      used: true,
      balance: "5000000",
      sequence: null,
    })),
  }));
  const { element } = await submitted("tron", "TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH");
  expect(element("viewer-input-help").textContent).toMatch(/^Loads current TRX balance; Tron/u);
  expect(element("diagnostic-proof").textContent).toBe(
    "Current provider state; the provider reports no height",
  );
});

it("looks up a Bitcoin address after the Advanced Orchard type, which kept every value", async () => {
  // The real boundary client and session over the loopback, with Bitcoin's lookup check composed
  // into the boundary as a Multi-Chain build composes it.
  const loop = orchardLoopback(
    { single: "", batch: "" },
    {
      ShieldedActivityLedger,
      normalizeViewingKey,
      assertCanonicalViewingKey: () => {},
      scanEncryptedPage: () => [],
      streamShieldedPages,
      pageSize: 2048,
      emptyConfirmations: 2,
      maxPagesPerScan: 16,
      yieldTurn: async () => {},
    },
    () => ({
      connect: async () => {},
      fetchPage: async () => {
        throw new Error("No pool page is asked in this test.");
      },
    }),
    [BITCOIN_LOOKUP_FORM],
  );
  try {
    const { element } = fixture(false, loop.client);
    await settle();
    // Coin Dash, Advanced, Dash Orchard · viewing key, as the Dash controller routes the fields.
    element("viewer-coin").value = "dash";
    element("viewer-coin").dispatchEvent(new Event("change"));
    await settle();
    loop.client.selectDashType("orchard", "mainnet");
    await loop.client.settle();
    // Then Coin Bitcoin: the fields are read as Bitcoin's public input, no longer kept as keys.
    element("viewer-coin").value = "bitcoin";
    element("viewer-coin").dispatchEvent(new Event("change"));
    await settle();
    loop.type("single", "1BoatSLRHtKNngkdXEeobR76b53LETtpyT");
    network.addressHistory.mockResolvedValue({
      ...emptyHistory("BTC", "satoshi", 8),
      status: "complete",
    });
    network.utxoAddresses.mockResolvedValue([{ balance: "1" }]);
    element("viewer-form").dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(element("viewer-results").hidden).toBe(false));
    expect(network.addressHistory).toHaveBeenCalledWith(
      "mainnet",
      "1BoatSLRHtKNngkdXEeobR76b53LETtpyT",
      expect.anything(),
    );
    expect(element("viewer-error").hidden).toBe(true);
  } finally {
    loop.close();
  }
});
