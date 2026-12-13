import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BLOCKFROST_OPENAPI,
  EXCERPT_FILE,
  EXCERPT_PATHS,
  excerptOf,
  openApiExcerptText,
} from "./blockfrost-openapi-excerpt.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** A small OpenAPI document of one path, with a reference, a self-reference and examples. */
const DOCUMENT = {
  info: {
    version: "0.0.1",
    license: { name: "MIT" },
    termsOfService: "https://example.invalid/terms",
  },
  servers: [{ url: "https://example.invalid/api" }],
  paths: {
    "/things/{id}": {
      get: {
        summary: "A thing",
        parameters: [{ $ref: "#/components/parameters/id" }],
        responses: {
          200: {
            content: { "application/json": { schema: { $ref: "#/components/schemas/thing" } } },
          },
        },
      },
    },
  },
  components: {
    parameters: { id: { name: "id", in: "path", schema: { type: "string" }, example: "abc" } },
    schemas: {
      thing: {
        type: "object",
        properties: {
          name: { type: "string", example: "x" },
          parent: { $ref: "#/components/schemas/thing" },
        },
        example: { name: "x" },
      },
    },
    securitySchemes: { project_id: { type: "apiKey", in: "header", name: "project_id" } },
  },
};

describe("the Blockfrost OpenAPI excerpt", () => {
  it("names the pinned source and holds exactly the paths of the Cardano reads", () => {
    const excerpt = JSON.parse(readFileSync(resolve(ROOT, EXCERPT_FILE), "utf8"));
    expect(excerpt.source).toMatchObject({ ...BLOCKFROST_OPENAPI, license: { name: "MIT" } });
    expect(Object.keys(excerpt.paths)).toEqual([...EXCERPT_PATHS]);
    expect(excerpt).not.toHaveProperty("servers");
  });

  it("resolves references, marks them with their names and leaves examples out", () => {
    const excerpt = excerptOf(DOCUMENT, { commit: "c" }, ["/things/{id}"]);
    expect(excerpt.source).toEqual({
      commit: "c",
      version: "0.0.1",
      license: { name: "MIT" },
      termsOfService: "https://example.invalid/terms",
    });
    expect(excerpt.paths["/things/{id}"]).toEqual({
      summary: "A thing",
      parameters: [{ "x-schema-name": "id", name: "id", in: "path", schema: { type: "string" } }],
      responses: {
        200: {
          content: {
            "application/json": {
              schema: {
                "x-schema-name": "thing",
                type: "object",
                properties: {
                  name: { type: "string" },
                  parent: { $ref: "#/components/schemas/thing" },
                },
              },
            },
          },
        },
      },
    });
  });

  it("refuses a document without a path it needs, and a file of other bytes", () => {
    expect(() => excerptOf(DOCUMENT, {}, ["/missing"])).toThrow("no GET /missing");
    expect(() => openApiExcerptText(Buffer.from(JSON.stringify(DOCUMENT)))).toThrow(
      `not openapi.json at ${BLOCKFROST_OPENAPI.commit}`,
    );
  });
});
