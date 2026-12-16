// Writes the excerpt of Blockfrost's OpenAPI document that the Cardano reader's fixtures are
// checked against (packages/public-data-providers/tests/fixtures/blockfrost/openapi-excerpt.json):
// the GET paths the connected tools read, their parameters and every answer's schema, references
// resolved and examples left out, with the source's commit and SHA-256, and without the document's
// servers, which are Blockfrost's own: the tools ask Demeter's compatible endpoint. The source is
// blockfrost/openapi's openapi.json at the pinned commit (MIT, THIRD_PARTY_NOTICES.md); it is not
// kept here, so the generator reads a copy given by its path and refuses one of other bytes.
//
//   node tooling/blockfrost-openapi-excerpt.mjs <openapi.json>           writes the excerpt
//   node tooling/blockfrost-openapi-excerpt.mjs <openapi.json> --check   fails if the excerpt differs
import { replaceFile } from "./replace-file.mjs";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isMainScript } from "./run-script.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
export const EXCERPT_FILE =
  "packages/public-data-providers/tests/fixtures/blockfrost/openapi-excerpt.json";

/** The pinned source: blockfrost/openapi v0.1.93. */
export const BLOCKFROST_OPENAPI = Object.freeze({
  repository: "https://github.com/blockfrost/openapi",
  commit: "1d4d5d8bac8f0c641eea5c6f7b1f3fbbed8d1505",
  file: "openapi.json",
  sha256: "64e4bd641e9da8959fa36f67c18c25d9ad03c1ac7dce116b36303425f0166011",
});

/**
 * The GET paths of the connected tools' Cardano reads: the eight that the reader reads
 * (packages/public-data-providers/src/cardano/blockfrost.ts), then the three of an address's
 * transactions, which the Activity Viewer's Cardano transaction history is to read and no code
 * reads yet.
 */
export const EXCERPT_PATHS = Object.freeze([
  "/blocks/latest",
  "/accounts/{stake_address}",
  "/accounts/{stake_address}/addresses",
  "/accounts/{stake_address}/addresses/assets",
  "/accounts/{stake_address}/addresses/total",
  "/accounts/{stake_address}/utxos",
  "/addresses/{address}",
  "/addresses/{address}/total",
  "/addresses/{address}/transactions",
  "/txs/{hash}",
  "/txs/{hash}/utxos",
]);

/**
 * `value` with every `$ref` into `components` replaced by its target, marked with
 * `x-schema-name`, and every example left out; a reference met again inside itself stays a
 * reference.
 */
function resolveReferences(document, value, seen = new Set()) {
  if (Array.isArray(value)) return value.map((item) => resolveReferences(document, item, seen));
  if (typeof value !== "object" || value === null) return value;
  if (typeof value.$ref === "string") {
    if (seen.has(value.$ref)) return { $ref: value.$ref };
    const [kind, name] = value.$ref.split("/").slice(-2);
    const target = document.components?.[kind]?.[name];
    if (target === undefined) throw new Error(`Unresolved reference ${value.$ref}.`);
    return {
      "x-schema-name": name,
      ...resolveReferences(document, target, new Set([...seen, value.$ref])),
    };
  }
  const out = {};
  for (const [key, inner] of Object.entries(value)) {
    if (key === "example" || key === "examples") continue;
    out[key] = resolveReferences(document, inner, seen);
  }
  return out;
}

/** The excerpt of `document` (a parsed OpenAPI document) for `paths`, naming `source`. */
export function excerptOf(document, source, paths = EXCERPT_PATHS) {
  const excerpt = {};
  for (const path of paths) {
    const get = document.paths?.[path]?.get;
    if (get === undefined) throw new Error(`The document has no GET ${path}.`);
    excerpt[path] = {
      summary: get.summary,
      parameters: resolveReferences(document, get.parameters ?? []),
      responses: Object.fromEntries(
        Object.entries(get.responses).map(([status, answer]) => [
          status,
          resolveReferences(document, answer),
        ]),
      ),
    };
  }
  return {
    source: {
      ...source,
      version: document.info.version,
      license: document.info.license,
      termsOfService: document.info.termsOfService,
    },
    securitySchemes: document.components.securitySchemes,
    paths: excerpt,
  };
}

/** The excerpt's text from the bytes of the pinned openapi.json; refuses any other bytes. */
export function openApiExcerptText(bytes) {
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (digest !== BLOCKFROST_OPENAPI.sha256)
    throw new Error(`The file is not ${BLOCKFROST_OPENAPI.file} at ${BLOCKFROST_OPENAPI.commit}.`);
  return `${JSON.stringify(excerptOf(JSON.parse(bytes.toString("utf8")), BLOCKFROST_OPENAPI), null, 2)}\n`;
}

if (isMainScript(import.meta.url)) {
  const source = process.argv[2];
  if (source === undefined || source.startsWith("--"))
    throw new Error("Give the path of openapi.json at the pinned commit.");
  const text = openApiExcerptText(readFileSync(source));
  const path = resolve(ROOT, EXCERPT_FILE);
  if (process.argv.includes("--check")) {
    if (readFileSync(path, "utf8") !== text)
      throw new Error(`${EXCERPT_FILE} differs from the excerpt of the pinned document.`);
    console.log(`${EXCERPT_FILE} matches the pinned document.`);
  } else {
    replaceFile(path, text);
    console.log(`Wrote ${EXCERPT_FILE}.`);
  }
}
