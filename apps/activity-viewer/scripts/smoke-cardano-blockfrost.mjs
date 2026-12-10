// Live check of the Cardano reads against Blockfrost's mainnet API, run by a maintainer on a
// network-connected machine, never in CI: `pnpm test:cardano:blockfrost-mainnet`. It asks on the
// terminal for the maintainer's own Blockfrost Cardano mainnet project ID, which is not shown as it
// is typed and stays in this process's memory alone; it reads no environment variable. It skips
// with exit 0 when standard input is not a terminal (CI has none) or nothing is typed.
//
// It reads through the BlockfrostReader, whose every request must carry the settings of every
// provider request (PROVIDER_REQUEST_POLICY: no redirect, cookie, referrer or cache entry) and is
// sent under them: the tip, two stake accounts of the public phrase "abandon … about" (one that
// mainnet has seen and one it has not), the used account's addresses, UTxOs, totals and assets,
// and the first address listed under it with its newest 50 transactions. It checks every answer against the vendored OpenAPI
// excerpt, that every answer allows any origin (access-control-allow-origin: *, without which a
// page cannot read it), that one account is unseen and the other seen, and that the reader accepts
// what Blockfrost sends. It prints, without checking them, the age and cache-control headers of
// the latest block's answer and of one list page, which show whether an edge cache answers. No
// amount is asserted, since anyone can send to these addresses. The key is never printed, logged or
// written, not even in part: the check reports only its length and whether it has the shape the
// reader admits. It exits 0 when skipped or when every answer is as expected, 130 when the
// question is cancelled with Ctrl+C, and 1 otherwise, including for a key of another shape, for
// which it sends no request.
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
/** The origin of a file:// page and of the Network Worker, which the answers must allow. */
const PAGE_ORIGIN = "null";

/** The question the check asks; the answer is not shown as it is typed. */
const QUESTION = "Blockfrost Cardano mainnet project ID (not shown): ";

let typed;
try {
  typed = await askHidden(QUESTION, process.stdin, process.stdout);
} catch (cause) {
  if (cause?.name !== "AbortError") throw cause;
  console.log("Cardano Blockfrost smoke cancelled.");
  process.exit(130);
}
if (typed === null) {
  console.log("Cardano Blockfrost smoke skipped: standard input is not a terminal.");
  process.exit(0);
}
if (typed === "") {
  console.log("Cardano Blockfrost smoke skipped: no project ID was typed.");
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
 * Prints, without checking them, the age and cache-control headers of the first answer of the
 * latest block and of the first list page: whether an edge cache answers, which would let a read of
 * a list mix states that the reader's two reads of the latest block cannot tell apart.
 */
function printCaching() {
  const latestBlock = answers.find(({ path }) => path === "/blocks/latest");
  const listPage = answers.find(({ page }) => page !== null);
  for (const answer of [latestBlock, listPage]) {
    if (answer === undefined) continue;
    const page = answer.page === null ? "" : ` page ${answer.page}`;
    console.log(
      `- GET ${answer.path}${page}: age ${answer.age ?? "absent"}, cache-control ${answer.cacheControl ?? "absent"} (printed, not checked)`,
    );
  }
}

const entry = {
  contents: [
    'export { BlockfrostReader } from "./packages/public-data-providers/src/cardano/blockfrost.ts";',
    'export { ProviderKey } from "./packages/public-data-providers/src/cardano/provider-key.ts";',
  ].join("\n"),
};

await withNodeModule(entry, async ({ BlockfrostReader, ProviderKey }) => {
  console.log(`Probe time: ${new Date().toISOString()}`);
  let key;
  try {
    key = new ProviderKey(typed);
  } catch {
    key = undefined;
  }
  console.log(
    `Key: ${typed.length} characters; the shape the reader admits (mainnet and 32 letters or digits): ${key === undefined ? "no" : "yes"}.`,
  );
  if (key === undefined) {
    console.log("No request was sent: the reader refuses a key of another shape.");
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
  checkAnswers();
  printCaching();
  console.log(
    failures.length === 0
      ? "Live Cardano Blockfrost smoke passed: every answer as expected."
      : `Live Cardano Blockfrost smoke failed: ${failures.length} answer(s) not as expected.`,
  );
  process.exitCode = failures.length === 0 ? 0 : 1;
});
