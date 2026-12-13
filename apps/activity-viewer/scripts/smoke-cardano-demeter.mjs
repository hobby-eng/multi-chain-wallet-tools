// Live check of the Cardano reads against Demeter's Blockfrost-compatible mainnet API, run by a
// maintainer on a network-connected machine, never in CI: `pnpm test:cardano:demeter-mainnet`. It
// asks on the terminal for the maintainer's own Demeter API key of a Cardano mainnet port, which is
// not shown as it is typed and stays in this process's memory alone; it reads no environment
// variable. It skips with exit 0 when standard input is not a terminal (CI has none) or nothing is
// typed.
//
// It reads through the BlockfrostReader, and itself for the busy address's pages; every request
// must carry the settings of every provider request (PROVIDER_REQUEST_POLICY: no redirect, cookie,
// referrer or cache entry) and is sent under them: the tip, two stake accounts of the public phrase "abandon … about" (one that
// mainnet has seen and one it has not), the used account's addresses, UTxOs, totals and assets,
// and the first address listed under it with its newest 50 transactions; then two pages of a busy
// public address's transactions (Minswap's order contract), the second ending at the first page's
// newest height (to=), as the reader asks for an address's later history pages. It checks every
// answer against the vendored OpenAPI excerpt of the Blockfrost-compatible API, that every answer
// allows any origin (access-control-allow-origin: *, without which a page cannot read it), that
// one account is unseen and the other seen, that the reader accepts what Demeter sends, that no
// answer of the latest block is older than CARDANO_FACTS.cacheAge (its Age header), on which the
// reader's list bracket rests, and that `to` is honoured. It prints the latest block's and one list
// page's age and cache-control, and, without checking it, whether answers expose Retry-After to a
// page. No amount is asserted, since anyone can send to these addresses. The key is never printed,
// logged or written, not even in part: the check reports only its length and whether the page's
// screen of the key field (readProviderKey) admits it, with the code of a refusal. It exits 0 when
// skipped or when every answer is as expected, 130 when the question is cancelled with Ctrl+C, and
// 1 otherwise, including for a key the page refuses, for which it sends no request.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PROVIDER_REQUEST_POLICY } from "../../../packages/network-boundary/src/bounded-fetch.ts";
import { answerSchema, shapeProblems } from "../../../test/support/openapi-shapes.mjs";
import { askHidden } from "../../../tooling/hidden-prompt.mjs";
import { root, withNodeModule } from "../../../tooling/node-module.mjs";

const EXCERPT = "packages/public-data-providers/tests/fixtures/blockfrost/openapi-excerpt.json";
/** Ledger account 0 of the public phrase: seen and registered on 2026-11-14. */
const USED_STAKE = "stake1uywjy7h05jmhx9y3wzy94td6xz4txynuccgam0zfn800v8qq33z29";
/** Icarus account 1 of the public phrase: never seen on 2026-11-14. */
const UNSEEN_STAKE = "stake1uytze07evrznjvz5r3ny883pkcq3lmtf06l4gzlcdtkr0cqwlxrdw";
/** Minswap's v1 order contract, a public script address with far more than 200 transactions. */
const BUSY_ADDRESS =
  "addr1zxn9efv2f6w82hagxqtn62ju4m293tqvw0uhmdl64ch8uw6j2c79gy9l76sdg0xwhd7r0c0kna0tycz4y5s6mlenh8pq6s3z70";
/** The origin of a file:// page and of the Network Worker, which the answers must allow. */
const PAGE_ORIGIN = "null";

/** The question the check asks; the answer is not shown as it is typed. */
const QUESTION = "Demeter API key of a Cardano mainnet port (not shown): ";

let typed;
try {
  typed = await askHidden(QUESTION, process.stdin, process.stdout);
} catch (cause) {
  if (cause?.name !== "AbortError") throw cause;
  console.log("Cardano Demeter smoke cancelled.");
  process.exit(130);
}
if (typed === null) {
  console.log("Cardano Demeter smoke skipped: standard input is not a terminal.");
  process.exit(0);
}
if (typed === "") {
  console.log("Cardano Demeter smoke skipped: no key was typed.");
  process.exit(0);
}

const excerpt = JSON.parse(readFileSync(resolve(root, EXCERPT), "utf8"));
/**
 * Every answer the reader received: its path in the excerpt and its page of a list (or null),
 * status, allowed origin, caching headers and body, and the settings of PROVIDER_REQUEST_POLICY its
 * request lacked.
 */
const answers = [];
const failures = [];

/** The excerpt's path of a request: the endpoint and query cut off, each address its parameter. */
function excerptPath(url) {
  return new URL(url).pathname
    .replace(/^\/api\/v0/u, "")
    .replace(/\/stake1[0-9a-z]+/u, "/{stake_address}")
    .replace(/\/addr1[0-9a-z]+/u, "/{address}")
    .replace(/^\/txs\/[0-9a-f]{64}/u, "/txs/{hash}");
}

// The reader's requests pass through this recorder, which notes the settings of
// PROVIDER_REQUEST_POLICY that a request lacks, sends it under that policy with the pages' Origin,
// and keeps what came back; it never prints or keeps the request's headers.
const nodeFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const unset = Object.entries(PROVIDER_REQUEST_POLICY)
    .filter(([name, value]) => init[name] !== value)
    .map(([name]) => name);
  const headers = new Headers(init.headers);
  headers.set("Origin", PAGE_ORIGIN);
  const response = await nodeFetch(input, { ...init, ...PROVIDER_REQUEST_POLICY, headers });
  const body = await response
    .clone()
    .json()
    .catch(() => undefined);
  // The reader passes its URL as text.
  const url = typeof input === "string" ? input : input.url;
  answers.push({
    path: excerptPath(url),
    page: new URL(url).searchParams.get("page"),
    status: response.status,
    allowOrigin: response.headers.get("access-control-allow-origin"),
    age: response.headers.get("age"),
    exposed: response.headers.get("access-control-expose-headers"),
    cacheControl: response.headers.get("cache-control"),
    body,
    unset,
  });
  return response;
};

/** Runs one read, printing `describe(result)`, or its coded failure. */
async function step(name, read, describe) {
  try {
    const result = await read();
    const problem = describe(result);
    if (problem.startsWith("not as expected")) failures.push(`${name}: ${problem}`);
    console.log(`- ${name}: ${problem}`);
    return result;
  } catch (cause) {
    // Only the reader's coded errors are built without any input; of anything else, the name.
    const coded = typeof cause?.code === "string" && cause.code.startsWith("cardano.");
    failures.push(`${name}: ${coded ? cause.code : "error"}`);
    console.log(
      `- ${name}: failed (${coded ? `${cause.code}: ${cause.message}` : (cause?.name ?? "error")})`,
    );
    return undefined;
  }
}

/**
 * Checks every recorded answer: its request sent with every setting of PROVIDER_REQUEST_POLICY,
 * any origin allowed, and the documented shape of its status.
 */
function checkAnswers() {
  for (const { path, status, allowOrigin, body, unset } of answers) {
    let shape;
    try {
      const problems = shapeProblems(answerSchema(excerpt, path, String(status)), body);
      shape =
        problems.length === 0 ? "conforms" : `does not conform: ${problems.slice(0, 5).join("; ")}`;
    } catch {
      shape = "no documented schema";
    }
    const fine = unset.length === 0 && allowOrigin === "*" && shape === "conforms";
    if (!fine) failures.push(`GET ${path}: HTTP ${status}`);
    const settings = unset.length === 0 ? "" : `, request without ${unset.join(", ")}`;
    console.log(
      `- GET ${path}: HTTP ${status}, ACAO ${allowOrigin ?? "absent"}, shape ${shape}${settings}`,
    );
  }
}

/**
 * Prints the age and cache-control headers of the first answer of the latest block and of the first
 * list page, which show Demeter's cache, and fails when an answer of the latest block is older than
 * `cacheAge`, which the reader's list bracket assumes; prints, without checking it, whether the
 * first answer exposes Retry-After to a page, without which the reader waits its default after a
 * 429.
 */
function checkCaching(cacheAge) {
  for (const { path, age } of answers)
    if (path === "/blocks/latest" && Number(age ?? 0) > cacheAge)
      failures.push(`GET /blocks/latest: Age ${age} over ${cacheAge} s`);
  const exposed = answers[0]?.exposed ?? null;
  console.log(
    `- Retry-After exposed to pages: ${/(?:^|,)\s*(?:retry-after|\*)\s*(?:,|$)/iu.test(exposed ?? "") ? "yes" : "no"} (printed, not checked)`,
  );
  const latestBlock = answers.find(({ path }) => path === "/blocks/latest");
  const listPage = answers.find(({ page }) => page !== null);
  for (const answer of [latestBlock, listPage]) {
    if (answer === undefined) continue;
    const page = answer.page === null ? "" : ` page ${answer.page}`;
    console.log(
      `- GET ${answer.path}${page}: age ${answer.age ?? "absent"}, cache-control ${answer.cacheControl ?? "absent"}${answer.path === "/blocks/latest" ? ` (checked: at most ${cacheAge} s)` : ""}`,
    );
  }
}

const entry = {
  contents: [
    'export { BlockfrostReader } from "./packages/public-data-providers/src/cardano/blockfrost.ts";',
    'export { readProviderKey } from "./packages/public-data-providers/src/cardano/provider-key-input.ts";',
    'export { CARDANO_FACTS } from "./packages/public-data-providers/src/cardano/cardano-facts.ts";',
  ].join("\n"),
};

/**
 * Two pages of BUSY_ADDRESS's transactions, newest first, the second ending at the first page's
 * newest height as the reader's later history pages do; checks that `to` is honoured: the second
 * page holds 100 entries, none newer than that height, and the first page asked again with `to`
 * one block lower holds nothing at that height.
 */
async function checkHistoryAnchor(endpoint, key) {
  const list = `${endpoint}/addresses/${BUSY_ADDRESS}/transactions?count=100&order=desc`;
  const page = async (query) => {
    const response = await fetch(`${list}${query}`, {
      ...PROVIDER_REQUEST_POLICY,
      headers: { project_id: key.reveal() },
    });
    const body = response.ok ? await response.json() : [];
    return Array.isArray(body) ? body.map(({ block_height: height }) => height) : [];
  };
  const first = await page("&page=1");
  const top = first[0];
  if (top === undefined) {
    failures.push("busy address history: no first page");
    console.log("- busy address history: not as expected: no first page");
    return;
  }
  const second = await page(`&page=2&to=${top}`);
  const lower = await page(`&page=1&to=${top - 1}`);
  const honoured =
    second.length === 100 && second.every((height) => height <= top) && !lower.includes(top);
  if (!honoured) failures.push("busy address history: to= not honoured");
  console.log(
    `- busy address history: page 1 newest height ${top}; page 2 with to=${top}: ${second.length} entries, newest ${second[0] ?? "none"}; page 1 with to=${top - 1} holds height ${top}: ${lower.includes(top) ? "yes" : "no"}; to= honoured: ${honoured ? "yes" : "no"}`,
  );
}

await withNodeModule(entry, async ({ BlockfrostReader, readProviderKey, CARDANO_FACTS }) => {
  console.log(`Probe time: ${new Date().toISOString()}`);
  let key;
  let refusal = null;
  try {
    key = readProviderKey(typed);
  } catch (cause) {
    key = undefined;
    // Only the reader's coded refusals, which are built without the text.
    refusal = typeof cause?.code === "string" ? cause.code : "error";
  }
  console.log(
    `Key: ${typed.length} characters; the page's screen of the key field admits it: ${key === undefined ? `no (${refusal})` : "yes"}.`,
  );
  if (key === undefined) {
    console.log("No request was sent: the page refuses this key.");
    process.exitCode = 1;
    return;
  }
  const reader = new BlockfrostReader();
  await step(
    "tip",
    () => reader.tip(key),
    (height) => `height ${height}`,
  );
  await step(
    "stake accounts (used, unseen)",
    () => reader.stakeAccounts([USED_STAKE, UNSEEN_STAKE], key),
    ([used, unseen]) =>
      used.seen && !unseen.seen
        ? `used seen, registered ${used.registered}; unseen not seen`
        : `not as expected: seen ${used.seen}, ${unseen.seen}`,
  );
  const detail = await step(
    "stake account detail (used)",
    () => reader.stakeAccountDetail(USED_STAKE, key),
    (read) =>
      `${read.addresses.length} addresses (complete ${read.addressesComplete}), ` +
      `${read.utxos.length} UTxOs (complete ${read.utxosComplete})`,
  );
  await step(
    "stake account summary (used)",
    () => reader.stakeAccountSummary(USED_STAKE, key),
    (read) =>
      `${read.totals?.transactions ?? "no"} transactions, ${read.addresses.length} addresses, ` +
      `${read.assets.length} assets`,
  );
  const first = detail?.addresses[0];
  const address =
    first === undefined
      ? undefined
      : await step(
          "first listed address",
          () => reader.addressSummary(first, key),
          (read) =>
            read.seen
              ? `seen, stake address ${read.stakeAddress === USED_STAKE ? "the used account" : "another"}`
              : "not as expected: not seen",
        );
  // Its newest transactions, two requests each; when they are all of them, the reader refuses a
  // history that does not add up to the address's totals and balance.
  if (address !== undefined)
    await step(
      "first listed address's history (newest 50)",
      () => reader.addressHistory(address, 50, key),
      ({ transactions, total }) => {
        const directions = Object.entries(
          Object.groupBy(transactions, ({ direction }) => direction),
        ).map(([direction, list]) => `${list.length} ${direction}`);
        const failed = transactions.filter(({ valid }) => !valid).length;
        return (
          `${transactions.length} of ${total} transactions` +
          `${transactions.length === total ? ", which add up to its totals and balance" : ""}` +
          ` (${directions.join(", ") || "none"}; ${failed} with a failed script)`
        );
      },
    );
  await checkHistoryAnchor(CARDANO_FACTS.endpoint, key);
  checkAnswers();
  checkCaching(CARDANO_FACTS.cacheAge);
  console.log(
    failures.length === 0
      ? "Live Cardano Demeter smoke passed: every answer as expected."
      : `Live Cardano Demeter smoke failed: ${failures.length} answer(s) not as expected.`,
  );
  process.exitCode = failures.length === 0 ? 0 : 1;
});
